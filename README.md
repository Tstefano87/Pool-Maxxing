# Pool Maxxing

The fantasy golf pool, rebuilt as a React app on the **`pool-maxxing`** Firebase project (Hosting + Authentication + Cloud Firestore, all on the free Spark plan).

- **`src/`** — the React + TypeScript + Tailwind app (Vite). Pool data lives in two Firestore documents, `golfpool/state` and `golfpool/scores`, shaped like the original app's state so features port over directly.
- **`legacy/index.html`** — the original single-file app from fantasy-golf-pool.web.app, kept only as the source to port the remaining features from. It isn't built or deployed and still points at the old project.
- **`firestore.rules`** — signed-in, verified users can read; only admins listed in `admins/{email}` can write.

First-time setup of the Firebase project (sign-in methods, database, starting data, rules) is in [docs/AUTH.md](docs/AUTH.md).

## What's ported

| Area | Status |
|---|---|
| Login: Firebase Auth (email + password with email verification, forgot password, Google) | ✅ |
| Standings (podium, to-par/strokes view, bonuses, payouts, wildcards, exacta/trifecta, team detail) | ✅ |
| Tournament leaderboard (pre-event field, tee times, live, sorting, picked-only filter) | ✅ read-only |
| My Team | ✅ read-only |
| History, Settings (theme, account), Help | ✅ |
| Scoring engine | ✅ verified identical to legacy on live data |
| Draft room, Admin panel, ESPN score sync, swaps, push notifications, photos, weather | ⏳ not yet — see [docs/MIGRATION.md](docs/MIGRATION.md) |

## Run it locally

```bash
./install.sh          # check Node 20+, install, test, build
./start.sh            # dev server with hot reload → http://localhost:5173
./stop.sh             # stop it
```

`./start.sh` runs in the background and logs to `.run/app.log`. Options:

| Command | What it runs |
|---|---|
| `./start.sh` | Dev server with hot reload, live database (port 5173) |
| `./start.sh --prod` | Production build served locally, the closest thing to the deployed site (port 4173) |
| `./start.sh --mock` | Dev server on a local data snapshot in `mock/seed.json` |
| `./start.sh --port 5200` | Any mode on another port |

`./stop.sh` only stops the server `./start.sh` started. Vite allows one dev server per project, so if you already have `npm run dev` open, use that or `--prod`.

Both modes use the **live** `pool-maxxing` database once you sign in (except `--mock`, which reads `mock/seed.json` after sign-in). The pages are read-only, so browsing is safe.

Plain npm scripts work too: `npm run dev`, `npm test`, `npm run build`.

`npm run test:rules` checks `firestore.rules` against the Firestore emulator (needs Java 11+). CI runs it on every pull request, and the live deploy ships the rules after the site.

`npm run dev:mock` renders a local snapshot instead of the live database: put a file shaped like `{ "golfpool": { "state": …, "scores": … } }` at `mock/seed.json` (git-ignored). Use test access codes in it — never commit real ones.

## Automatic deploys (GitHub Actions)

| When | Workflow | What happens |
|---|---|---|
| A pull request into `master` is opened or updated | [preview.yml](.github/workflows/preview.yml) | Tests, builds, and deploys a temporary preview link (expires 7 days after the last push). The link is posted as a PR comment. |
| A push to `master` (e.g. a merged PR) | [deploy.yml](.github/workflows/deploy.yml) | Tests, builds, and deploys to the live site, https://pool-maxxing.web.app. Can also be re-run by hand from the Actions tab. |

A failing test or build stops the deploy. Pull requests from forks don't deploy (they can't see the secret).

**On preview links**, sign in with email and password: Google sign-in only works on authorized domains (`localhost`, `pool-maxxing.web.app`, `pool-maxxing.firebaseapp.com`), and links in verification/reset emails send people to the live site. Previews use the **same live Firestore data** as production.

### One-time setup: the deploy secret

Both workflows need a GitHub secret named `FIREBASE_SERVICE_ACCOUNT_POOL_MAXXING`: a Google service account key that's allowed to deploy Hosting. The Firebase CLI can create it and store it in GitHub for you:

```bash
firebase init hosting:github
```

Answer: repository `Tstefano87/Pool-Maxxing`; **No** to "set up the workflow to run a build script" and **No** to "automatic deployment when a PR is merged". This repo already has its workflows; if the CLI writes `firebase-hosting-*.yml` files anyway, delete them.

## Deploy (Firebase Hosting, Spark plan)

The Firebase CLI must be signed in to an account that can see `pool-maxxing`.

```bash
firebase login
npm run deploy:preview              # temporary URL to test on phones
npm run deploy                      # live at https://pool-maxxing.web.app
firebase deploy --only firestore:rules   # firestore.rules
```

Scores don't update on their own yet: the ESPN score sync is still to be ported (see [docs/MIGRATION.md](docs/MIGRATION.md)).
