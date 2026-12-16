// Shapes of the Firestore documents golfpool/state and golfpool/scores.
// These mirror the legacy app's state (legacy/index.html → defaultState) so its features
// port over directly.

export type User = { code: string; isAdmin?: boolean; inDraft?: boolean; email?: string };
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
export type Scoring = {
  mode: 'stroke' | 'earnings';
  scoresCount: 'all' | number | string;
  cutPenalty?: boolean;
  teamSize?: number;
  allowPostDraftSwap?: boolean;
  postDraftSwapLimit?: number;
  wcForceCount?: boolean;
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
