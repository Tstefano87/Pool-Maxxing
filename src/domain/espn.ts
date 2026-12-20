// ESPN's public golf leaderboard (unofficial, no key, allows browser requests), parsed into the
// shape the scoring engine reads. Ported from legacy/index.html's _parseESPN.

import { espnNum, espnStr, fmtScore } from './format';
import type { Live } from './types';

export type PlayerInfo = { headshot?: string; flag?: string; country?: string; amateur?: boolean };
export type Leaderboard = {
  name: string;
  field: string[];
  liveScores: Record<string, Live>;
  teeTimes: Record<string, string>;
  players: Record<string, PlayerInfo>;
  par: string;
  course: string;
};

export const leaderboardUrl = (espnId: string) =>
  'https://site.api.espn.com/apis/site/v2/sports/golf/leaderboard?event=' + encodeURIComponent(espnId);

const stripAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/** Null when ESPN has no event or no golfers yet (the field is usually posted the week before). */
export function parseLeaderboard(data: any): Leaderboard | null {
  const ev = data?.events?.[0];
  const comps: any[] = ev?.competitions?.[0]?.competitors ?? [];
  if (!ev || !comps.length) return null;
  const course = ev.courses?.[0] ?? {};
  const par = Number(course.shotsToPar) || 72;

  const liveScores: Record<string, Live> = {};
  const teeTimes: Record<string, string> = {};
  const players: Record<string, PlayerInfo> = {};
  const field: string[] = [];

  for (const c of [...comps].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))) {
    const name = stripAccents(c.athlete?.displayName || c.athlete?.fullName || '');
    if (!name) continue;
    field.push(name);
    players[name] = {
      headshot: c.athlete?.headshot?.href,
      flag: c.athlete?.flag?.href,
      country: c.athlete?.flag?.alt,
      amateur: !!(c.amateur ?? c.athlete?.amateur),
    };

    const rounds: any[] = c.linescores || [];
    // A round ESPN hasn't played yet comes back as value 0.
    const r = (i: number) => {
      const n = parseInt(rounds[i]?.value ?? rounds[i]?.displayValue);
      return isNaN(n) || n === 0 ? null : n;
    };
    const st = c.status ?? {};
    const pos = espnStr(st.position?.displayName || st.position?.id || '');
    const up = (v: unknown) => espnStr(v).toUpperCase();
    // ESPN marks both cuts and withdrawals STATUS_CUT; the display value tells them apart.
    const wd = [up(st.displayValue), up(st.type?.shortDetail), up(pos)].some((v) => v === 'WD' || v === 'DQ') ||
      up(st.type?.description) === 'WITHDRAWN';
    const cut = !wd && (['CUT', 'MC'].includes(up(pos)) || up(st.displayValue) === 'CUT' ||
      String(st.type?.name || '').toLowerCase().includes('cut'));

    // Before a round ESPN may put the tee time (an ISO string) where holes played go.
    const rawThru = st.thru != null ? espnStr(st.thru) : '';
    const thruIsTime = /^\d{4}-\d{2}-\d{2}T/.test(rawThru);
    const betweenRounds = !wd && rawThru === '0' && r(0) != null;
    const thru = cut ? 'CUT' : wd ? 'WD' : thruIsTime ? '--' : betweenRounds ? 'F'
      : rawThru === '0' ? '--' : rawThru || espnStr(st.displayValue) || '--';
    const tt = st.teeTime || c.teeTime || (thruIsTime ? rawThru : null);
    if (tt) teeTimes[name] = tt;

    // Today: the last round with strokes, shown to par ("-2"); ESPN's own field is often missing.
    let last = -1;
    rounds.forEach((ls, i) => { if (ls && Number(ls.value) > 0) last = i; });
    const today = c.today ?? st.today ?? (last >= 0 ? rounds[last].displayValue : null);

    const toPar = c.statistics?.find((s: any) => s.name === 'scoreToPar');
    const score = toPar?.value ?? espnNum(c.score?.displayValue ?? c.score);
    const strokes = [r(0), r(1), r(2), r(3)].filter((v): v is number => v != null && v >= par - 14);

    liveScores[name] = {
      pos: cut ? '-' : wd ? 'WD' : pos || '?',
      score: fmtScore(score),
      today: today == null ? '' : fmtScore(today),
      thru,
      r1: r(0), r2: r(1), r3: r(2), r4: r(3),
      total: strokes.reduce((a, b) => a + b, 0) || null,
      cut,
      wd,
      betweenRounds,
      earn: Number(c.earnings) || 0,
    };
  }
  return { name: espnStr(ev.name), field, liveScores, teeTimes, players, par: String(par), course: espnStr(course.name) };
}
