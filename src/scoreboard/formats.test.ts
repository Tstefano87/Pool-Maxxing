import { describe, expect, it } from 'vitest';
import { ballHandicap, matchBalls, pts, ryderPoints, scrambleHandicap, sharedCards, skins, teamBoard, teamMatches, type Ryder } from './formats';
import type { Card, Course, Group } from './scoring';

const par = [4, 4, 3, 5, 4, 4, 3, 5, 4]; // 9 holes, par 36
const course: Course = { name: 'Nine', city: '', tee: 'White', rating: null, slope: null, par, hcp: [1, 2, 3, 4, 5, 6, 7, 8, 9], yards: null, sourceId: null };
const card = (uid: string, strokes: number[], index: number | null = null): Card => ({ uid, index, strokes: [...strokes, ...Array(9 - strokes.length).fill(0)] });
const cardsOf = (...cs: Card[]) => Object.fromEntries(cs.map((x) => [x.uid, x]));
const g = (id: string, uids: string[]): Group => ({ id, name: 'Team ' + id, teeTime: '', uids, scorerUid: uids[0] });

describe('handicap allowances', () => {
  it('weights scramble teams low to high', () => {
    expect(scrambleHandicap([20, 10])).toBe(Math.round(10 * 0.35 + 20 * 0.15)); // 6.5 → 7
    expect(scrambleHandicap([4, 8, 12, 16])).toBe(Math.round(1 + 1.6 + 1.8 + 1.6)); // 6
    expect(ballHandicap('fourball', [10])).toBe(9);
    expect(ballHandicap('foursomes', [10, 15])).toBe(13); // 12.5 rounds up
  });
});

describe('best ball and scramble', () => {
  const cards = cardsOf(card('a', [4, 5, 3]), card('b', [5, 3, 4]), card('c', [6, 6, 6]), card('d', [4, 4, 3]));
  it('counts the best ball, or the best two, once every golfer in the team has a score', () => {
    const [t1, t2] = [g('1', ['a', 'b']), g('2', ['c', 'd'])];
    const one = teamBoard('bestball', [t1, t2], cards, course, false, 1);
    expect(one.map((r) => [r.id, r.thru, r.total, r.toPar, r.pos])).toEqual([['1', 3, 10, -1, '1'], ['2', 3, 11, 0, '2']]);
    expect(teamBoard('bestball', [t1], cards, course, false, 2)[0]).toMatchObject({ total: 9 + 8 + 7, toPar: 24 - 22 });
    expect(teamBoard('bestball', [g('3', ['a', 'x'])], cards, course, false, 1)[0].thru).toBe(0); // x has no card yet
  });
  it('plays teams head to head', () => {
    const m = teamMatches('bestball', [g('1', ['a', 'b']), g('2', ['c', 'd'])], cards, course, false, 1)[0];
    expect(m).toMatchObject({ up: 1, thru: 3, label: '1 UP thru 3' }); // 4v4, 3v4, 3v3
  });
  it('scores a scramble from the team card', () => {
    const team = g('7', ['a', 'b']);
    const row = teamBoard('scramble', [team], cardsOf(card('t-7', [3, 4, 3])), course, false, 1)[0];
    expect(row).toMatchObject({ thru: 3, total: 10, toPar: -1 });
    expect(sharedCards('scramble', [team], null)).toEqual({ 't-7': ['a', 'b'] });
  });
});

describe('skins', () => {
  const cs = [card('a', [4, 4, 3, 5]), card('b', [4, 3, 3, 6]), card('c', [4, 5, 2, 5])];
  it('carries ties to the next hole', () => {
    const r = skins(cs, course, false, true);
    expect(r.holes).toEqual([{ winner: null, value: 1 }, { winner: 'b', value: 2 }, { winner: 'c', value: 1 }, { winner: null, value: 1 }]);
    expect(r).toMatchObject({ won: { a: 0, b: 2, c: 1 }, pot: 1 });
  });
  it('loses ties without carry-over, and stops at a hole someone has not played', () => {
    const r = skins([...cs, card('d', [4])], course, false, false);
    expect(r.holes).toEqual([{ winner: null, value: 1 }]);
    expect(skins(cs, course, false, false).won).toEqual({ a: 0, b: 1, c: 1 });
  });
});

describe('Ryder Cup', () => {
  const r: Ryder = {
    teams: ['Blue', 'Red'], side: {},
    sessions: [{ id: 's1', name: 'Saturday', kind: 'fourball' }, { id: 's2', name: 'Sunday', kind: 'singles' }],
    matches: [{ id: 'x', session: 's1', a: ['a', 'b'], b: ['c', 'd'] }, { id: 'y', session: 's2', a: ['a'], b: ['c'] }],
  };
  it('gives each golfer a ball in four-ball and singles', () => {
    expect(matchBalls(r.matches[0], 'fourball').map((b) => [b.id, b.side])).toEqual([['m-x-0', 0], ['m-x-1', 0], ['m-x-2', 1], ['m-x-3', 1]]);
    expect(matchBalls(r.matches[0], 'scramble').map((b) => b.uids)).toEqual([['a', 'b'], ['c', 'd']]);
    expect(sharedCards('ryder', [], r)['m-y-1']).toEqual(['a', 'c']);
  });
  it('adds up points, with matches in play only in the projection', () => {
    const won = [3, 3, 3, 3, 3, 3, 3, 3, 3];
    const lost = [5, 5, 5, 5, 5, 5, 5, 5, 5];
    const cards = cardsOf(card('m-x-0', won), card('m-x-1', lost), card('m-x-2', lost), card('m-x-3', lost), card('m-y-0', [4]), card('m-y-1', [5]));
    const p = ryderPoints(r, cards, course, false);
    expect(p.results.map((x) => x.s.label)).toEqual(['5&4', '1 UP thru 1']);
    expect(p).toMatchObject({ points: [1, 0], projected: [2, 0], toWin: 1.5 });
    expect([pts(0), pts(0.5), pts(3.5), pts(2)]).toEqual(['0', '½', '3½', '2']);
  });
});
