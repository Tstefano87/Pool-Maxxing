// The legacy scoring engine (legacy/index.html: gpd, cutSubs, playerScore, teamToParTotal,
// teamActualStrokes, _teamCountedSet, computeBonusForTeam, rankedTeams, …) ported as
// methods on an immutable snapshot of the pool state. Logic is kept line-for-line so
// standings match the legacy app exactly.

import type { Live, PoolState } from './types';
import {
  BUILTIN_ALIASES,
  SORT_LAST,
  espnNum,
  fmtScore,
  isIsoDate,
  isPlayerWD,
  money,
  normName,
  posRank,
  roundsToPar,
  sStr,
} from './format';

export type PlayerScore = {
  total: number | null;
  earn: number;
  cut: boolean;
  notStarted?: boolean;
  r1?: number | null;
  r2?: number | null;
  r3?: number | null;
  r4?: number | null;
};
export type CutSubs = { r1: number | null; r2: number | null; r3: number | null; r4: number | null };
export type BonusAward = { type: 'strokes' | 'pct'; val: number; reason: string };
export type RankedTeam = { name: string; val: number | null; hasPicks: boolean };

/** Points for 1st … 30th. A pool can replace it with scoring.pointsTable. */
export const DEFAULT_POINTS = [
  100, 75, 60, 50, 45, 40, 36, 32, 29, 26, 24, 22, 20, 18, 16,
  15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1,
];

/** PGA Tour standard payout, percent of purse for 1st … 65th (golfnewsnet, Jan 2026). */
export const PGA_PAYOUT_PCT = [
  18, 10.9, 6.9, 4.9, 4.1, 3.625, 3.375, 3.125, 2.925, 2.725,
  2.525, 2.325, 2.125, 1.925, 1.825, 1.725, 1.625, 1.525, 1.425, 1.325,
  1.225, 1.125, 1.045, 0.965, 0.885, 0.805, 0.775, 0.745, 0.715, 0.685,
  0.655, 0.625, 0.595, 0.57, 0.545, 0.52, 0.495, 0.475, 0.455, 0.435,
  0.415, 0.395, 0.375, 0.355, 0.335, 0.315, 0.295, 0.279, 0.265, 0.257,
  0.251, 0.245, 0.241, 0.237, 0.235, 0.233, 0.231, 0.229, 0.227, 0.225,
  0.223, 0.221, 0.219, 0.217, 0.215,
];

/** Tied golfers (or teams) split the places they cover, PGA Tour style:
 *  3 players tied for 3rd each get (table[3rd] + table[4th] + table[5th]) / 3. */
export function splitPlaces(table: number[], place: number, tied: number): number {
  let sum = 0;
  for (let i = 0; i < tied; i++) sum += table[place - 1 + i] ?? 0;
  return sum / tied;
}

const EMPTY_LIVE: Live = {
  pos: '?', score: '--', today: '--', thru: '--',
  r1: null, r2: null, r3: null, r4: null, total: 999, cut: false, earn: 0,
};

export class Pool {
  readonly S: PoolState;
  private lsIdx: Record<string, string> | null = null;
  private ttIdx: Record<string, string> | null = null;
  private scoreCache = new Map<string, PlayerScore>();
  private _started: boolean | null = null;
  private _cutSubs: CutSubs | null = null;
  private _bonusGroups: Record<number, string[]> | null = null;

  constructor(S: PoolState) {
    this.S = S;
  }

  get par() {
    return parseInt(this.S.tournInfo?.par ?? '') || 72;
  }

  resolveAlias(n: string) {
    const norm = normName(n);
    return this.S.playerAliases?.[norm] || BUILTIN_ALIASES[norm] || n;
  }

  /** Has any golfer in liveScores recorded a round or a hole? */
  tournamentStarted(): boolean {
    if (this._started !== null) return this._started;
    this._started = false;
    for (const p of Object.values(this.S.liveScores || {})) {
      if (!p) continue;
      if ((p.r1 ?? 0) > 0 || (p.r2 ?? 0) > 0 || (p.r3 ?? 0) > 0 || (p.r4 ?? 0) > 0) return (this._started = true);
      if (p.total != null && p.total > 0 && p.total < 900) return (this._started = true);
      const thru = String(p.thru || '');
      if (!isIsoDate(thru) && (thru === 'F' || (thru !== '' && thru !== '--' && !isNaN(parseInt(thru)))))
        return (this._started = true);
    }
    return this._started;
  }

