import type { PoolState } from './types';

// Ported from legacy defaultState(). Only used to fill keys the database lacks.
export function defaultState(): PoolState {
  return {
    adminPassword: 'admin123',
    users: {},
    teams: {},
    wcCategories: [],
    draftOrder: [],
    draftPicks: {},
    draftPickOrder: [],
    draftStarted: false,
    draftLocked: false,
    draftPaused: false,
    draftSettings: {
      snake: true,
      autoPick: true,
      timerSec: 60,
      slowDraft: false,
      slowDraftHours: 24,
      draftStartTime: null,
      pauseSchedule: { enabled: false, pauseHour: 23, pauseMin: 0, resumeHour: 8, resumeMin: 0 },
    },
    scoring: {
      mode: 'stroke',
      scoresCount: 'all',
      cutPenalty: true,
      teamSize: 6,
      allowPostDraftSwap: false,
      postDraftSwapLimit: 2,
      wcForceCount: true,
    },
    bonuses: { 1: { type: 'none', val: 0 }, 2: { type: 'none', val: 0 }, 3: { type: 'none', val: 0 } },
    payouts: { showColumn: true, pot: 600, p1: 300, p2: 180, p3: 120 },
    tournInfo: { year: '', tournament: '', pool: 'Pool Maxxing', par: '72', course: '' },
    history: [],
    liveScores: {},
    lastScoreSync: null,
    cutSubR3: null,
    cutSubR4: null,
    draftablePlayers: [],
    playerOdds: {},
    playerAliases: {},
    userPhotos: {},
    showOdds: true,
    espnLeague: 'pga',
  };
}

// Ported from legacy mergeState(): remote values win as-is; defaults fill only missing keys.
export function mergeState(def: PoolState, remote: Record<string, any> | null): PoolState {
  if (!remote) return def;
  const s: any = { ...def };
  for (const k of Object.keys(remote)) s[k] = remote[k];
  for (const k of Object.keys(def)) if (!(k in remote) || remote[k] === undefined) s[k] = (def as any)[k];
  if (!Array.isArray(s.wcCategories)) s.wcCategories = def.wcCategories;
  if (!s.teams || typeof s.teams !== 'object') s.teams = {};
  for (const tn of Object.keys(s.teams)) {
    const t = s.teams[tn] || {};
    if (Array.isArray(t.wc)) {
      const restored: Record<string, string[]> = {};
      t.wc.forEach((players: unknown, idx: number) => {
        if (Array.isArray(players)) restored[idx] = players.filter((p) => typeof p === 'string');
        else if (typeof players === 'string') restored[idx] = [players];
        else restored[idx] = [];
      });
      t.wc = restored;
    }
    if (!t.wc) t.wc = {};
    if (!Array.isArray(t.picks)) t.picks = [];
    s.teams[tn] = t;
  }
  if (s.users) for (const u of Object.keys(s.users)) if (s.users[u].inDraft === undefined) s.users[u].inDraft = true;
  if (Array.isArray(s.bonuses)) {
    const nb: any = {};
    [1, 2, 3].forEach((i) => (nb[i] = s.bonuses[i] || { type: 'none', val: 0 }));
    s.bonuses = nb;
  }
  if (!Array.isArray(s.draftOrder)) s.draftOrder = Object.values(s.draftOrder || {});
  if (!Array.isArray(s.draftPickOrder)) {
    const o = s.draftPickOrder || {};
    s.draftPickOrder = Object.keys(o).sort((a, b) => +a - +b).map((k) => o[k]);
  }
  if (!Array.isArray(s.history)) s.history = Object.values(s.history || {});
  if (!Array.isArray(s.draftablePlayers)) s.draftablePlayers = Object.values(s.draftablePlayers || {});
  return s as PoolState;
}
