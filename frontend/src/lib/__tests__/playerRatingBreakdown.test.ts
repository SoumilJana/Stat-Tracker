import { describe, it, expect } from 'vitest';
import {
  calculatePlayerRating,
  calculateRatingBreakdown,
  BASE_OVR,
  MAX_OVR,
  POSITIONS_CONFIG,
  type PlayerStats,
} from '../playerRating';

// Frozen copy of the v6.8 rating formula, used to prove the refactor changed no rating.
function legacyRating(player: PlayerStats): number {
  const config = POSITIONS_CONFIG[player.position || 'FWD'];
  const matches = player.games_played ?? 0;
  if (matches <= 0) return BASE_OVR;
  const gpg = (player.total_goals ?? 0) / matches;
  const apg = (player.total_assists ?? 0) / matches;
  const awards = (player.best_defender_awards ?? 0) + (player.best_gk_awards ?? 0) + (player.motm_awards ?? 0);
  const mini = player.total_mini_matches ?? 0;
  const gaa = mini > 0 ? (player.total_goals_conceded ?? 0) / mini : 1.0;
  const rel = 1 - Math.exp(-matches / 3);
  const perf =
    Math.min(1, gpg / config.benchmarks.GOAL) * config.weights.GOAL +
    Math.min(1, apg / config.benchmarks.ASSIST) * config.weights.ASSIST +
    Math.max(0, 1 - gaa / (config.benchmarks.GAA * 2)) * config.weights.GAA +
    Math.min(1, awards / matches / config.benchmarks.AWARD) * config.weights.AWARD +
    rel * config.weights.RELIABILITY;
  return Math.round(Math.max(BASE_OVR, Math.min(MAX_OVR, BASE_OVR + (MAX_OVR - BASE_OVR) * perf)));
}

// Small deterministic PRNG so the sweep is reproducible
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const POSITIONS = ['FWD', 'MID', 'DEF', 'GK'] as const;

describe('calculateRatingBreakdown', () => {
  it('matches the legacy rating for 2,000 generated players across all positions', () => {
    const r = rng(42);
    for (let i = 0; i < 2000; i++) {
      const games = Math.floor(r() * 40);
      const player: PlayerStats = {
        username: `p${i}`,
        position: POSITIONS[i % 4],
        games_played: games,
        total_goals: Math.floor(r() * games * 5),
        total_assists: Math.floor(r() * games * 3),
        best_defender_awards: Math.floor(r() * games * 0.5),
        best_gk_awards: Math.floor(r() * games * 0.3),
        motm_awards: Math.floor(r() * games * 0.4),
        total_mini_matches: Math.floor(r() * games * 6),
        total_goals_conceded: Math.floor(r() * games * 8),
      };
      expect(calculatePlayerRating(player).rating).toBe(legacyRating(player));
    }
  });

  it('component points add up to the rating (before rounding)', () => {
    const player: PlayerStats = {
      username: 'mid', position: 'MID', games_played: 12, total_goals: 14, total_assists: 15,
      motm_awards: 2, best_defender_awards: 1, total_mini_matches: 60, total_goals_conceded: 40,
    };
    const b = calculateRatingBreakdown(player);
    const sum = BASE_OVR + b.components.reduce((s, c) => s + c.points, 0);
    expect(Math.round(sum)).toBe(b.rating);
    expect(b.components.map((c) => c.key)).toEqual(['GOAL', 'ASSIST', 'GAA', 'AWARD', 'RELIABILITY']);
  });

  it('uses the weights of the player position', () => {
    const b = calculateRatingBreakdown({ username: 'gk', position: 'GK', games_played: 5, total_goals: 0, total_assists: 0 });
    expect(b.components.find((c) => c.key === 'GAA')?.weight).toBe(POSITIONS_CONFIG.GK.weights.GAA);
    expect(b.position).toBe('GK');
  });

  it('returns base rating and zero components for a player with no games', () => {
    const b = calculateRatingBreakdown({ username: 'new', games_played: 0, total_goals: 0, total_assists: 0 });
    expect(b.rating).toBe(BASE_OVR);
    expect(b.components.every((c) => c.score === 0 && c.points === 0)).toBe(true);
    expect(b.position).toBe('FWD');
  });

  it('exposes raw stats and benchmarks', () => {
    const b = calculateRatingBreakdown({ username: 'f', position: 'FWD', games_played: 4, total_goals: 8, total_assists: 2 });
    const goal = b.components[0];
    expect(goal.raw).toBe(2);
    expect(goal.benchmark).toBe(POSITIONS_CONFIG.FWD.benchmarks.GOAL);
    expect(b.components[4].benchmark).toBeNull();
    expect(b.components[4].raw).toBe(4);
  });
});

import { ratingTier } from '../playerRating';

describe('ratingTier', () => {
  it('uses the PlayerRatingBadge thresholds', () => {
    expect(ratingTier(70)).toBe('bronze');
    expect(ratingTier(74)).toBe('bronze');
    expect(ratingTier(75)).toBe('silver');
    expect(ratingTier(79)).toBe('silver');
    expect(ratingTier(80)).toBe('gold');
    expect(ratingTier(89)).toBe('gold');
    expect(ratingTier(90)).toBe('elite');
    expect(ratingTier(110)).toBe('elite');
  });
});