  /** Live score record for a golfer, with accent/alias-insensitive lookup. */
  gpd(name: string): Live {
    const ls = this.S.liveScores || {};
    if (ls[name]) return ls[name];
    if (!this.lsIdx) {
      this.lsIdx = {};
      for (const n of Object.keys(ls)) this.lsIdx[normName(n)] = n;
    }
    const lk = this.lsIdx[normName(name)] || this.lsIdx[normName(this.resolveAlias(name))];
    if (lk && ls[lk]) return ls[lk];
    return EMPTY_LIVE;
  }

  /** Tee time for a golfer (teeTimes keys are accent-stripped ESPN names). */
  teeTime(name: string): string | null {
    const tts = this.S.teeTimes || {};
    if (tts[name] != null) return tts[name];
    if (!this.ttIdx) {
      this.ttIdx = {};
      for (const n of Object.keys(tts)) this.ttIdx[normName(n)] = n;
    }
    const lk = this.ttIdx[normName(name)] || this.ttIdx[normName(this.resolveAlias(name))];
    return lk != null ? tts[lk] : null;
  }

  oddsFor(name: string) {
    if (this.S.showOdds === false) return '';
    const p = this.S.playerOdds?.[name];
    if (!p) return '';
    if (p.odds) return String(p.odds);
    if (p.rank) return '#' + p.rank;
    return '';
  }

  playerWcCats(name: string) {
    return (this.S.wcCategories || [])
      .map((c, i) => (c.enabled !== false && (c.players || []).includes(name) ? i : -1))
      .filter((i) => i >= 0);
  }

  teamAllPicks(team: string): string[] {
    const t = this.S.teams[team];
    if (!t) return [];
    return [...(t.picks || []), ...Object.values(t.wc || {}).flat()];
  }

  wcPicks(team: string): string[] {
    return Object.values(this.S.teams[team]?.wc || {}).flat();
  }

  /** golfer → teams that picked them */
  pickerMap(): Record<string, string[]> {
    const m: Record<string, string[]> = {};
    for (const t of Object.keys(this.S.teams)) for (const p of this.teamAllPicks(t)) (m[p] ||= []).push(t);
    return m;
  }

  /** Substitute round scores for missed-cut / WD golfers (field's worst score per round). */
  cutSubs(): CutSubs {
    if (this._cutSubs) return this._cutSubs;
    const S = this.S;
    const ls = Object.values(S.liveScores || {});
    if (!ls.length) return (this._cutSubs = { r1: null, r2: null, r3: null, r4: null });
    const minC = this.par - 14;
    const nc = ls.filter((p) => !isPlayerWD(p));
    const actv = nc.filter((p) => !p.cut);
    const anyF = ls.some((p) => (p.thru === 'F' || p.thru === '18') && !p.wd && !p.betweenRounds);
    const pick = (arr: Live[], k: 'r1' | 'r2' | 'r3' | 'r4') =>
      arr.filter((p) => p[k] != null && (p[k] as number) >= minC).map((p) => p[k] as number);
    const r1s = pick(nc, 'r1');
    const r2s = pick(nc, 'r2');
    const r3s = anyF ? pick(actv, 'r3') : [];
    const r4s = anyF ? pick(actv, 'r4') : [];
    return (this._cutSubs = {
      r1: r1s.length ? Math.max(...r1s) : null,
      r2: r2s.length ? Math.max(...r2s) : null,
      r3: S.cutSubR3 != null ? S.cutSubR3 : r3s.length ? Math.max(...r3s) : null,
      r4: S.cutSubR4 != null ? S.cutSubR4 : r4s.length ? Math.max(...r4s) : null,
    });
  }

  /** A golfer's to-par score (with cut/WD substitutions). */
  playerScore(name: string): PlayerScore {
    const cached = this.scoreCache.get(name);
    if (cached) return cached;
    const r = this.computePlayerScore(name);
    this.scoreCache.set(name, r);
    return r;
  }

