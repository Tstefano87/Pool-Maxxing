// Team formats (best ball, scramble), skins and the Ryder Cup. Handicap allowances follow the
// USGA's recommendations (Rules of Handicapping, Appendix C).
import { courseHandicap, playMatch, rank, sideHole, type Ball, type Card, type Course, type Group, type MatchState } from './scoring';

export type SessionKind = 'singles' | 'fourball' | 'foursomes' | 'scramble';
export const SESSION_KINDS: Record<SessionKind, { label: string; per: 1 | 2; how: string }> = {
  singles: { label: 'Singles', per: 1, how: 'One against one.' },
  fourball: { label: 'Four-ball', per: 2, how: 'Pairs; each golfer plays their own ball and the better score counts.' },
  foursomes: { label: 'Foursomes', per: 2, how: 'Pairs share one ball and take turns hitting it.' },
  scramble: { label: 'Scramble', per: 2, how: 'Pairs both hit, pick the better shot and play on from there.' },
};
export type Session = { id: string; name: string; kind: SessionKind };
export type RyderMatch = { id: string; session: string; a: string[]; b: string[] };
export type Ryder = { teams: [string, string]; side: Record<string, 0 | 1>; sessions: Session[]; matches: RyderMatch[] };
export const newRyder = (): Ryder => ({ teams: ['Team 1', 'Team 2'], side: {}, sessions: [{ id: 's1', name: 'Singles', kind: 'singles' }], matches: [] });

type Cards = Record<string, Card>;
const pct = (h: number, p: number) => Math.round(h * p);
const chOf = (cards: Cards, c: Course, on: boolean) => (u: string) => (on ? courseHandicap(cards[u]?.index ?? null, c) : 0);

/** Scramble team handicap: the team's course handicaps low to high at 35/15% (2), 30/20/10% (3) or 25/20/15/10% (4+). */
export function scrambleHandicap(chs: number[]) {
  const shares = chs.length <= 1 ? [1] : chs.length === 2 ? [0.35, 0.15] : chs.length === 3 ? [0.3, 0.2, 0.1] : [0.25, 0.2, 0.15, 0.1];
  return Math.round([...chs].sort((x, y) => x - y).reduce((t, h, i) => t + h * (shares[i] ?? 0), 0));
}

// ── Best ball and scramble ────────────────────────────────────────────────────

export const teamCardId = (g: Group) => 't-' + g.id;

/** A team's balls: every golfer at 85% in best ball; one team card in a scramble. */
export function teamBalls(format: 'bestball' | 'scramble', g: Group, cards: Cards, c: Course, handicaps: boolean): Ball[] {
  const ch = chOf(cards, c, handicaps);
  if (format === 'scramble') return [{ strokes: cards[teamCardId(g)]?.strokes ?? [], ch: scrambleHandicap(g.uids.map(ch)) }];
  return g.uids.map((u) => ({ strokes: cards[u]?.strokes ?? [], ch: pct(ch(u), 0.85) }));
}

export type TeamRow = { id: string; name: string; uids: string[]; holes: (number | null)[]; thru: number; total: number; toPar: number; pos: string };

/** Team leaderboard: a hole counts once every ball in the team has a score. */
export function teamBoard(format: 'bestball' | 'scramble', groups: Group[], cards: Cards, c: Course, handicaps: boolean, best: number): TeamRow[] {
  const count = format === 'scramble' ? 1 : best;
  const rows = groups.filter((g) => g.uids.length).map((g) => {
    const balls = teamBalls(format, g, cards, c, handicaps);
    const n = Math.min(count, balls.length);
    const holes = c.par.map((_, i) => sideHole(balls, i, c, n));
    const played = holes.flatMap((h, i) => (h == null ? [] : [{ h, par: c.par[i] * n }]));
    const total = played.reduce((t, x) => t + x.h, 0);
    return { id: g.id, name: g.name, uids: g.uids, holes, thru: played.length, total, toPar: total - played.reduce((t, x) => t + x.par, 0) };
  });
  return rank(rows, (r) => r.toPar, (r) => r.thru);
}

/** Teams head to head in order: the 1st team plays the 2nd, the 3rd the 4th. */
export function teamMatches(format: 'bestball' | 'scramble', groups: Group[], cards: Cards, c: Course, handicaps: boolean, best: number) {
  const teams = groups.filter((g) => g.uids.length);
  const count = format === 'scramble' ? 1 : best;
  const out: (MatchState & { a: Group; b: Group })[] = [];
  for (let k = 0; k + 1 < teams.length; k += 2) {
    const [a, b] = [teams[k], teams[k + 1]];
    out.push({ a, b, ...playMatch(teamBalls(format, a, cards, c, handicaps), teamBalls(format, b, cards, c, handicaps), c, count) });
  }
  return out;
}

// ── Skins ─────────────────────────────────────────────────────────────────────

