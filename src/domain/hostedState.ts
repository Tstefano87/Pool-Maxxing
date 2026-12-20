// Turns a hosted pool (pools/{id}), its draft (poolDrafts/{id}) and its event's scores
// (events/{eventId}) into the same PoolState the classic pool uses, so the scoring engine
// and the Standings, My Team and Tournament pages work on both unchanged.

import { defaultState, mergeState } from './state';
import { fullName, type Profile } from './profile';
import { draftSlots, type DraftType } from './poolSetup';
import type { Live, PoolState, Scoring } from './types';
import { WILD_CARDS, type WildCard } from './draftRoom';

export type DraftPick = { uid: string; golfer: string };
export type DraftDoc = {
  hostUid: string;
  /** Member uids in first-round order. */
  order: string[];
  draftType: DraftType;
  teamSize: number;
  /** Golfers who can be drafted. */
  field: string[];
  picks: DraftPick[];
  /** Golfers already drafted (lets the rules refuse a golfer twice). */
  taken: string[];
  /** Golfers that count as wild cards (each team drafts exactly one); empty when the pool has none. */
  wildCards?: string[];
  /** Teams that already drafted their wild card. */
  wcTaken?: Record<string, boolean>;
  status: 'live' | 'done';
};
export type EventDoc = {
  field?: string[];
  liveScores?: Record<string, Live>;
  teeTimes?: Record<string, string>;
  lastScoreSync?: unknown;
  par?: string;
  course?: string;
};
export type HostedPoolLike = {
  name: string;
  eventName: string;
  eventStart: string;
  memberUids: string[];
  scoring: Scoring;
  wildCard?: WildCard;
};

/** A display name per member: full name, with @username added when two members share one. */
export function memberNames(uids: string[], profiles: Profile[] | null): Record<string, string> {
  const byUid = new Map((profiles || []).map((p) => [p.uid, p]));
  const base = uids.map((u) => {
    const p = byUid.get(u);
    return { u, name: (p && (fullName(p) || '@' + p.username)) || 'Player ' + u.slice(0, 4), p };
  });
  const count = new Map<string, number>();
  base.forEach((b) => count.set(b.name, (count.get(b.name) || 0) + 1));
  const out: Record<string, string> = {};
  base.forEach((b, i) => {
    let name = b.name;
    if ((count.get(name) || 0) > 1) name = b.p ? `${name} (@${b.p.username})` : `${name} ${i + 1}`;
    out[b.u] = name;
  });
  return out;
}

/** Who picks next, or null when the draft is over. */
export function onTheClock(d: Pick<DraftDoc, 'order' | 'teamSize' | 'draftType' | 'picks'>) {
  const slots = draftSlots(d.order, d.teamSize, d.draftType);
  const slot = slots[d.picks.length];
  return slot ? { uid: slot.team, pick: slot.pick, round: slot.round, total: slots.length } : null;
}

export function hostedState(
  pool: HostedPoolLike,
  draft: DraftDoc | null,
  ev: EventDoc | null,
  profiles: Profile[] | null,
): PoolState {
  const names = memberNames(draft?.order ?? pool.memberUids, profiles);
  // Members who joined but aren't in the draft (shouldn't happen once joining closes) still show.
  for (const [u, n] of Object.entries(memberNames(pool.memberUids, profiles))) if (!names[u]) names[u] = n;
  const users: PoolState['users'] = {};
  const wc = new Set(draft?.wildCards ?? []);
  const teams: PoolState['teams'] = {};
  for (const [uid, name] of Object.entries(names)) {
    users[name] = { code: '', uid, inDraft: true };
    const mine = (draft?.picks ?? []).filter((p) => p.uid === uid).map((p) => p.golfer);
    // A wild card sits in the team's wild-card slot, so scoring counts it the way the classic pool does.
    teams[name] = { picks: mine.filter((g) => !wc.has(g)), wc: { 0: mine.filter((g) => wc.has(g)) } };
  }
  const draftPicks: Record<string, string> = {};
  for (const p of draft?.picks ?? []) draftPicks[p.golfer] = names[p.uid];

  const def = defaultState();
  return mergeState(def, {
    users,
    teams,
    draftOrder: (draft?.order ?? pool.memberUids).map((u) => names[u]),
    draftPicks,
    draftPickOrder: (draft?.picks ?? []).map((p) => p.golfer),
    draftStarted: !!draft,
    draftLocked: draft?.status === 'done',
    draftablePlayers: draft?.field ?? ev?.field ?? [],
    wcCategories: wc.size ? [{ label: WILD_CARDS[pool.wildCard ?? 'custom'].label, slots: 1, players: [...wc] }] : [],
    scoring: { ...def.scoring, ...pool.scoring },
    payouts: { ...def.payouts, showColumn: false },
    tournInfo: {
      pool: pool.name,
      tournament: pool.eventName,
      year: pool.eventStart.slice(0, 4),
      par: ev?.par ?? '72',
      course: ev?.course ?? '',
    },
    liveScores: ev?.liveScores ?? {},
    teeTimes: ev?.teeTimes ?? {},
    lastScoreSync: (ev?.lastScoreSync as any) ?? null,
  });
}