  private computePlayerScore(name: string): PlayerScore {
    const S = this.S;
    if (!this.tournamentStarted() && !S.liveScores?.[name]) {
      return { total: null, earn: 0, cut: false, r1: null, r2: null, r3: null, r4: null };
    }
    const p = this.gpd(name);
    const par = this.par;
    const wd = isPlayerWD(p);
    if (p.cut || wd) {
      if (S.scoring.cutPenalty === false)
        return { total: SORT_LAST, earn: 0, cut: true, r1: p.r1, r2: p.r2, r3: null, r4: null };
      const s = this.cutSubs();
      const minC = par - 14;
      const todayN = wd ? espnNum(sStr(p.today)) : null;
      const wdRoundIdx = wd
        ? p.r1 == null || p.r1 < minC ? 0 : p.r2 == null || p.r2 < minC ? 1 : p.r3 == null || p.r3 < minC ? 2 : 3
        : -1;
      const rF = (pR: number | null | undefined, sR: number | null, rIdx: number) => {
        if (pR != null && pR >= minC) return pR;
        if (rIdx === wdRoundIdx && todayN != null) {
          const partial = par + todayN;
          return sR != null ? Math.max(sR, partial) : partial;
        }
        return sR;
      };
      const r1 = rF(p.r1, s.r1, 0), r2 = rF(p.r2, s.r2, 1), r3 = rF(p.r3, s.r3, 2), r4 = rF(p.r4, s.r4, 3);
      const total = [r1, r2, r3, r4].reduce<number>((sum, r) => (r != null ? sum + (r - par) : sum), 0);
      return { total, earn: 0, cut: true, r1, r2, r3, r4 };
    }
    const thruStr = String(p.thru ?? '');
    const notStarted = !p.thru || thruStr === '--' || isIsoDate(thruStr);
    if (notStarted) {
      const prior = roundsToPar([p.r1, p.r2, p.r3, p.r4], null, par);
      return { total: prior ?? SORT_LAST, notStarted: true, earn: p.earn || 0, cut: false, r1: p.r1, r2: p.r2, r3: p.r3, r4: p.r4 };
    }
    const thruNum = parseInt(thruStr);
    const inProgress = !isNaN(thruNum) && thruNum > 0 && thruNum <= 18;
    const todayNum = espnNum(sStr(p.today));
    const rArr = [p.r1, p.r2, p.r3, p.r4];
    const lastActive = inProgress ? rArr.reduce<number>((last, r, i) => (r != null && r > 0 ? i : last), -1) : -1;
    const completed = rArr.map((r, i) => (i === lastActive ? null : r));
    const fromRounds = roundsToPar(completed, inProgress ? todayNum : null, par);
    const toPar = fromRounds ?? (inProgress && todayNum != null ? todayNum : espnNum(sStr(p.score))) ?? 0;
    return { total: toPar, notStarted: false, earn: p.earn || 0, cut: false, r1: p.r1, r2: p.r2, r3: p.r3, r4: p.r4 };
  }

  /** Sort key: counted golfers first by score, cut golfers last. */
  pSortKey(p: string) {
    const ps = this.playerScore(p);
    if (ps.cut) return (ps.total ?? 0) + SORT_LAST * 2;
    return ps.total ?? SORT_LAST;
  }

  /** Number of wildcard picks that must count toward the team total. */
  wcForcedCount(team: string) {
    if (this.S.scoring.wcForceCount === false) return 0;
    const required = (this.S.wcCategories || [])
      .filter((c) => c.enabled !== false)
      .reduce((s, c) => s + (c.slots || 1), 0);
    return Math.min(required, this.wcPicks(team).length);
  }

  /** Apply the "best N count" rule (with forced wildcard slots) to a per-golfer scorer. */
  private countedScores(team: string, scoreOf: (p: string) => number): number[] {
    const all = this.teamAllPicks(team);
    const sc = this.S.scoring.scoresCount;
    if (sc === 'all') return all.map(scoreOf);
    const n = parseInt(String(sc));
    const forced = this.wcForcedCount(team);
    if (forced > 0) {
      const wcScored = this.wcPicks(team).map((p) => ({ p, s: scoreOf(p) })).sort((a, b) => a.s - b.s);
      const forcedSet = new Set(wcScored.slice(0, forced).map((x) => x.p));
      const rest = all
        .filter((p) => !forcedSet.has(p))
        .map(scoreOf)
        .sort((a, b) => a - b)
        .slice(0, Math.max(0, n - forced));
      return [...wcScored.slice(0, forced).map((x) => x.s), ...rest];
    }
    return all.map(scoreOf).sort((a, b) => a - b).slice(0, n);
  }

