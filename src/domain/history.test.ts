import { describe, expect, it } from 'vitest';
import { beatPct, buildPoolRecord, historyStats, type PoolRecord } from './history';
import type { DraftDoc, EventDoc } from './hostedState';
import type { Profile } from './profile';

const prof = (uid: string, firstName: string): Profile => ({ uid, firstName, lastName: 'X', username: uid, photoUrl: null });
const profiles = [prof('a', 'Ann'), prof('b', 'Bob'), prof('c', 'Cy')];
const pool = {
  id: 'p1', name: 'Augusta crew', eventId: '2027-masters-tournament', eventName: 'Masters Tournament', eventStart: '2027-04-08',
  hostUid: 'a', buyIn: 20, memberUids: ['a', 'b', 'c'],
  scoring: { mode: 'stroke' as const, scoresCount: 'all' as const, teamSize: 1 },
};
const draft: DraftDoc = {
  hostUid: 'a', order: ['a', 'b', 'c'], draftType: 'snake', teamSize: 1, field: ['G1', 'G2', 'G3'],
  picks: [{ uid: 'a', golfer: 'G1' }, { uid: 'b', golfer: 'G2' }, { uid: 'c', golfer: 'G3' }],
  taken: ['G1', 'G2', 'G3'], status: 'done',
};
const done = (pos: string, score: string, r: number) => ({ pos, score, thru: 'F', r1: r, r2: r, r3: r, r4: r, total: 4 * r });
const ev: EventDoc = { par: '72', liveScores: { G1: done('T2', '-8', 70), G2: done('1', '-12', 69), G3: done('T2', '-8', 70) } };

describe('pool history', () => {
  const rec = buildPoolRecord(pool, draft, ev, profiles);

  it('records final places, sharing a place on a tie', () => {
    expect(rec.teams.map((t) => [t.uid, t.place, t.valText])).toEqual([
      ['b', 1, '-12'],
      ['a', 2, '-8'],
      ['c', 2, '-8'],
    ]);
    expect(rec.teams[0].picks).toEqual([{ golfer: 'G2', pos: '1', toPar: -12 }]);
    expect(rec).toMatchObject({ poolId: 'p1', mode: 'stroke', buyIn: 20, memberUids: ['a', 'b', 'c'] });
  });

  it('turns records into finishes, golfers, rivals and champions', () => {
    const later: PoolRecord = { ...rec, poolId: 'p2', eventName: 'RBC Heritage', eventStart: '2027-04-15',
      teams: [{ ...rec.teams[1], place: 1 }, { ...rec.teams[0], place: 2 }] };
    const s = historyStats([later, rec], 'a');
    expect(s.finishes.map((f) => [f.label, f.place, f.beat])).toEqual([['Masters Tournament', 2, 50], ['RBC Heritage', 1, 100]]);
    expect(s).toMatchObject({ played: 2, wins: 1, podiums: 2, avgBeat: 75 });
    expect(s.placeCounts).toEqual([{ place: 1, count: 1 }, { place: 2, count: 1 }]);
    expect(s.mostDrafted[0]).toEqual({ golfer: 'G1', picks: 2, onWinners: 1, avgFinish: 2, best: 'T2' });
    expect(s.rivals.find((r) => r.uid === 'b')).toMatchObject({ meetings: 2, ahead: 1, behind: 1 });
    expect(s.champions.map((c) => [c.name, c.wins])).toEqual([['Ann X', 1], ['Bob X', 1]]);
  });

  it('beat-the-field share', () => {
    expect(beatPct(1, 10)).toBe(100);
    expect(beatPct(10, 10)).toBe(0);
    expect(beatPct(1, 1)).toBe(100);
  });

  it('is all zeros with no history', () => {
    expect(historyStats([], 'a')).toMatchObject({ played: 0, wins: 0, avgBeat: null, placeCounts: [], rivals: [] });
  });
});
