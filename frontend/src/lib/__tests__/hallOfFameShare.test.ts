import { describe, expect, it } from 'vitest';
import { buildHallOfFameShareText, hallOfFameUrl } from '../hallOfFameShare';

describe('buildHallOfFameShareText', () => {
  const url = hallOfFameUrl('https://stats.example', 4);

  it('lists the top 3 of each award with medals and ends with the link', () => {
    const text = buildHallOfFameShareText({
      seasonLabel: 'Season 4 (November)',
      isSealed: false,
      url,
      categories: [
        { icon: '⚽', title: 'Golden Boot', unit: 'goals', entries: [
          { name: 'Tubu', value: 11 }, { name: 'Choton', value: 2 }, { name: 'Kelly', value: 1 }, { name: 'Extra', value: 1 },
        ] },
        { icon: '⭐', title: 'Man of the Season', unit: 'awards', entries: [{ name: 'Tubu', value: 1 }] },
      ],
    });

    expect(text).toBe([
      '🏆 *Hall of Fame*',
      'Season 4 (November) · Standings so far',
      '',
      '⚽ *Golden Boot*',
      '🥇 Tubu · 11 goals',
      '🥈 Choton · 2 goals',
      '🥉 Kelly · 1 goal',
      '',
      '⭐ *Man of the Season*',
      '🥇 Tubu · 1 award',
      '',
      '🔗 https://stats.example/seasons?season=4',
    ].join('\n'));
  });

  it('says final for sealed seasons and handles awards nobody won', () => {
    const text = buildHallOfFameShareText({
      seasonLabel: 'Season 3 (October)',
      isSealed: true,
      url,
      categories: [{ icon: '🧤', title: 'Golden Glove', unit: 'clean sheets', entries: [{ name: 'X', value: 0 }] }],
    });
    expect(text).toContain('Season 3 (October) · Final results');
    expect(text).toContain('🧤 *Golden Glove*\nNo winner yet');
  });
});
