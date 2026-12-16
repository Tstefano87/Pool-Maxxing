// Shapes of the Firestore documents golfpool/state and golfpool/scores.
// These mirror the legacy app's state (legacy/index.html → defaultState) so its features
// port over directly.

export type User = {
  code: string;
  isAdmin?: boolean;
  inDraft?: boolean;
  email?: string;
  /** Hosted pools only: the member's account, to find their profile. */
  uid?: string;
  /** Tie-breaker: this user's guess of the winning score to par (e.g. -14). */
  tbGuess?: number | null;
};
export type Team = { picks: string[]; wc: Record<string, string[]> };
export type WcCategory = {
  label: string;
  slots?: number;
  enabled?: boolean;
  players?: string[];
  colorIdx?: number;
};
export type Bonus = { type: 'none' | 'strokes' | 'pct'; val: number };
export type Live = {
  pos?: string;
  score?: unknown;
  today?: unknown;
  thru?: unknown;
  r1?: number | null;
  r2?: number | null;
  r3?: number | null;
  r4?: number | null;
  total?: number | null;
  cut?: boolean;
  wd?: boolean;
  betweenRounds?: boolean;
  earn?: number;
};
export type TournInfo = {
  year?: string;
  tournament?: string;
  pool?: string;
  par?: string;
  course?: string;
};
/** stroke = to par, lowest wins. earnings = official prize money only.
 *  projected = prize money projected live from place and purse, replaced by official money.
 *  points = finish-position points. dailyBest = best N scores in each round. */
export type ScoringMode = 'stroke' | 'earnings' | 'points' | 'projected' | 'dailyBest';
export type Tiebreak = 'guess' | 'playoff';
export type Scoring = {
  mode: ScoringMode;
  scoresCount: 'all' | number | string;
  cutPenalty?: boolean;
  teamSize?: number;
  allowPostDraftSwap?: boolean;
  postDraftSwapLimit?: number;
  wcForceCount?: boolean;
  pointsTable?: number[]; // points: index 0 = 1st place; empty = DEFAULT_POINTS
  madeCutPoints?: number; // points: flat bonus per golfer once the cut is made
  purse?: number; // projected: event purse in dollars
  dailyCount?: number; // dailyBest: scores that count each round (default 4)
  tiebreakers?: Tiebreak[]; // tried in order
};
export type HistoryEntry = {
  name?: string;
  date: string | number;
  tournInfo?: TournInfo;
  standings?: { name: string; val: number | string | null }[];
  teams?: Record<string, { picks?: string[]; wc?: Record<string, string[]> | string[][] }>;
};

export type PoolState = {
  adminPassword: string;
  users: Record<string, User>;
  teams: Record<string, Team>;
  wcCategories: WcCategory[];
  draftOrder: string[];
  draftPicks: Record<string, string>;
  draftPickOrder: string[];
  draftStarted: boolean;
  draftLocked: boolean;
  draftPaused: boolean;
  draftTimerEnd?: number | null;
  draftSettings: Record<string, any>;
  scoring: Scoring;
  bonuses: Record<number, Bonus>;
  payouts: { showColumn?: boolean; pot?: number; p1?: number; p2?: number; p3?: number };
  tournInfo: TournInfo;
  history: HistoryEntry[];
  liveScores: Record<string, Live>;
  lastScoreSync: string | number | null;
  cutSubR3: number | null;
  cutSubR4: number | null;
  draftablePlayers: string[];
  playerOdds: Record<string, { odds?: string; rank?: number }>;
  playerAliases: Record<string, string>;
  userPhotos: Record<string, string>;
  teeTimes?: Record<string, string>;
  showOdds?: boolean;
  securityQuestion?: string;
  securityAnswer?: string;
  espnLeague?: string;
  whatsNew?: { enabled?: boolean; content?: string; version?: string };
  [key: string]: any;
};