  /** Golfers whose scores count toward the team total. */
  countedSet(team: string): Set<string> {
    const all = this.teamAllPicks(team);
    const sc = this.S.scoring.scoresCount;
    if (sc === 'all') return new Set(all);
    const n = parseInt(String(sc));
    const forced = this.wcForcedCount(team);
    const key = (p: string) => (this.higherIsBetter() ? -this.golferValue(p) : this.pSortKey(p));
    const byKey = (arr: string[]) => arr.map((p) => ({ p, t: key(p) })).sort((a, b) => a.t - b.t);
    if (forced > 0) {
      const forcedSet = new Set(byKey(this.wcPicks(team)).slice(0, forced).map((x) => x.p));
      const rest = byKey(all.filter((p) => !forcedSet.has(p))).slice(0, Math.max(0, n - forced));
      return new Set([...forcedSet, ...rest.map((x) => x.p)]);
    }
    return new Set(byKey(all).slice(0, n).map((x) => x.p));
  }

  /** Top-3 golfers (ties shared) for 1st/2nd/3rd place bonuses. */
  bonusGroups(): Record<number, string[]> {
    if (this._bonusGroups) return this._bonusGroups;
    const g: Record<number, string[]> = {};
    const scored = Object.keys(this.S.liveScores || {})
      .filter((n) => !this.gpd(n).cut)
      .map((n) => ({ n, s: this.playerScore(n).total ?? SORT_LAST }))
      .sort((a, b) => a.s - b.s);
    let pos = 1;
    scored.forEach((x, i) => {
      if (i > 0 && x.s !== scored[i - 1].s) pos = i + 1;
      if (pos <= 3 && x.s < SORT_LAST) (g[pos] ||= []).push(x.n);
    });
    return (this._bonusGroups = g);
  }

  bonusesFor(team: string): BonusAward[] {
    const mine = new Set(this.teamAllPicks(team));
    const out: BonusAward[] = [];
    const g = this.bonusGroups();
    const vals = Object.values(this.S.liveScores || {}).filter((p) => !p.cut && p.thru && p.thru !== '--');
    const done = vals.length > 0 && vals.every((p) => p.thru === 'F' && !p.betweenRounds) && vals.some((p) => (p.r4 ?? 0) > 0);
    for (const place of [1, 2, 3]) {
      const b = this.S.bonuses?.[place];
      if (!b || b.type === 'none') continue;
      const suffix = place === 1 ? '1st' : place === 2 ? '2nd' : '3rd';
      for (const n of g[place] || [])
        if (mine.has(n)) out.push({ type: b.type, val: b.val, reason: n + (done ? ' finished ' : ' currently ') + suffix });
    }
    return out;
  }

  hasBonus() {
    return Object.values(this.S.bonuses || {}).some((b) => b && b.type && b.type !== 'none' && b.val > 0);
  }

  isEarnings() {
    return this.S.scoring.mode === 'earnings';
  }

  /** Team to-par total after best-N, forced wildcards and bonuses. null = not started. */
  teamToPar(team: string): number | null {
    const all = this.teamAllPicks(team);
    if (all.map((n) => this.playerScore(n).total).some((s) => s === null)) return null;
    const scores = this.countedScores(team, (p) => this.playerScore(p).total ?? SORT_LAST).filter((s) => s < SORT_LAST);
    if (!scores.length) return null;
    let sum = scores.reduce((a, b) => a + b, 0);
    for (const b of this.bonusesFor(team)) {
      if (b.type === 'strokes') sum -= b.val;
      else if (b.type === 'pct') sum = Math.round(sum - Math.abs(sum) * (b.val / 100));
    }
    return sum;
  }

  teamEarnings(team: string) {
    return this.teamAllPicks(team).reduce((a, n) => a + this.playerScore(n).earn, 0);
  }

  /** Sum of actual strokes played by counted golfers. */
  teamStrokes(team: string): number | null {
    const sub = this.cutSubs();
    const minC = this.par - 14;
    const scoreOf = (n: string): number | null => {
      const p = this.gpd(n);
      if (p.cut || isPlayerWD(p)) {
        const f = (r: number | null | undefined, s: number | null) => (r != null && r >= minC ? r : s || 0);
        return f(p.r1, sub.r1) + f(p.r2, sub.r2) + f(p.r3, sub.r3) + f(p.r4, sub.r4);
      }
      const rs = [p.r1, p.r2, p.r3, p.r4].filter((r): r is number => r != null && r > 0);
      return rs.length ? rs.reduce((a, b) => a + b, 0) : null;
    };
    const all = this.teamAllPicks(team);
    if (all.map(scoreOf).every((s) => s === null)) return null;
    const valid = this.countedScores(team, (p) => scoreOf(p) ?? SORT_LAST).filter((s) => s < SORT_LAST);
    return valid.length ? valid.reduce((a, b) => a + b, 0) : null;
  }

