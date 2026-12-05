export interface ShareRankEntry {
  name: string;
  value: number;
}

export interface ShareCategory {
  icon: string;
  title: string;
  unit: string;
  entries: ShareRankEntry[];
}

export interface HallOfFameShareInput {
  seasonLabel: string;
  isSealed: boolean;
  categories: ShareCategory[];
  url: string;
}

const MEDALS = ['🥇', '🥈', '🥉'];

/** Text for sharing a season's Hall of Fame: top 3 of each award, then a link back. */
export function buildHallOfFameShareText({ seasonLabel, isSealed, categories, url }: HallOfFameShareInput): string {
  const lines: string[] = [
    '🏆 *Hall of Fame*',
    `${seasonLabel} · ${isSealed ? 'Final results' : 'Standings so far'}`,
  ];

  for (const c of categories) {
    lines.push('', `${c.icon} *${c.title}*`);
    const entries = c.entries.filter(e => e.value > 0).slice(0, 3);
    if (entries.length === 0) {
      lines.push('No winner yet');
      continue;
    }
    entries.forEach((e, i) => {
      const unit = e.value === 1 ? c.unit.replace(/s$/, '') : c.unit;
      lines.push(`${MEDALS[i]} ${e.name} · ${e.value} ${unit}`);
    });
  }

  lines.push('', `🔗 ${url}`);
  return lines.join('\n');
}

/** Link that opens the Hall of Fame on a given season. */
export function hallOfFameUrl(origin: string, seasonNumber: number): string {
  return `${origin}/seasons?season=${seasonNumber}`;
}
