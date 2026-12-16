import { describe, expect, it } from 'vitest';
import { teamForEmail } from './members';
import { defaultState, mergeState } from './state';

const S = mergeState(defaultState(), {
  users: {
    Troy: { code: 'x', email: 'Troy@Example.com ' },
    Joey: { code: 'y', email: 'joey@example.com', isAdmin: true },
    Charlie: { code: 'z' },
  },
});

describe('teamForEmail', () => {
  it('matches case- and whitespace-insensitively', () => {
    expect(teamForEmail(S, 'troy@example.com')).toBe('Troy');
    expect(teamForEmail(S, '  JOEY@example.com')).toBe('Joey');
  });
  it('returns null for unknown or empty emails', () => {
    expect(teamForEmail(S, 'someone@else.com')).toBeNull();
    expect(teamForEmail(S, '')).toBeNull();
    expect(teamForEmail(S, null)).toBeNull();
  });
});
