import { describe, expect, it } from 'vitest';
import { fullName, parseHandicapIndex, splitName, suggestUsername, validateProfile } from './profile';

describe('profile helpers', () => {
  it('splits a display name into first and last', () => {
    expect(splitName('Troy Stefano')).toEqual({ firstName: 'Troy', lastName: 'Stefano' });
    expect(splitName('Mary Ann Smith')).toEqual({ firstName: 'Mary Ann', lastName: 'Smith' });
    expect(splitName('Cher')).toEqual({ firstName: 'Cher', lastName: '' });
    expect(splitName(null)).toEqual({ firstName: '', lastName: '' });
  });

  it('suggests a valid username from an email', () => {
    expect(suggestUsername('Troy.Stefano+golf@gmail.com')).toBe('troystefanogolf');
    expect(suggestUsername('ab@x.com')).toBe('abgolfer');
    expect(suggestUsername('a.very.long.name.that.keeps.going@x.com')).toHaveLength(20);
  });

  it('validates required fields, username format and picture links', () => {
    const ok = { firstName: 'Troy', lastName: 'S', username: 'troy_s', photoUrl: 'https://x.com/a.png' };
    expect(validateProfile(ok)).toEqual({});
    expect(validateProfile({ ...ok, firstName: ' ' }).firstName).toBeTruthy();
    expect(validateProfile({ ...ok, username: 'Tr' }).username).toBeTruthy();
    expect(validateProfile({ ...ok, username: 'has space' }).username).toBeTruthy();
    expect(validateProfile({ ...ok, username: 'TROY_S' })).toEqual({}); // normalized to lowercase
    expect(validateProfile({ ...ok, photoUrl: 'javascript:alert(1)' }).photoUrl).toBeTruthy();
    expect(validateProfile({ ...ok, photoUrl: null })).toEqual({});
  });

  it('reads a handicap index', () => {
    expect(['', '12.44', '+2.1', '0', '55', 'abc'].map(parseHandicapIndex)).toEqual([null, 12.4, -2.1, 0, undefined, undefined]);
  });

  it('joins full names', () => {
    expect(fullName({ firstName: 'Troy', lastName: 'Stefano' })).toBe('Troy Stefano');
    expect(fullName(null)).toBe('');
  });
});
