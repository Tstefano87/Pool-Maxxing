import { describe, expect, it } from 'vitest';
import { parseLeaderboard } from './espn';
// Two real golfers from ESPN's 2026 Masters leaderboard, plus one mid-round and one not yet started.
import fixture from './__fixtures__/espn-leaderboard.json';

describe('ESPN leaderboard', () => {
  const lb = parseLeaderboard(fixture)!;

  it('lists the field in leaderboard order, accents removed', () => {
    expect(lb.field).toEqual(['Rory McIlroy', 'Ludvig Aberg', 'Bryson DeChambeau', 'Scottie Scheffler']);
    expect(lb.course).toBe('Augusta National Golf Club');
    expect(lb.par).toBe('72');
    expect(lb.players['Rory McIlroy'].headshot).toMatch(/^https:\/\/a\.espncdn\.com\//);
  });

  it('reads a finished winner', () => {
    expect(lb.liveScores['Rory McIlroy']).toMatchObject({ pos: '1', score: '-12', thru: '18', cut: false, earn: 4_500_000 });
    expect(lb.liveScores['Rory McIlroy'].total).toBe(276);
  });

  it('marks a missed cut and ignores the unplayed round', () => {
    expect(lb.liveScores['Bryson DeChambeau']).toMatchObject({ pos: '-', thru: 'CUT', cut: true, wd: false, r1: 76, r2: 74, r3: null, total: 150 });
  });

  it('reads a golfer mid-round, leaving the partial round out of the total', () => {
    expect(lb.liveScores['Ludvig Aberg']).toMatchObject({ pos: 'T4', score: '-7', today: '-1', thru: '11', r3: 35, total: 138 });
  });

  it('turns a tee time in the holes column into a tee time', () => {
    expect(lb.liveScores['Scottie Scheffler'].thru).toBe('--');
    expect(lb.teeTimes['Scottie Scheffler']).toBe('2026-04-11T18:05Z');
  });

  it('is null before ESPN posts a field', () => {
    expect(parseLeaderboard({ events: [{ name: 'X', competitions: [{ competitors: [] }] }] })).toBeNull();
    expect(parseLeaderboard({})).toBeNull();
  });
});
