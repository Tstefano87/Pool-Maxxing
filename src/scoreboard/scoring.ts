// Scoring for a tournament: course handicaps, stroke play (gross and net), Stableford and
// match play. Team formats, skins and the Ryder Cup are in formats.ts. Pure functions; the
// pages and tests share them.

export type Format = 'stroke' | 'stableford' | 'match' | 'bestball' | 'scramble' | 'skins' | 'ryder';

export const FORMATS: Record<Format, { label: string; how: string }> = {
  stroke: { label: 'Stroke play', how: 'Fewest strokes wins. With handicaps on, the leaderboard ranks by net score.' },
  stableford: { label: 'Stableford', how: 'Points per hole against par: 1 for bogey, 2 for par, 3 for birdie and so on. Most points wins.' },
  match: { label: 'Match play', how: 'Golfers play head to head within their group, hole by hole. Groups of 2 or 4 make 1 or 2 matches.' },
  bestball: { label: 'Best ball', how: 'Each group is a team. Everyone plays their own ball and the best 1 or 2 scores on each hole count.' },
  scramble: { label: 'Scramble', how: 'Each group is a team that plays one ball: everyone hits, the team picks the best shot. One card per team.' },
  skins: { label: 'Skins', how: 'Up to 4 golfers. The lowest score on a hole, alone, wins its skin. Ties carry over or are lost.' },
  ryder: { label: 'Ryder Cup', how: 'Two teams play matches over one or more sessions: singles, four-ball, foursomes or scramble. A win is 1 point, a halve ½.' },
};

/** Format settings: best scores counted (best ball), teams paired head to head, skins carry over. */
export type Opts = { best: 1 | 2; h2h: boolean; carry: boolean };
export const DEFAULT_OPTS: Opts = { best: 1, h2h: false, carry: true };
export const TEAM_FORMATS: Format[] = ['bestball', 'scramble'];

/** A course as one tournament plays it: one tee's numbers. */
export type Course = {
  name: string;
  city: string;
  tee: string;
  rating: number | null;
  slope: number | null;
  /** Par of each hole, hole 1 first. 9 or 18 holes. */
  par: number[];
  /** Stroke index (1 = hardest) of each hole. */
  hcp: number[];
  yards: number[] | null;
  /** OpenGolfAPI course id, or null when the host typed the scorecard. */
  sourceId: string | null;
};

/** A golfer's card. strokes[i] is hole i+1; 0 means not played yet. */
export type Card = { uid: string; index: number | null; strokes: number[] };

/** The card with one slot per hole of this course: it may have been saved before the host changed the course. */
export const fitCard = (card: Card, c: Course): Card => ({ ...card, strokes: c.par.map((_, i) => card.strokes[i] ?? 0) });

export type Group = { id: string; name: string; teeTime: string; uids: string[]; scorerUid: string };

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Strokes a golfer receives for the round (World Handicap System), or 0 without handicaps. */
export function courseHandicap(index: number | null, c: Course) {
  if (index == null) return 0;
  const i = c.par.length === 9 ? index / 2 : index;
  if (c.slope == null || c.rating == null) return Math.round(i);
  return Math.round((i * c.slope) / 113 + (c.rating - sum(c.par)));
}

/** Strokes received on one hole: spread across the hardest holes first. Plus handicaps give strokes back on the easiest. */
export function strokesOn(hole: number, ch: number, c: Course) {
  const n = c.par.length;
  const si = c.hcp[hole] ?? hole + 1;
  if (ch >= 0) return Math.floor(ch / n) + (ch % n >= si ? 1 : 0);
  const give = -ch;
  return -(Math.floor(give / n) + (give % n >= n + 1 - si ? 1 : 0)) || 0;
}

export type Line = {
  uid: string;
  /** Holes played. */
  thru: number;
  gross: number;
  grossToPar: number;
  net: number;
  netToPar: number;
  points: number;
  ch: number;
};

/** One golfer's (or team's) totals over the holes played. `ch` overrides the course handicap. */
export function cardLine(card: Card, c: Course, handicaps: boolean, chOverride?: number): Line {
  const ch = !handicaps ? 0 : chOverride ?? courseHandicap(card.index, c);
  let thru = 0, gross = 0, par = 0, rec = 0, points = 0;
  c.par.forEach((p, i) => {
    const s = card.strokes[i] ?? 0;
    if (!s) return;
    const r = strokesOn(i, ch, c);
    thru++;
    gross += s;
    par += p;
    rec += r;
    points += Math.max(0, 2 + p - (s - r));
  });
  return { uid: card.uid, thru, gross, grossToPar: gross - par, net: gross - rec, netToPar: gross - rec - par, points, ch };
}