  /** Pool leaderboard: every in-draft user, sorted by score (or earnings). */
  rankedTeams(): RankedTeam[] {
    const S = this.S;
    const draftComplete = S.draftLocked || (S.draftStarted && Object.keys(S.draftPicks || {}).length > 0);
    const rows = Object.keys(S.users || {})
      .filter((u) => S.users[u] && S.users[u].inDraft !== false)
      .map((name) => ({
        name,
        hasPicks: draftComplete && this.teamAllPicks(name).length > 0,
        val: this.teamValue(name),
      }));
    return rows.sort((a, b) => {
      if (a.hasPicks && !b.hasPicks) return -1;
      if (!a.hasPicks && b.hasPicks) return 1;
      if (!a.hasPicks && !b.hasPicks) return a.name.localeCompare(b.name);
      if (this.higherIsBetter()) return (b.val ?? 0) - (a.val ?? 0) || this.tiebreak(a.name, b.name);
      if (a.val === null && b.val === null) return a.name.localeCompare(b.name);
      if (a.val === null) return 1;
      if (b.val === null) return -1;
      return a.val - b.val || this.tiebreak(a.name, b.name);
    });
  }

  // ── Scoring modes ──────────────────────────────────────────────────────────

  higherIsBetter() {
    const m = this.S.scoring.mode;
    return m === 'earnings' || m === 'points' || m === 'projected';
  }

  /** One golfer's value in the current mode (counted golfers and the playoff use it). */
  golferValue(p: string): number {
    switch (this.S.scoring.mode) {
      case 'points': return this.playerPoints(p);
      case 'projected': return this.playerProjectedEarn(p);
      case 'earnings': return this.playerScore(p).earn;
      default: return this.playerScore(p).total ?? SORT_LAST;
    }
  }

  /** The team total shown in Standings for the current mode. */
  teamValue(team: string): number | null {
    switch (this.S.scoring.mode) {
      case 'earnings': return this.teamEarnings(team);
      case 'points': return this.teamPoints(team);
      case 'projected': return this.teamProjectedEarn(team);
      case 'dailyBest': return this.teamDailyBest(team);
      default: return this.teamToPar(team);
    }
  }

  /** $1,250,000 · 130 pts · -8 */
  fmtValue(v: number | null): string {
    if (v === null) return '--';
    switch (this.S.scoring.mode) {
      case 'earnings':
      case 'projected': return money(Math.round(v));
      case 'points': return Math.round(v * 10) / 10 + ' pts';
      default: return fmtScore(v);
    }
  }

  modeLabel(): string {
    return {
      stroke: 'Stroke Play', earnings: 'Earnings', projected: 'Projected Earnings',
      points: 'Placement Points', dailyBest: 'Daily Best Ball',
    }[this.S.scoring.mode] ?? 'Stroke Play';
  }

  private _posCounts: Record<string, number> | null = null;

  /** How many golfers share each position string ('T3' → 4). Cut/WD golfers are left out. */
  private posCounts(): Record<string, number> {
    if (this._posCounts) return this._posCounts;
    const c: Record<string, number> = {};
    for (const p of Object.values(this.S.liveScores || {})) {
      if (!p || p.cut || isPlayerWD(p) || posRank(p.pos) >= SORT_LAST) continue;
      c[String(p.pos)] = (c[String(p.pos)] || 0) + 1;
    }
    return (this._posCounts = c);
  }

  /** A golfer's current place and how many share it; null if cut, WD or not started. */
  private placeOf(name: string): { place: number; tied: number } | null {
    const p = this.gpd(name);
    if (p.cut || isPlayerWD(p)) return null;
    const place = posRank(p.pos);
    if (place >= SORT_LAST) return null;
    return { place, tied: this.posCounts()[String(p.pos)] || 1 };
  }

  /** True once ESPN has marked anyone as missing the cut. */
  cutMade(): boolean {
    return Object.values(this.S.liveScores || {}).some((p) => p?.cut);
  }

