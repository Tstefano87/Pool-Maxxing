import { describe, expect, it } from 'vitest';
import { hostedState, memberNames, onTheClock, type DraftDoc } from './hostedState';
import { Pool } from './pool';
import type { Profile } from './profile';

const prof = (uid: string, firstName: string, lastName: string, username: string): Profile => ({
  uid, firstName, lastName, username, email: username + '@x.test', photoUrl: null,
});
const profiles = [prof('a', 'Ann', 'Lee', 'ann'), prof('b', 'Bob', 'Ray', 'bob'), prof('c', 'Ann', 'Lee', 'ann2')];
const pool = {
  name: 'Augusta crew', eventName: 'Masters Tournament', eventStart: '2027-04-08', memberUids: ['a', 'b'],
  scoring: { mode: 'stroke' as const, scoresCount: 'all' as const, teamSize: 2 },
};
const draft: DraftDoc = {
  hostUid: 'a', order: ['b', 'a'], draftType: 'snake', teamSize: 2,
  field: ['G1', 'G2', 'G3', 'G4', 'G5'],
  picks: [{ uid: 'b', golfer: 'G1' }, { uid: 'a', golfer: 'G2' }, { uid: 'a', golfer: 'G3' }],
  taken: ['G1', 'G2', 'G3'], status: 'live',
};

describe('hosted pools', () => {
  it('names members, telling apart people with the same name', () => {
    expect(memberNames(['a', 'b', 'c'], profiles)).toEqual({ a: 'Ann Lee (@ann)', b: 'Bob Ray', c: 'Ann Lee (@ann2)' });
  });

  it('knows who is on the clock in a snake draft', () => {
    expect(onTheClock(draft)).toEqual({ uid: 'b', pick: 4, round: 2, total: 4 });
    expect(onTheClock({ ...draft, picks: [...draft.picks, { uid: 'b', golfer: 'G4' }] })).toBeNull();
  });

  it('builds teams, draft order and event info for the scoring engine', () => {
    const S = hostedState(pool, draft, { liveScores: { G1: { pos: '1', thru: 'F', r1: 70, r2: 70, r3: 70, r4: 70, today: '0' } } }, profiles);
    expect(S.teams['Ann Lee'].picks).toEqual(['G2', 'G3']); // only a and b are members, so no (@ann) suffix
    expect(S.teams['Bob Ray'].picks).toEqual(['G1']);
    expect(Object.keys(S.users)).toEqual(['Bob Ray', 'Ann Lee']);
    expect(S.draftOrder).toEqual(['Bob Ray', 'Ann Lee']);
    expect(S.users['Ann Lee'].email).toBe('ann@x.test');
    expect(S.tournInfo).toMatchObject({ pool: 'Augusta crew', tournament: 'Masters Tournament', year: '2027' });
    expect(S.scoring.teamSize).toBe(2);
    expect(new Pool(S).playerScore('G1').total).toBe(-8);
  });

  it('uses the event field before a draft exists', () => {
    const S = hostedState(pool, null, { field: ['X', 'Y'] }, profiles);
    expect(S.draftablePlayers).toEqual(['X', 'Y']);
    expect(S.draftStarted).toBe(false);
    expect(Object.keys(S.users)).toHaveLength(2);
  });
});