/** Places, best first: ties share a place ("T3"), those not started come last with "—". */
export function rank<T>(rows: T[], key: (r: T) => number, thru: (r: T) => number): (T & { pos: string })[] {
  const started = rows.filter((r) => thru(r) > 0).sort((a, b) => key(a) - key(b) || thru(b) - thru(a));
  return [
    ...started.map((r) => {
      const first = started.findIndex((x) => key(x) === key(r));
      const tied = started.filter((x) => key(x) === key(r)).length > 1;
      return { ...r, pos: (tied ? 'T' : '') + (first + 1) };
    }),
    ...rows.filter((r) => thru(r) === 0).map((r) => ({ ...r, pos: '—' })),
  ];
}

export type Ranked = Line & { pos: string };

/** Leaderboard for stroke play or Stableford. */
export function leaderboard(format: Format, cards: Card[], c: Course, handicaps: boolean): Ranked[] {
  const key = (l: Line) => (format === 'stableford' ? -l.points : handicaps ? l.netToPar : l.grossToPar);
  return rank(cards.map((card) => cardLine(card, c, handicaps)), key, (l) => l.thru);
}

/** One ball in a match or team: its strokes and the handicap strokes it plays off. */
export type Ball = { strokes: number[]; ch: number };

/** A side's score on hole i: the sum of its best `count` net balls, or null until every ball has a score. */
export function sideHole(balls: Ball[], i: number, c: Course, count = 1) {
  if (!balls.length || balls.some((b) => !b.strokes[i])) return null;
  const nets = balls.map((b) => b.strokes[i] - strokesOn(i, b.ch, c)).sort((x, y) => x - y);
  return nets.slice(0, Math.min(count, nets.length)).reduce((t, x) => t + x, 0);
}

export type MatchState = { /** Holes ahead for side a (negative: b leads). */ up: number; thru: number; done: boolean; label: string };

/** Match play between two sides, off the lowest handicap: everyone else gets the difference on
 *  the hardest holes. A hole counts once every ball has a score; the lower side score wins it. */
export function playMatch(a: Ball[], b: Ball[], c: Course, count = 1): MatchState {
  const n = c.par.length;
  const low = Math.min(...[...a, ...b].map((x) => x.ch));
  const off = (side: Ball[]) => side.map((x) => ({ ...x, ch: x.ch - low }));
  const [sa, sb] = [off(a), off(b)];
  let up = 0, thru = 0, closed = '';
  for (let i = 0; i < n && !closed; i++) {
    const na = sideHole(sa, i, c, count), nb = sideHole(sb, i, c, count);
    if (na == null || nb == null) continue;
    thru++;
    up += na < nb ? 1 : na > nb ? -1 : 0;
    const left = n - thru;
    if (Math.abs(up) > left) closed = left ? Math.abs(up) + '&' + left : Math.abs(up) + ' UP';
  }
  const done = !!closed || thru === n;
  const label = closed || (up === 0 ? (done ? 'Halved' : 'All square') : Math.abs(up) + ' UP') + (done || closed ? '' : thru ? ' thru ' + thru : '');
  return { up, thru, done, label: thru ? label : 'Not started' };
}

export type Match = MatchState & { a: string; b: string };

/** Head-to-head matches: each group's golfers in pairs (1 v 2, 3 v 4), full handicaps. */
export function matches(groups: Group[], cards: Record<string, Card>, c: Course, handicaps: boolean): Match[] {
  const ball = (u: string): Ball => ({ strokes: cards[u]?.strokes ?? [], ch: handicaps ? courseHandicap(cards[u]?.index ?? null, c) : 0 });
  return groups.flatMap((g) => {
    const out: Match[] = [];
    for (let k = 0; k + 1 < g.uids.length; k += 2) out.push({ a: g.uids[k], b: g.uids[k + 1], ...playMatch([ball(g.uids[k])], [ball(g.uids[k + 1])], c) });
    return out;
  });
}

/** -3 / E / +2 */
export const toPar = (n: number) => (n === 0 ? 'E' : n > 0 ? '+' + n : String(n));