export type SkinsResult = {
  /** Holes decided so far, in order: who won it (null: tied) and how many skins it was worth. */
  holes: { winner: string | null; value: number }[];
  won: Record<string, number>;
  /** Skins riding on the next hole from ties. */
  pot: number;
};

/** Skins off the lowest handicap. Holes are settled in order, once every golfer has a score. */
export function skins(cards: Card[], c: Course, handicaps: boolean, carry: boolean): SkinsResult {
  const chs = cards.map((x) => (handicaps ? courseHandicap(x.index, c) : 0));
  const low = Math.min(...chs);
  const balls = cards.map((x, k) => ({ strokes: x.strokes, ch: chs[k] - low }));
  const won: Record<string, number> = Object.fromEntries(cards.map((x) => [x.uid, 0]));
  const holes: SkinsResult['holes'] = [];
  let pot = 0;
  for (let i = 0; i < c.par.length && cards.length; i++) {
    const nets = balls.map((b) => sideHole([b], i, c));
    if (nets.some((x) => x == null)) break;
    const best = Math.min(...(nets as number[]));
    const at = nets.flatMap((x, k) => (x === best ? [k] : []));
    const value = 1 + pot;
    if (at.length === 1) {
      won[cards[at[0]].uid] += value;
      holes.push({ winner: cards[at[0]].uid, value });
      pot = 0;
    } else {
      holes.push({ winner: null, value });
      pot = carry ? value : 0;
    }
  }
  return { holes, won, pot };
}

// ── Ryder Cup ─────────────────────────────────────────────────────────────────

/** A match's balls, each with its own card: one per golfer in singles and four-ball, one per side otherwise. */
export function matchBalls(m: RyderMatch, kind: SessionKind) {
  const own = kind === 'singles' || kind === 'fourball';
  const list: { side: 0 | 1; uids: string[] }[] = own
    ? [...m.a.map((u) => ({ side: 0 as const, uids: [u] })), ...m.b.map((u) => ({ side: 1 as const, uids: [u] }))]
    : [{ side: 0, uids: m.a }, { side: 1, uids: m.b }];
  return list.map((b, k) => ({ ...b, id: 'm-' + m.id + '-' + k }));
}

/** Handicap for one ball: singles 100%, four-ball 90%, foursomes 50% of the pair's total, scramble 35/15%. */
export function ballHandicap(kind: SessionKind, chs: number[]) {
  if (kind === 'fourball') return pct(chs[0] ?? 0, 0.9);
  if (kind === 'foursomes') return pct(chs.reduce((t, h) => t + h, 0), 0.5);
  if (kind === 'scramble') return scrambleHandicap(chs);
  return chs[0] ?? 0;
}

export const kindOf = (r: Ryder, m: RyderMatch): SessionKind => r.sessions.find((s) => s.id === m.session)?.kind ?? 'singles';

export function ryderMatch(r: Ryder, m: RyderMatch, cards: Cards, c: Course, handicaps: boolean): MatchState {
  const kind = kindOf(r, m);
  const ch = chOf(cards, c, handicaps);
  const balls = matchBalls(m, kind).map((b) => ({ side: b.side, strokes: cards[b.id]?.strokes ?? [], ch: ballHandicap(kind, b.uids.map(ch)) }));
  if (!m.a.length || !m.b.length) return { up: 0, thru: 0, done: false, label: 'Not set' };
  return playMatch(balls.filter((b) => b.side === 0), balls.filter((b) => b.side === 1), c);
}

/** Team points: 1 for a win, ½ each for a halve. Projected adds matches in play as they stand. */
export function ryderPoints(r: Ryder, cards: Cards, c: Course, handicaps: boolean) {
  const points: [number, number] = [0, 0];
  const projected: [number, number] = [0, 0];
  const results = r.matches.map((m) => {
    const s = ryderMatch(r, m, cards, c, handicaps);
    const share: [number, number] = s.up > 0 ? [1, 0] : s.up < 0 ? [0, 1] : [0.5, 0.5];
    if (s.thru) for (const k of [0, 1] as const) {
      projected[k] += share[k];
      if (s.done) points[k] += share[k];
    }
    return { m, s };
  });
  return { points, projected, results, toWin: r.matches.length / 2 + 0.5 };
}

/** ½ points as "½": 3.5 → "3½". */
export const pts = (n: number) => (Math.floor(n) || (n % 1 ? '' : '0')) + (n % 1 ? '½' : '');

/** Cards several golfers share, and who may write each: scramble teams and Ryder Cup balls. Kept on the tournament for the rules. */
export function sharedCards(format: string, groups: Group[], ryder: Ryder | null): Record<string, string[]> {
  if (format === 'scramble') return Object.fromEntries(groups.filter((g) => g.uids.length).map((g) => [teamCardId(g), g.uids]));
  if (format === 'ryder' && ryder)
    return Object.fromEntries(ryder.matches.flatMap((m) => matchBalls(m, kindOf(ryder, m)).map((b) => [b.id, [...m.a, ...m.b]])));
  return {};
}
