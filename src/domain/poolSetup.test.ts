import { describe, expect, it } from 'vitest';
import {
  ACCESS_CODE_RE,
  defaultSetup,
  draftSlots,
  eventStartsAt,
  joinWindow,
  makeAccessCode,
  shuffle,
  toScoring,
  validatePoolSetup,
} from './poolSetup';
import { upcomingEvents } from './tournaments';

const masters = { id: '2027-masters-tournament', name: 'Masters Tournament', start: '2027-04-08', where: 'GA', kind: 'major' as const };
const now = new Date('2027-03-01T12:00:00Z');
const valid = { ...defaultSetup(masters.id), name: 'Augusta crew', draftLocal: '2027-04-07T20:00' };

describe('pool setup', () => {
  it('accepts a complete setup', () => {
    expect(validatePoolSetup(valid, masters, now)).toEqual({});
  });

  it('needs a name, an event and a draft before round 1', () => {
    const e = validatePoolSetup({ ...valid, name: ' ', draftLocal: '2027-04-09T10:00' }, masters, now);
    expect(e.name).toBeTruthy();
    expect(e.draftLocal).toMatch(/before round 1/);
    expect(validatePoolSetup(valid, null, now).eventId).toBeTruthy();
  });

  it('needs the draft at least an hour out', () => {
    const soon = new Date('2027-04-07T19:30:00');
    expect(validatePoolSetup(valid, masters, soon).draftLocal).toMatch(/an hour/);
  });

  it('takes an optional buy-in in dollars and cents', () => {
    expect(validatePoolSetup({ ...valid, buyIn: null }, masters, now).buyIn).toBeUndefined();
    expect(validatePoolSetup({ ...valid, buyIn: 25.5 }, masters, now).buyIn).toBeUndefined();
    for (const bad of [0, -5, 10_001, 12.345]) expect(validatePoolSetup({ ...valid, buyIn: bad }, masters, now).buyIn).toBeTruthy();
  });

  it('checks counted golfers against team size', () => {
    expect(validatePoolSetup({ ...valid, scoresCount: 7 }, masters, now).scoresCount).toBeTruthy();
    expect(validatePoolSetup({ ...valid, scoring: 'dailyBest', dailyCount: 0 }, masters, now).dailyCount).toBeTruthy();
  });

  it('maps each choice onto a scoring mode', () => {
    expect(toScoring(valid).mode).toBe('stroke');
    expect(toScoring({ ...valid, scoring: 'earnings', purse: 20_000_000 })).toMatchObject({ mode: 'projected', purse: 20_000_000 });
    expect(toScoring({ ...valid, scoring: 'points', madeCutPoints: 5 })).toMatchObject({ mode: 'points', madeCutPoints: 5 });
    expect(toScoring({ ...valid, scoring: 'dailyBest', dailyCount: 3 })).toMatchObject({ mode: 'dailyBest', dailyCount: 3, scoresCount: 'all' });
  });

  it('closes public pools an hour before the draft, private ones at the draft', () => {
    const draftAt = new Date('2027-04-07T20:00:00Z');
    const at = (iso: string) => new Date(iso);
    expect(joinWindow({ visibility: 'public', draftAt }, at('2027-04-07T18:59:00Z')).open).toBe(true);
    expect(joinWindow({ visibility: 'public', draftAt }, at('2027-04-07T19:00:00Z')).open).toBe(false);
    expect(joinWindow({ visibility: 'private', draftAt }, at('2027-04-07T19:30:00Z')).open).toBe(true);
    expect(joinWindow({ visibility: 'private', draftAt, status: 'drafting' }, at('2027-04-07T10:00:00Z')).open).toBe(false);
  });

  it('makes 8-character codes without look-alike letters', () => {
    for (let i = 0; i < 50; i++) expect(makeAccessCode()).toMatch(ACCESS_CODE_RE);
  });

  it('builds snake, straight and third-round-reversal orders', () => {
    const teams = (t: Parameters<typeof draftSlots>[2]) => draftSlots(['A', 'B', 'C'], 4, t).map((s) => s.team).join('');
    expect(teams('snake')).toBe('ABCCBAABCCBA');
    expect(teams('linear')).toBe('ABCABCABCABC');
    expect(teams('thirdRoundReversal')).toBe('ABCCBACBAABC');
  });

  it('shuffles without losing anyone', () => {
    expect(shuffle(['A', 'B', 'C', 'D']).sort()).toEqual(['A', 'B', 'C', 'D']);
  });

  it('lists only events that have not started', () => {
    const heritage = { ...masters, id: '2027-rbc-heritage', name: 'RBC Heritage', start: '2027-04-15', kind: 'signature' as const };
    const list = upcomingEvents([heritage, masters], new Date('2027-04-09T00:00:00Z'));
    expect(list.some((e) => e.name === 'Masters Tournament')).toBe(false);
    expect(list[0].start >= '2027-04-09').toBe(true);
    expect(eventStartsAt(masters).toISOString()).toBe('2027-04-08T05:00:00.000Z');
  });
});
