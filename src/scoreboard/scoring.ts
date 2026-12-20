// Scoring for a tournament: course handicaps, stroke play (gross and net), Stableford and
// match play. Pure functions; the pages and tests share them.

export type Format = 'stroke' | 'stableford' | 'match';

export const FORMATS: Record<Format, { label: string; how: string }> = {
  stroke: { label: 'Stroke play', how: 'Fewest strokes wins. With handicaps on, the leaderboard ranks by net score.' },
  stableford: { label: 'Stableford', how: 'Points per hole against par: 1 for bogey, 2 for par, 3 for birdie and so on. Most points wins.' },
  match: { label: 'Match play', how: 'Golfers play head to head within their group, hole by hole. Groups of 2 or 4 make 1 or 2 matches.' },
};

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

/** One golfer's totals over the holes they've played. */
export function cardLine(card: Card, c: Course, handicaps: boolean): Line {
  const ch = handicaps ? courseHandicap(card.index, c) : 0;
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

export type Ranked = Line & { pos: string };

/** Leaderboard for stroke play or Stableford: best first, ties share a place ("T3"), not started last. */
export function leaderboard(format: Format, cards: Card[], c: Course, handicaps: boolean): Ranked[] {
  const key = (l: Line) => (format === 'stableford' ? -l.points : handicaps ? l.netToPar : l.grossToPar);
  const lines = cards.map((card) => cardLine(card, c, handicaps));
  const started = lines.filter((l) => l.thru > 0).sort((a, b) => key(a) - key(b) || b.thru - a.thru);
  const out: Ranked[] = started.map((l) => {
    const first = started.findIndex((x) => key(x) === key(l));
    const tied = started.filter((x) => key(x) === key(l)).length > 1;
    return { ...l, pos: (tied ? 'T' : '') + (first + 1) };
  });
  return [...out, ...lines.filter((l) => l.thru === 0).map((l) => ({ ...l, pos: '—' }))];
}

export type Match = { a: string; b: string; /** Holes ahead for a (negative: b leads). */ up: number; thru: number; done: boolean; label: string };

/** Head-to-head matches: each group's golfers in pairs (1 v 2, 3 v 4). The higher handicap
 *  gets the difference in strokes on the hardest holes. A hole counts once both have a score. */
export function matches(groups: Group[], cards: Record<string, Card>, c: Course, handicaps: boolean): Match[] {
  const n = c.par.length;
  const out: Match[] = [];
  for (const g of groups) {
    for (let k = 0; k + 1 < g.uids.length; k += 2) {
      const [a, b] = [g.uids[k], g.uids[k + 1]];
      const ca = cards[a], cb = cards[b];
      const cha = handicaps && ca ? courseHandicap(ca.index, c) : 0;
      const chb = handicaps && cb ? courseHandicap(cb.index, c) : 0;
      const low = Math.min(cha, chb);
      let up = 0, thru = 0, closed = '';
      for (let i = 0; i < n && !closed; i++) {
        const sa = ca?.strokes[i] ?? 0, sb = cb?.strokes[i] ?? 0;
        if (!sa || !sb) continue;
        thru++;
        const na = sa - strokesOn(i, cha - low, c);
        const nb = sb - strokesOn(i, chb - low, c);
        up += na < nb ? 1 : na > nb ? -1 : 0;
        const left = n - thru;
        if (Math.abs(up) > left) closed = left ? Math.abs(up) + '&' + left : Math.abs(up) + ' UP';
      }
      const done = !!closed || thru === n;
      const label = closed || (up === 0 ? (done ? 'Halved' : 'All square') : Math.abs(up) + ' UP') + (done || closed ? '' : thru ? ' thru ' + thru : '');
      out.push({ a, b, up, thru, done, label: thru ? label : 'Not started' });
    }
  }
  return out;
}

/** -3 / E / +2 */
export const toPar = (n: number) => (n === 0 ? 'E' : n > 0 ? '+' + n : String(n));
