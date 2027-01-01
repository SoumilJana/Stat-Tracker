import { describe, expect, it } from 'vitest';
import { canSeeMePage } from '../featureFlags';

describe('canSeeMePage', () => {
  it('lets only admins in until launch', () => {
    expect(canSeeMePage({ role: 'admin' })).toBe(true);
    for (const profile of [{ role: 'player' }, { role: 'manager' }, {}, null, undefined]) {
      expect(canSeeMePage(profile)).toBe(false);
    }
  });
});
