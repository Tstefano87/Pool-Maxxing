// Settings for a pool any user can create (pools/{poolId} in Firestore), and the rules
// that don't depend on Firestore: validation, join window, access codes, draft order.
// Scoring itself lives in pool.ts; a pool's `scoring` map is the same Scoring shape.

import type { Scoring, ScoringMode, Tiebreak } from './types';
import type { TourEvent } from './tournaments';
import type { Slot } from './draft';
import type { WildCard } from './draftRoom';

/** Most pools one person can host at once (open, drafting or in progress). */
export const MAX_HOSTED_POOLS = 5;
/** Public pools stop taking members this long before the draft. */
export const PUBLIC_JOIN_CUTOFF_MS = 60 * 60 * 1000;
/** No later than any event's first Thursday tee time (Scotland's start about 05:30 UTC). */
const FIRST_TEE_UTC = 'T05:00:00Z';
/** Events run Thursday to Sunday; a pool can be closed once the Monday after has passed. */
const EVENT_DAYS = 4;

export type DraftType = 'snake' | 'linear' | 'thirdRoundReversal';
export type DraftOrderMethod = 'random' | 'host';
export type Visibility = 'public' | 'private';
/** The four choices on the Create pool page. */
export type ScoringChoice = 'toPar' | 'earnings' | 'points' | 'dailyBest';

export const SCORING_CHOICES: Record<ScoringChoice, { mode: ScoringMode; label: string; how: string; winner: string; bestFor: string }> = {
  toPar: {
    mode: 'stroke',
    label: 'To par',
    how: "Counted golfers' scores against par, added up across the event.",
    winner: 'Lowest total wins',
    bestFor: 'Classic majors and tournament pools where consistency matters.',
  },
  earnings: {
    mode: 'projected',
    label: 'Prize money',
    how: "PGA Tour payouts for each golfer's finish. Ties split the money; a missed cut earns $0.",
    winner: 'Highest total wins',
    bestFor: 'Rewarding winners and top-3 finishes far more than mid-pack cuts.',
  },
  points: {
    mode: 'points',
    label: 'Finish points',
    how: 'Points for where each golfer finishes (1st 100, 2nd 75, 3rd 60 …). Ties split the points.',
    winner: 'Highest total wins',
    bestFor: 'Rewarding aggressive picks without big penalties for a blow-up.',
  },
  dailyBest: {
    mode: 'dailyBest',
    label: 'Daily bests',
    how: "Each round, only the team's best scores that day count. The four rounds add up.",
    winner: 'Lowest total wins',
    bestFor: 'Keeping every team in it all weekend; one bad day only costs that day.',
  },
};

export const DRAFT_TYPES: Record<DraftType, { label: string; how: string }> = {
  snake: { label: 'Snake', how: 'Order reverses every round: 1→8, then 8→1.' },
  linear: { label: 'Straight', how: 'Same order every round: 1→8, 1→8.' },
  thirdRoundReversal: { label: 'Third-round reversal', how: 'Snake, but round 3 repeats round 2 so the last pick gets a boost.' },
};

/** What the Create pool form collects. */
export type PoolSetup = {
  name: string;
  eventId: string;
  /** Local date and time from the datetime input, e.g. 2027-04-07T19:30. */
  draftLocal: string;
  draftType: DraftType;
  draftOrder: DraftOrderMethod;
  scoring: ScoringChoice;
  teamSize: number;
  /** toPar / earnings / points: how many golfers count ('all' or best N). */
  scoresCount: 'all' | number;
  /** toPar: missed cuts take the field's worst weekend rounds. */
  cutPenalty: boolean;
  /** earnings: the event's purse in dollars, used to project money live. */
  purse: number | null;
  /** points: flat bonus for each golfer who makes the cut. */
  madeCutPoints: number;
  /** dailyBest: scores that count each round. */
  dailyCount: number;
  tiebreakers: Tiebreak[];
  visibility: Visibility;
  /** Optional entry fee per member, in dollars. The app only records it; money changes hands outside the app. */
  buyIn: number | null;
  /** Each team must draft exactly one golfer of this kind. */
  wildCard: WildCard;
};

/** Matches the cap in firestore.rules. */
export const MAX_BUY_IN = 10_000;

export const defaultSetup = (eventId = ''): PoolSetup => ({
  name: '',
  eventId,
  draftLocal: '',
  draftType: 'snake',
  draftOrder: 'random',
  scoring: 'toPar',
  teamSize: 6,
  scoresCount: 'all',
  cutPenalty: true,
  purse: null,
  madeCutPoints: 0,
  dailyCount: 4,
  // shortcut: 'guess' needs a place for members to enter guesses; offer it once that exists.
  tiebreakers: ['playoff'],
  visibility: 'private',
  buyIn: null,
  wildCard: 'none',
});

export type SetupErrors = Partial<Record<keyof PoolSetup, string>>;

/** When round 1 starts (approximate first tee time). */
export const eventStartsAt = (e: Pick<TourEvent, 'start'>) => new Date(e.start + FIRST_TEE_UTC);
/** When a pool on this event can be closed and its hosting slot freed. */
export const eventEndsAt = (e: Pick<TourEvent, 'start'>) =>
  new Date(eventStartsAt(e).getTime() + EVENT_DAYS * 24 * 3600 * 1000);

