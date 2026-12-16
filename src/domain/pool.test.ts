import { describe, expect, it } from 'vitest';
import { Pool, splitPlaces } from './pool';
import { defaultState, mergeState } from './state';
import { buildSnake } from './draft';
import { decodeKeysDeep, encodeKeysDeep } from '../lib/keys';
import { fmtScore } from './format';

function poolWith(overrides: Record<string, any>) {
  return new Pool(mergeState(defaultState(), { draftLocked: true, ...overrides }));
}

const finished = (r1: number, r2: number, r3: number, r4: number, pos: string) => ({ pos, thru: 'F', r1, r2, r3, r4, today: '0' });

describe('scoring (ported from legacy)', () => {
  const liveScores = {
    'Alpha One': finished(68, 68, 68, 68, '1'), // -16
    'Bravo Two': finished(70, 70, 70, 70, '2'), // -8
    'Charlie Three': finished(72, 72, 72, 72, 'T3'), // E
    'Delta Four': finished(72, 72, 75, 76, 'T3'), // +7
    'Echo Cut': { pos: '-', thru: 'CUT', cut: true, r1: 78, r2: 80, r3: null, r4: null },
  };
  const base = {
    users: { Ann: { code: 'a' }, Bob: { code: 'b' } },
    teams: {
      Ann: { picks: ['Alpha One', 'Echo Cut'], wc: {} },
      Bob: { picks: ['Bravo Two', 'Charlie Three'], wc: {} },
    },
    liveScores,
  };

  it('scores a finished golfer to par', () => {
    const pool = poolWith(base);
    expect(pool.tournamentStarted()).toBe(true);
    expect(pool.playerScore('Alpha One').total).toBe(-16);
    expect(fmtScore(pool.playerScore('Delta Four').total)).toBe('+7');
  });

  it("gives a missed-cut golfer the field's worst R3/R4", () => {
    const pool = poolWith(base);
    const subs = pool.cutSubs();
    expect(subs.r3).toBe(75);
    expect(subs.r4).toBe(76);
    // 78 + 80 + 75 + 76 = 309 strokes = +21 on par 72
    expect(pool.playerScore('Echo Cut').total).toBe(21);
    expect(pool.playerScore('Echo Cut').cut).toBe(true);
  });

  it('sums all scores by default and ranks low to high', () => {
    const pool = poolWith(base);
    expect(pool.teamToPar('Ann')).toBe(5); // -16 + 21
    expect(pool.teamToPar('Bob')).toBe(-8); // -8 + 0
    expect(pool.rankedTeams().map((r) => r.name)).toEqual(['Bob', 'Ann']);
  });

  it('counts only the best N when configured', () => {
    const pool = poolWith({ ...base, scoring: { ...defaultState().scoring, scoresCount: 1 } });
    expect(pool.teamToPar('Ann')).toBe(-16);
    expect([...pool.countedSet('Ann')]).toEqual(['Alpha One']);
  });

  it('applies a stroke bonus for holding the leader', () => {
    const pool = poolWith({ ...base, bonuses: { 1: { type: 'strokes', val: 3 }, 2: { type: 'none', val: 0 }, 3: { type: 'none', val: 0 } } });
    expect(pool.bonusesFor('Ann')).toHaveLength(1);
    expect(pool.teamToPar('Ann')).toBe(2);
  });

  it('sums actual strokes for the strokes view', () => {
    const pool = poolWith(base);
    expect(pool.teamStrokes('Ann')).toBe(272 + 309);
  });

  it('returns null team totals before the tournament starts', () => {
    const pool = poolWith({ ...base, liveScores: {} });
    expect(pool.tournamentStarted()).toBe(false);
    expect(pool.teamToPar('Ann')).toBeNull();
  });

  it('matches golfers across accents', () => {
    const pool = poolWith({ ...base, liveScores: { 'Ludvig Aberg': finished(70, 70, 70, 70, '1') } });
    expect(pool.gpd('Ludvig Åberg').pos).toBe('1');
  });

  describe('new formats', () => {
    const withScoring = (scoring: Record<string, any>, extra: Record<string, any> = {}) =>
      poolWith({ ...base, ...extra, scoring: { ...defaultState().scoring, ...scoring } });

    it('splits tied places', () => {
      expect(splitPlaces([10, 8, 6], 1, 2)).toBe(9);
    });

    it('scores finish-position points', () => {
      const pool = withScoring({ mode: 'points' });
      expect(pool.playerPoints('Charlie Three')).toBe(55); // T3: (60 + 50) / 2
      expect(pool.playerPoints('Echo Cut')).toBe(0);
      expect(pool.rankedTeams().map((r) => r.name)).toEqual(['Bob', 'Ann']); // 130 vs 100
    });

    it('projects earnings from the purse until official earnings post', () => {
      const pool = withScoring({ mode: 'projected', purse: 10_000_000 });
      expect(pool.playerProjectedEarn('Alpha One')).toBe(1_800_000);
      expect(pool.playerProjectedEarn('Charlie Three')).toBe(590_000);
    });

    it('counts the best scores each round', () => {
      const pool = withScoring({ mode: 'dailyBest', dailyCount: 2 });
      expect(pool.teamDailyRounds('Ann')).toEqual([2, 4, -1, 0]); // cut golfer gets worst R3/R4
    });

    it('breaks ties by guess and splits payouts when still tied', () => {
      const extra = {
        users: { Ann: { code: 'a', tbGuess: -12 }, Bob: { code: 'b', tbGuess: -17 }, Cy: { code: 'c' } },
        teams: { Ann: { picks: ['Charlie Three'], wc: {} }, Bob: { picks: ['Delta Four'], wc: {} }, Cy: { picks: ['Alpha One'], wc: {} } },
        payouts: { p1: 300, p2: 200, p3: 100 },
      };
      const tied = withScoring({ mode: 'points' }, extra);
      expect(tied.placings(tied.rankedTeams()).map((p) => p.label)).toEqual(['1', 'T2', 'T2']);
      expect(tied.placings(tied.rankedTeams()).map((p) => p.payout)).toEqual([300, 150, 150]);
      const guess = withScoring({ mode: 'points', tiebreakers: ['guess'] }, extra);
      expect(guess.rankedTeams().map((r) => r.name)).toEqual(['Cy', 'Bob', 'Ann']);
    });
  });
});

describe('state + keys', () => {
  it('round-trips encoded keys', () => {
    const v = { 'J.J. Spaun': { 'a/b': 1 }, list: ['x.y'] };
    expect(decodeKeysDeep(encodeKeysDeep(v))).toEqual(v);
    expect(Object.keys(encodeKeysDeep<any>(v))[0]).toBe('J%2EJ%2E Spaun');
  });

  it('restores array-shaped wc and bonuses from Firebase', () => {
    const s = mergeState(defaultState(), { teams: { A: { picks: ['x'], wc: [['y']] } }, bonuses: [null, { type: 'strokes', val: 2 }] });
    expect(s.teams.A.wc).toEqual({ 0: ['y'] });
    expect(s.bonuses[1]).toEqual({ type: 'strokes', val: 2 });
    expect(s.bonuses[2]).toEqual({ type: 'none', val: 0 });
  });

  it('builds a snake draft order', () => {
    expect(buildSnake(['A', 'B', 'C'], 2).map((s) => s.team)).toEqual(['A', 'B', 'C', 'C', 'B', 'A']);
  });
});
