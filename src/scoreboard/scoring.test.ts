import { describe, expect, it } from 'vitest';
import { cardLine, courseHandicap, fitCard, leaderboard, matches, strokesOn, toPar, type Card, type Course } from './scoring';

const par = [4, 4, 3, 5, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 5, 4]; // 72
const hcp = [1, 11, 17, 5, 9, 3, 15, 7, 13, 2, 12, 18, 6, 10, 4, 16, 8, 14];
const course: Course = { name: 'Test', city: '', tee: 'White', rating: 72, slope: 113, par, hcp, yards: null, sourceId: null };
const card = (uid: string, index: number | null, strokes: number[]): Card => ({ uid, index, strokes: [...strokes, ...Array(18 - strokes.length).fill(0)] });

describe('handicaps', () => {
  it('gives course handicap from index, slope and rating', () => {
    expect(courseHandicap(10, course)).toBe(10);
    expect(courseHandicap(10, { ...course, slope: 130, rating: 70.5 })).toBe(10); // 11.5 - 1.5
    expect(courseHandicap(null, course)).toBe(0);
    expect(courseHandicap(10, { ...course, slope: null })).toBe(10);
  });
  it('spreads strokes over the hardest holes, and gives them back on the easiest for plus handicaps', () => {
    expect(strokesOn(0, 1, course)).toBe(1); // SI 1
    expect(strokesOn(1, 1, course)).toBe(0);
    expect(strokesOn(0, 20, course)).toBe(2); // 18 + SI 1..2 get two
    expect(strokesOn(11, -1, course)).toBe(-1); // SI 18 hole
    expect(strokesOn(0, -1, course)).toBe(0);
  });
});

describe('cards and leaderboards', () => {
  it('totals gross, net and Stableford points over holes played', () => {
    const l = cardLine(card('a', 18, [5, 5, 3]), course, true); // bogey, bogey, par; a stroke a hole
    expect(l).toMatchObject({ thru: 3, gross: 13, grossToPar: 2, net: 10, netToPar: -1, points: 2 + 2 + 3 });
  });
  it('ranks by net with ties, and puts golfers who have not started last', () => {
    const cards = [card('a', 0, [4, 4]), card('b', 18, [5, 5]), card('c', 0, [5, 4]), card('d', 0, [])];
    const lb = leaderboard('stroke', cards, course, true);
    expect(lb.map((r) => [r.uid, r.pos])).toEqual([['a', 'T1'], ['b', 'T1'], ['c', '3'], ['d', '—']]);
    expect(leaderboard('stroke', cards, course, false).map((r) => r.uid)).toEqual(['a', 'c', 'b', 'd']);
    expect(leaderboard('stableford', cards, course, true)[0].points).toBe(4);
  });
  it('formats to par', () => expect([toPar(-2), toPar(0), toPar(3)]).toEqual(['-2', 'E', '+3']));
  it('fits a card saved for another course to this one', () => {
    const nine = { ...course, par: par.slice(0, 9), hcp: [1, 2, 3, 4, 5, 6, 7, 8, 9] };
    expect(fitCard({ uid: 'a', index: null, strokes: Array(18).fill(4) }, nine).strokes).toHaveLength(9);
    expect(fitCard({ uid: 'a', index: null, strokes: [5, 4] }, course).strokes).toEqual([5, 4, ...Array(16).fill(0)]);
  });
});

describe('match play', () => {
  const g = [{ id: 'g', name: 'Group 1', teeTime: '', uids: ['a', 'b'], scorerUid: 'a' }];
  it('counts holes up, with strokes for the higher handicap', () => {
    const cards = { a: card('a', 0, [4, 4, 3]), b: card('b', 1, [5, 3, 3]) }; // b gets a stroke on hole 1 (SI 1)
    expect(matches(g, cards, course, true)[0]).toMatchObject({ up: -1, thru: 3, label: '1 UP thru 3' });
    expect(matches(g, cards, course, false)[0]).toMatchObject({ up: 0, label: 'All square thru 3' });
  });
  it('closes out a match early', () => {
    const won = Array(18).fill(3);
    const lost = Array(18).fill(5);
    const m = matches(g, { a: card('a', 0, won.slice(0, 10)), b: card('b', 0, lost.slice(0, 10)) }, course, false)[0];
    expect(m).toMatchObject({ up: 10, done: true, label: '10&8' });
    expect(matches(g, {}, course, false)[0].label).toBe('Not started');
  });
});
