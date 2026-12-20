// Finished-pool records (poolHistory/{poolId}) and the stats the History page draws from them.

import { Pool } from './pool';
import { hostedState, type DraftDoc, type EventDoc, type HostedPoolLike } from './hostedState';
import { espnNum, posRank, SORT_LAST } from './format';
import type { Profile } from './profile';
import type { ScoringMode } from './types';

export type RecordPick = { golfer: string; pos: string; toPar: number | null };
export type RecordTeam = {
  uid: string;
  name: string;
  /** 1 = winner; tied teams share a place. */
  place: number;
  val: number | null;
  /** The team total as Standings showed it ("-8", "$1,250,000", "130 pts"). */
  valText: string;
  picks: RecordPick[];
};
export type PoolRecord = {
  poolId: string;
  name: string;
  eventId: string;
  eventName: string;
  eventStart: string;
  hostUid: string;
  memberUids: string[];
  mode: ScoringMode;
  buyIn: number | null;
  /** Best first. */
  teams: RecordTeam[];
};
export type ClosingPool = HostedPoolLike & { id: string; eventId: string; hostUid: string; buyIn: number | null };

/** Final standings of a hosted pool, from its draft and the tournament's final scores. */
export function buildPoolRecord(p: ClosingPool, draft: DraftDoc | null, ev: EventDoc | null, profiles: Profile[] | null): PoolRecord {
  const pool = new Pool(hostedState(p, draft, ev, profiles));
  const S = pool.S;
  const ranked = pool.rankedTeams();
  const teams: RecordTeam[] = [];
  ranked.forEach((t, i) => {
    const prev = teams[i - 1];
    const tied = prev && t.val !== null && prev.val === t.val;
    teams.push({
      uid: S.users[t.name]?.uid ?? '',
      name: t.name,
      place: tied ? prev.place : i + 1,
      val: t.val,
      valText: pool.fmtValue(t.val),
      picks: pool.teamAllPicks(t.name).map((g) => {
        const live = S.liveScores[g] ?? S.liveScores[pool.resolveAlias(g)];
        return { golfer: g, pos: String(live?.pos ?? ''), toPar: espnNum(live?.score) };
      }),
    });
  });
  return {
    poolId: p.id,
    name: p.name,
    eventId: p.eventId,
    eventName: p.eventName,
    eventStart: p.eventStart,
    hostUid: p.hostUid,
    memberUids: p.memberUids,
    mode: S.scoring.mode,
    buyIn: p.buyIn,
    teams,
  };
}

export type Finish = { poolId: string; label: string; eventStart: string; place: number; teams: number; beat: number };
export type GolferStat = { golfer: string; picks: number; onWinners: number; avgFinish: number | null; best: string };
export type Rival = { uid: string; name: string; meetings: number; ahead: number; behind: number };

/** Share of the other teams you finished ahead of, 0 to 100 (a pool of one counts as 100). */
export const beatPct = (place: number, teams: number) => (teams > 1 ? Math.round(((teams - place) / (teams - 1)) * 100) : 100);

export function historyStats(records: PoolRecord[], uid: string) {
  const sorted = [...records].sort((a, b) => a.eventStart.localeCompare(b.eventStart));
  const finishes: Finish[] = [];
  const golfers = new Map<string, { picks: number; onWinners: number; ranks: number[]; best: string; bestRank: number }>();
  const rivals = new Map<string, Rival>();
  const champions = new Map<string, { name: string; wins: number }>();

  for (const r of sorted) {
    const winners = r.teams.filter((t) => t.place === 1);
    for (const w of winners) {
      const c = champions.get(w.uid) ?? { name: w.name, wins: 0 };
      champions.set(w.uid, { name: w.name, wins: c.wins + 1 });
    }
    const me = r.teams.find((t) => t.uid === uid);
    if (!me) continue;
    finishes.push({ poolId: r.poolId, label: r.eventName, eventStart: r.eventStart, place: me.place, teams: r.teams.length, beat: beatPct(me.place, r.teams.length) });
    for (const p of me.picks) {
      const g = golfers.get(p.golfer) ?? { picks: 0, onWinners: 0, ranks: [], best: '', bestRank: SORT_LAST };
      g.picks++;
      if (me.place === 1) g.onWinners++;
      const rank = posRank(p.pos);
      if (rank < SORT_LAST) g.ranks.push(rank);
      if (rank < g.bestRank) Object.assign(g, { best: p.pos, bestRank: rank });
      golfers.set(p.golfer, g);
    }
    for (const t of r.teams) {
      if (t.uid === uid || !t.uid) continue;
      const x = rivals.get(t.uid) ?? { uid: t.uid, name: t.name, meetings: 0, ahead: 0, behind: 0 };
      x.name = t.name;
      x.meetings++;
      if (me.place < t.place) x.ahead++;
      if (me.place > t.place) x.behind++;
      rivals.set(t.uid, x);
    }
  }

  const golferStats: GolferStat[] = [...golfers].map(([golfer, g]) => ({
    golfer,
    picks: g.picks,
    onWinners: g.onWinners,
    avgFinish: g.ranks.length ? Math.round((g.ranks.reduce((a, b) => a + b, 0) / g.ranks.length) * 10) / 10 : null,
    best: g.best,
  }));
  const maxPlace = Math.max(0, ...finishes.map((f) => f.place));
  return {
    finishes,
    played: finishes.length,
    wins: finishes.filter((f) => f.place === 1).length,
    podiums: finishes.filter((f) => f.place <= 3).length,
    avgBeat: finishes.length ? Math.round(finishes.reduce((a, f) => a + f.beat, 0) / finishes.length) : null,
    placeCounts: Array.from({ length: maxPlace }, (_, i) => ({ place: i + 1, count: finishes.filter((f) => f.place === i + 1).length })),
    mostDrafted: [...golferStats].sort((a, b) => b.picks - a.picks || a.golfer.localeCompare(b.golfer)).slice(0, 8),
    topPerformers: golferStats
      .filter((g) => g.avgFinish !== null)
      .sort((a, b) => a.avgFinish! - b.avgFinish! || b.picks - a.picks)
      .slice(0, 8),
    rivals: [...rivals.values()].sort((a, b) => b.meetings - a.meetings || a.name.localeCompare(b.name)),
    champions: [...champions.values()].sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name)).slice(0, 8),
  };
}
