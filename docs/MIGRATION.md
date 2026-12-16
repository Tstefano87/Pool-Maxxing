# Migration notes

## Approach

The app now runs on its own Firebase project, **`pool-maxxing`**, separate from the original `fantasy-golf-pool`. Data moved from Realtime Database to **Cloud Firestore**: the old `golfpool/state` and `golfpool/scores` nodes are now Firestore documents with the same shape, normalised by `mergeState` (`src/domain/state.ts`), so each feature can be ported from `legacy/index.html` without redesigning its data. Firestore map keys allow `.`, so new data is stored with plain keys; `src/lib/keys.ts` only decodes legacy snapshots.

Porting notes for Firestore:
- Legacy `runTransaction` on the state node → Firestore `runTransaction` on `golfpool/state`.
- Firestore can't store arrays inside arrays (old history entries used `string[][]` for wildcards: convert to a map).
- A document is capped at 1 MiB: keep player photos out of `golfpool/state` (Cloud Storage, or their own collection).

The scoring engine (`src/domain/pool.ts`) is a line-for-line port of the legacy functions (`gpd`, `cutSubs`, `playerScore`, `teamToParTotal`, `teamActualStrokes`, `_teamCountedSet`, `computeBonusForTeam`, `rankedTeams`, `_detectExactaTrifecta`). On 2026-12-15 it was checked against the legacy functions, run in a VM, on a snapshot of the live database: 24 scenarios (all-count / best-N / forced wildcards / bonuses / no cut penalty / admin cut-sub overrides, each with and without a simulated cut and mid-round play). Every golfer score, team total, counted set and ranking matched exactly.

## Remaining work, in suggested order

1. **ESPN score sync** (`fetchLiveScores`, `_parseESPN`, `_inTournamentWindow`, `startAutoScoreSync` in legacy). Nothing writes `golfpool/scores` yet. Port into `src/lib/espn.ts`; with the current rules only admins can write, so either run it from admin browsers or add a narrow rule for `golfpool/scores`.
2. **Draft room** (`renderDraft`, `_pickGridHtml`, `confirmPick`, `_doAutoPick`, queue/autopick, `_deadlineWithPause`). Picks need a transaction (like `_fbClaimDraftPick`) and player write rules.
3. **Post-draft swaps / late picks** (`renderSwapArea`, `doSwap`, `doLatePick`) and the Transactions tab.
4. **Admin panel** sub-tabs, one component each. Player-list upload should lazy-load `xlsx`.
5. **Weekly rollover** (`checkAutoRollover`, `_executeReset`) — runs in the admin's browser Tuesday 3–4 AM ET.
6. Profile photos (Cloud Storage), push notifications (FCM + `public/firebase-messaging-sw.js`), weather strip, "What's new" modal.
7. Admin user management: add players, emails and `admins/{email}` docs from the app instead of the console.

## Security

`pool-maxxing` starts clean: the database is closed to anyone not signed in with a verified email, only listed admins can write, and there are no access codes or admin passwords stored anywhere. See [AUTH.md](AUTH.md).

The old `fantasy-golf-pool` database is still publicly readable, including its access codes and admin password. That's outside this repo now, but whoever owns that project should lock its rules down or delete it once the pool has moved.
