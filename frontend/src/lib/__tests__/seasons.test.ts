import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildSeasons, getCurrentSeason } from '../seasons';

const at = (iso: string) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(iso));
  return buildSeasons();
};

describe('seasons', () => {
  afterEach(() => vi.useRealTimers());

  it('keeps 2026 seasons monthly', () => {
    const december = getCurrentSeason(at('2026-12-31T23:59:59Z'));
    expect(december).toMatchObject({
      number: 5,
      label: 'Season 5 (December)',
      startDate: '2026-12-01T00:00:00.000Z',
      endDate: '2027-01-01T00:00:00.000Z',
    });
  });

  it('covers two months from January 2027', () => {
    const season = getCurrentSeason(at('2027-02-28T12:00:00Z'));
    expect(season).toMatchObject({
      number: 6,
      label: 'Season 6 (Jan–Feb 2027)',
      startDate: '2027-01-01T00:00:00.000Z',
      endDate: '2027-03-01T00:00:00.000Z',
    });
  });

  it('makes six seasons in 2027 with no gaps', () => {
    const year = at('2027-12-31T12:00:00Z').filter(s => s.startDate.startsWith('2027')).reverse();
    expect(year.map(s => s.number)).toEqual([6, 7, 8, 9, 10, 11]);
    year.slice(1).forEach((s, i) => expect(s.startDate).toBe(year[i].endDate));
    expect(year[5].endDate).toBe('2028-01-01T00:00:00.000Z');
  });

  it('starts the next season on the 1st', () => {
    expect(getCurrentSeason(at('2027-03-01T00:00:00Z')).number).toBe(7);
  });
});