  // Format 1: finish-position points. Ties split the places they cover; cut/WD = 0.
  playerPoints(name: string): number {
    const at = this.placeOf(name);
    if (!at) return 0;
    const sc = this.S.scoring;
    const table = sc.pointsTable?.length ? sc.pointsTable : DEFAULT_POINTS;
    return splitPlaces(table, at.place, at.tied) + (this.cutMade() ? sc.madeCutPoints ?? 0 : 0);
  }

  /** Best N (with forced wildcards) of a higher-is-better value, reusing countedScores. */
  private bestNHigh(team: string, valueOf: (p: string) => number): number {
    return -this.countedScores(team, (p) => -valueOf(p)).reduce((a, b) => a + b, 0) || 0;
  }

  teamPoints(team: string) {
    return this.bestNHigh(team, (p) => this.playerPoints(p));
  }

  // Format 2: live projected earnings. Official earnings once ESPN posts them,
  // otherwise the payout for the golfer's current place (ties split) times the purse.
  playerProjectedEarn(name: string): number {
    const p = this.gpd(name);
    if (p.earn) return p.earn;
    const at = this.placeOf(name);
    const purse = this.S.scoring.purse ?? 0;
    if (!at || !purse) return 0;
    return Math.round((splitPlaces(PGA_PAYOUT_PCT, at.place, at.tied) / 100) * purse);
  }

  teamProjectedEarn(team: string) {
    return this.bestNHigh(team, (p) => this.playerProjectedEarn(p));
  }

  // Format 3: daily best ball. Each round counts the team's best `dailyCount` scores.

  /** Index (0–3) of the round a golfer is playing right now, or -1. */
  private liveRoundIdx(p: Live): number {
    const thru = parseInt(String(p.thru ?? ''));
    if (isNaN(thru) || thru <= 0 || thru > 18) return -1;
    return [p.r1, p.r2, p.r3, p.r4].reduce<number>((last, r, i) => (r != null && r > 0 ? i : last), -1);
  }

  /** A golfer's to-par for round k (0–3). The round in progress uses ESPN's "today";
   *  cut/WD rounds use the cut-penalty substitutes that playerScore already applies. */
  roundToPar(name: string, k: number): number | null {
    const ps = this.playerScore(name);
    if (!ps.cut) {
      const p = this.gpd(name);
      if (this.liveRoundIdx(p) === k) return espnNum(sStr(p.today));
    }
    const r = [ps.r1, ps.r2, ps.r3, ps.r4][k];
    return r != null && r >= this.par - 14 ? r - this.par : null;
  }

  /** Has every golfer still in the field finished round k? */
  private roundComplete(k: number): boolean {
    const key = (['r1', 'r2', 'r3', 'r4'] as const)[k];
    const active = Object.values(this.S.liveScores || {}).filter((p) => p && !p.cut && !isPlayerWD(p));
    return active.length > 0 && active.every((p) => (p[key] ?? 0) >= this.par - 14 && this.liveRoundIdx(p) !== k);
  }

  /** Team to-par for each round: the best `dailyCount` golfer scores that day.
   *  A short-handed team in a finished round is filled with the field's worst round. */
  teamDailyRounds(team: string): (number | null)[] {
    const n = this.S.scoring.dailyCount ?? 4;
    const picks = this.teamAllPicks(team);
    const subs = this.cutSubs();
    return [0, 1, 2, 3].map((k) => {
      const s = picks
        .map((p) => this.roundToPar(p, k))
        .filter((x): x is number => x != null)
        .sort((a, b) => a - b)
        .slice(0, n);
      const worst = [subs.r1, subs.r2, subs.r3, subs.r4][k];
      if (s.length < n && worst != null && this.roundComplete(k))
        while (s.length < n) s.push(worst - this.par);
      return s.length ? s.reduce((a, b) => a + b, 0) : null;
    });
  }

  teamDailyBest(team: string): number | null {
    const rounds = this.teamDailyRounds(team).filter((x): x is number => x != null);
    return rounds.length ? rounds.reduce((a, b) => a + b, 0) : null;
  }

  // ── Tie-breakers ───────────────────────────────────────────────────────────

