// Draft-room rules that don't need Firestore: wild cards, who may take which golfer,
// and what auto draft picks. firestore.rules enforces the same wild-card limits.

import { normName, BUILTIN_ALIASES } from './format';
import type { PlayerInfo } from './espn';

export type WildCard = 'none' | 'international' | 'amateur' | 'longshot' | 'custom';
/** "Long shot" wild cards rank outside this many in the world. */
export const LONGSHOT_RANK = 50;

export const WILD_CARDS: Record<WildCard, { label: string; how: string }> = {
  none: { label: 'None', how: 'Teams draft any golfers.' },
  international: { label: 'International', how: 'Each team drafts exactly one golfer from outside the United States.' },
  amateur: { label: 'Amateur', how: 'Each team drafts exactly one amateur.' },
  longshot: { label: 'Long shot', how: 'Each team drafts exactly one golfer ranked outside the world top ' + LONGSHOT_RANK + '.' },
  custom: { label: "Host's list", how: 'The host chooses which golfers count as wild cards before the draft. Each team drafts exactly one.' },
};

/** The parts of a draft these rules read (poolDrafts/{id}). */
export type DraftState = {
  order: string[];
  teamSize: number;
  field: string[];
  picks: { uid: string; golfer: string }[];
  taken: string[];
  /** Golfers that count as wild cards; empty or missing means the pool has none. */
  wildCards?: string[];
  /** Teams that already have their wild card. */
  wcTaken?: Record<string, boolean>;
};
export type DraftPrefs = { queue: string[]; auto: boolean };

/** World rank by name (1 = best), or null for unranked golfers. Accents, case and known aliases ignored. */
export function rankLookup(ranked: string[]) {
  const idx = new Map<string, number>();
  ranked.forEach((n, i) => {
    const k = normName(n);
    if (!idx.has(k)) idx.set(k, i + 1);
  });
  return (name: string): number | null => {
    const k = normName(name);
    return idx.get(k) ?? idx.get(normName(BUILTIN_ALIASES[k] ?? '')) ?? null;
  };
}

/** The field best first: by world rank, unranked golfers after in field order. */
export function byRank(field: string[], rankOf: (n: string) => number | null) {
  return field
    .map((g, i) => ({ g, i, r: rankOf(g) ?? Infinity }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.g);
}

/** Golfers in the field that fit a wild-card kind (the host can edit the list before the draft). */
export function wildCardsFor(kind: WildCard, field: string[], players: Record<string, PlayerInfo>, rankOf: (n: string) => number | null) {
  switch (kind) {
    case 'international':
      return field.filter((g) => !!players[g]?.country && players[g].country !== 'USA');
    case 'amateur':
      return field.filter((g) => players[g]?.amateur);
    case 'longshot':
      return field.filter((g) => (rankOf(g) ?? Infinity) > LONGSHOT_RANK);
    default:
      return [];
  }
}

const picksBy = (d: DraftState, uid: string) => d.picks.filter((p) => p.uid === uid).length;

/** Why this team can't take this golfer now, or null if it can. */
export function pickBlocker(d: DraftState, uid: string, golfer: string): string | null {
  if (d.taken.includes(golfer)) return 'Already drafted';
  if (!d.field.includes(golfer)) return 'Not in the field';
  const wc = d.wildCards ?? [];
  if (!wc.length) return null;
  const hasWc = !!d.wcTaken?.[uid];
  if (wc.includes(golfer)) return hasWc ? 'Already has a wild card' : null;
  return !hasWc && d.teamSize - picksBy(d, uid) <= 1 ? 'Last pick must be a wild card' : null;
}

/** Auto draft: the first golfer in the queue this team can take, else the best-ranked one. */
export function autoPick(d: DraftState, uid: string, queue: string[], best: string[]): string | null {
  for (const g of [...queue, ...best]) if (!pickBlocker(d, uid, g)) return g;
  return null;
}

/** The draft after a pick: picks, taken and (for a wild card) wcTaken. */
export function withPick(d: DraftState, uid: string, golfer: string) {
  const wc = (d.wildCards ?? []).includes(golfer);
  return {
    picks: [...d.picks, { uid, golfer }],
    taken: [...d.taken, golfer],
    wcTaken: wc ? { ...(d.wcTaken ?? {}), [uid]: true } : d.wcTaken ?? {},
  };
}
