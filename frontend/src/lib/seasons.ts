export interface SeasonDef {
  number: number;
  label: string;
  shortLabel: string;
  startDate: string;
  endDate: string;
}

// Seasons were monthly up to December 2026. From this date each one covers two months.
const TWO_MONTH_SEASONS_FROM = Date.UTC(2027, 0, 1);

const monthName = (d: Date, month: 'long' | 'short') =>
  d.toLocaleDateString('en-US', { month, timeZone: 'UTC' });

export function buildSeasons(): SeasonDef[] {
  const list: SeasonDef[] = [
    {
      number: 1,
      label: 'Season 1 (August)',
      shortLabel: 'S1',
      startDate: '2026-08-08T00:00:00Z',
      endDate:   '2026-09-06T00:00:00Z',
    },
    {
      number: 2,
      label: 'Season 2 (September)',
      shortLabel: 'S2',
      startDate: '2026-09-06T00:00:00Z',
      endDate:   '2026-10-01T00:00:00Z',
    },
  ];

  let n = 3;
  let d = new Date(Date.UTC(2026, 9, 1));
  const now = Date.now();

  while (d.getTime() <= now) {
    const twoMonths = d.getTime() >= TWO_MONTH_SEASONS_FROM;
    const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (twoMonths ? 2 : 1), 1));
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));

    const period = twoMonths
      ? `${monthName(d, 'short')}–${monthName(last, 'short')} ${d.getUTCFullYear()}`
      : monthName(d, 'long');

    list.push({
      number: n,
      label: `Season ${n} (${period})`,
      shortLabel: 'S' + n,
      startDate: d.toISOString(),
      endDate:   next.toISOString(),
    });
    d = next;
    n++;
  }

  return list.reverse();
}

export function getCurrentSeason(seasons: SeasonDef[]): SeasonDef {
  const now = new Date();
  return seasons.find(s => new Date(s.startDate) <= now && now < new Date(s.endDate)) || seasons[0];
}