  /** The leader's (eventually the winner's) score to par. */
  winningScore(): number | null {
    const s = Object.keys(this.S.liveScores || {})
      .filter((n) => !this.gpd(n).cut && !isPlayerWD(this.gpd(n)))
      .map((n) => this.playerScore(n).total ?? SORT_LAST)
      .filter((t) => t < SORT_LAST);
    return s.length ? Math.min(...s) : null;
  }

  /** < 0 when team a wins the tie, > 0 when b does, 0 when still tied. */
  tiebreak(a: string, b: string): number {
    for (const tb of this.S.scoring.tiebreakers ?? []) {
      if (tb === 'guess') {
        const win = this.winningScore();
        if (win == null) continue;
        const off = (u: string) => {
          const g = this.S.users[u]?.tbGuess;
          return g == null ? SORT_LAST : Math.abs(g - win);
        };
        if (off(a) !== off(b)) return off(a) - off(b);
      } else if (tb === 'playoff') {
        const hi = this.higherIsBetter();
        const vec = (t: string) => this.teamAllPicks(t).map((p) => this.golferValue(p)).sort((x, y) => (hi ? y - x : x - y));
        const va = vec(a), vb = vec(b);
        const miss = hi ? -Infinity : SORT_LAST;
        for (let i = 0; i < Math.max(va.length, vb.length); i++) {
          const x = va[i] ?? miss, y = vb[i] ?? miss;
          if (x !== y) return hi ? y - x : x - y;
        }
      }
    }
    return 0;
  }

  /** Place labels and payouts with ties: tied teams show "T2" and split the
   *  money for the places they cover, (2nd + 3rd) / 2. */
  placings(rows: RankedTeam[]): { label: string; payout: number }[] {
    const pay = [this.S.payouts.p1 ?? 0, this.S.payouts.p2 ?? 0, this.S.payouts.p3 ?? 0];
    const out: { label: string; payout: number }[] = [];
    for (let i = 0; i < rows.length; ) {
      let j = i + 1;
      while (
        j < rows.length && rows[j].hasPicks && rows[j].val !== null &&
        rows[j].val === rows[i].val && this.tiebreak(rows[i].name, rows[j].name) === 0
      ) j++;
      const n = j - i;
      const share = Math.round(splitPlaces(pay, i + 1, n) * 100) / 100;
      for (let k = i; k < j; k++) out.push({ label: (n > 1 ? 'T' : '') + (i + 1), payout: share });
      i = j;
    }
    return out;
  }

  /** Team that holds both the 1st and 2nd (exacta) or 1st–3rd (trifecta) golfers. */
  exactaTrifecta() {
    const r = { exactaTeam: null as string | null, exactaPlayers: [] as string[], trifectaTeam: null as string | null, trifectaPlayers: [] as string[] };
    if (!this.tournamentStarted()) return r;
    const seen: Record<string, boolean> = {};
    const sorted = [...(this.S.draftablePlayers || []), ...Object.keys(this.S.liveScores || {})]
      .filter((n) => {
        const nn = normName(n), na = normName(this.resolveAlias(n));
        if (seen[nn] || (na !== nn && seen[na])) return false;
        seen[nn] = true;
        if (na !== nn) seen[na] = true;
        return true;
      })
      .map((n) => ({ name: n, ...this.gpd(n) }))
      .filter((p) => p.pos !== undefined && !p.cut)
      .sort((a, b) => posRank(a.pos) - posRank(b.pos));
    const p1 = sorted.find((p) => p.pos === '1'), p2 = sorted.find((p) => p.pos === '2'), p3 = sorted.find((p) => p.pos === '3');
    if (!p1 || !p2) return r;
    const ptl = this.pickerMap();
    const t1 = ptl[p1.name] || [], t2 = ptl[p2.name] || [];
    const et = t1.find((t) => t2.includes(t));
    if (!et) return r;
    r.exactaTeam = et;
    r.exactaPlayers = [p1.name, p2.name];
    if (p3 && (ptl[p3.name] || []).includes(et)) {
      r.trifectaTeam = et;
      r.trifectaPlayers = [p1.name, p2.name, p3.name];
    }
    return r;
  }
}

export function fmtBonus(b: BonusAward[]) {
  if (!b.length) return '—';
  const s = b.filter((x) => x.type === 'strokes').reduce((a, x) => a + x.val, 0);
  const p = b.filter((x) => x.type === 'pct').reduce((a, x) => a + x.val, 0);
  return [s ? `-${s} str` : '', p ? `-${p}%` : ''].filter(Boolean).join(' ') || '—';
}