export function validatePoolSetup(f: PoolSetup, event: TourEvent | null, now = new Date()): SetupErrors {
  const e: SetupErrors = {};
  const name = f.name.trim();
  if (!name) e.name = 'Give the pool a name.';
  else if (name.length > 60) e.name = 'Use 60 characters or fewer.';

  if (!event) e.eventId = 'Choose a tournament.';
  else if (eventStartsAt(event) <= now) e.eventId = 'That tournament has already started.';

  const draft = f.draftLocal ? new Date(f.draftLocal) : null;
  if (!draft || isNaN(draft.getTime())) e.draftLocal = 'Choose when the draft starts.';
  else if (draft.getTime() < now.getTime() + PUBLIC_JOIN_CUTOFF_MS)
    e.draftLocal = 'Set the draft at least an hour from now, so people have time to join.';
  else if (event && draft >= eventStartsAt(event)) e.draftLocal = 'The draft has to finish before round 1 tees off.';

  if (!Number.isInteger(f.teamSize) || f.teamSize < 2 || f.teamSize > 10) e.teamSize = 'Pick 2 to 10 golfers per team.';
  if (f.scoring !== 'dailyBest' && f.scoresCount !== 'all') {
    if (!Number.isInteger(f.scoresCount) || f.scoresCount < 1 || f.scoresCount > f.teamSize)
      e.scoresCount = `Count between 1 and ${f.teamSize} golfers.`;
  }
  if (f.scoring === 'dailyBest' && (!Number.isInteger(f.dailyCount) || f.dailyCount < 1 || f.dailyCount > f.teamSize))
    e.dailyCount = `Count between 1 and ${f.teamSize} scores per round.`;
  if (f.scoring === 'earnings' && f.purse != null && (!(f.purse > 0) || f.purse > 100_000_000))
    e.purse = 'Enter the purse in dollars, for example 20000000.';
  if (f.buyIn != null && (!(f.buyIn > 0) || f.buyIn > MAX_BUY_IN || Math.round(f.buyIn * 100) !== f.buyIn * 100))
    e.buyIn = 'Enter an amount up to $' + MAX_BUY_IN.toLocaleString() + ', or leave it blank.';
  if (f.scoring === 'points' && (!Number.isFinite(f.madeCutPoints) || f.madeCutPoints < 0 || f.madeCutPoints > 100))
    e.madeCutPoints = 'Use 0 to 100 points.';
  return e;
}

/** The pool's Scoring map, in the same shape pool.ts reads. */
export function toScoring(f: PoolSetup): Scoring {
  const s: Scoring = {
    mode: SCORING_CHOICES[f.scoring].mode,
    scoresCount: f.scoring === 'dailyBest' ? 'all' : f.scoresCount,
    teamSize: f.teamSize,
    cutPenalty: f.cutPenalty,
    tiebreakers: f.tiebreakers,
  };
  if (f.scoring === 'earnings' && f.purse) s.purse = f.purse;
  if (f.scoring === 'points') s.madeCutPoints = f.madeCutPoints;
  if (f.scoring === 'dailyBest') s.dailyCount = f.dailyCount;
  return s;
}

/** Can someone join right now? Public pools close an hour before the draft; private ones at the draft. */
export function joinWindow(p: { visibility: Visibility; draftAt: Date; status?: string }, now = new Date()) {
  if (p.status && p.status !== 'open') return { open: false, why: 'The draft has started.' };
  const closes = p.visibility === 'public' ? new Date(p.draftAt.getTime() - PUBLIC_JOIN_CUTOFF_MS) : p.draftAt;
  return now < closes ? { open: true, why: '', closes } : { open: false, why: 'Joining closed before the draft.', closes };
}

/** Letters and digits that can't be misread (no 0/O, 1/I/L). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ACCESS_CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;

/** 8 characters from a 31-letter alphabet: about 850 billion codes, so they can't be guessed. */
export function makeAccessCode(randomBytes: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  let code = '';
  while (code.length < 8) {
    for (const b of randomBytes(16)) {
      if (b < 248 && code.length < 8) code += CODE_ALPHABET[b % CODE_ALPHABET.length]; // 248 = 8 × 31, no bias
    }
  }
  return code;
}

export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Fisher–Yates shuffle for a random draft order. */
export function shuffle<T>(arr: T[], random: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Every pick in draft order for the chosen draft type. */
export function draftSlots(order: string[], rounds: number, type: DraftType): Slot[] {
  const res: Slot[] = [];
  for (let r = 0; r < rounds; r++) {
    let reversed = false;
    if (type === 'snake') reversed = r % 2 === 1;
    // Third-round reversal: rounds 2 and 3 both go last-to-first, then it snakes again.
    if (type === 'thirdRoundReversal') reversed = r === 1 || r === 2 || (r > 2 && r % 2 === 0);
    const row = reversed ? [...order].reverse() : [...order];
    row.forEach((team, i) => res.push({ team, pick: r * order.length + i + 1, round: r + 1 }));
  }
  return res;
}
