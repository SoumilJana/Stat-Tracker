import { afterEach, describe, expect, it, vi } from 'vitest';

const single = vi.fn();
vi.mock('../../../lib/supabase', () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: single }) }) }) },
}));

import { fetchFanTeams } from '../meApi';
import { shareCardImage } from '../shareCard';
import { cleanTeamName } from '../teams';

const file = new File(['x'], 'card.png', { type: 'image/png' });

afterEach(() => vi.unstubAllGlobals());

describe('fan teams', () => {
  it('reads as not chosen while the columns are missing', async () => {
    single.mockResolvedValueOnce({ data: null, error: { message: 'column profiles.club_team does not exist' } });
    expect(await fetchFanTeams('u1')).toEqual({ club: null, country: null });
  });

  it('trims and limits names', () => {
    expect(cleanTeamName('  ')).toBeNull();
    expect(cleanTeamName(` ${'a'.repeat(40)}`)).toHaveLength(30);
  });
});

describe('shareCardImage', () => {
  it('uses the share sheet when files can be shared', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { share, canShare: () => true });
    expect(await shareCardImage(file)).toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [file] });
  });

  it('does nothing more when the user closes the sheet', async () => {
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new DOMException('no', 'AbortError')), canShare: () => true });
    expect(await shareCardImage(file)).toBe('cancelled');
  });

  it('downloads when sharing files is unsupported', async () => {
    vi.stubGlobal('navigator', {});
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    expect(await shareCardImage(file)).toBe('downloaded');
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });
});
