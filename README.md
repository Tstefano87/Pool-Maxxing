# Pool Maxxing

A live golf tournament scoreboard on the **`pool-maxxing`** Firebase project (Hosting + Authentication + Cloud Firestore, all on the free Spark plan). Hosts set up a tournament at a course; golfers join, enter their scores hole by hole, and everyone with access watches the leaderboard update live.

- **Tournaments:** private (join with an access code) or public (listed for every signed-in golfer), up to 144 golfers.
- **Courses:** find one near you or by name through [OpenGolfAPI](https://opengolfapi.org) (US courses, no key; data © OpenStreetMap contributors, ODbL), pick the tees, or type any scorecard by hand.
- **Formats:** stroke play (gross or net), Stableford and match play, with World Handicap System course handicaps.
- **Scoring:** each golfer keeps their own card; the host can make groups with a scorer who keeps everyone's card in the group. The host can fix any card.

| Where | What |
|---|---|
| `src/scoreboard/` | Scoring math, course lookup, Firestore data and the tournament screens |
| `src/pages/` | Tournaments, New tournament, a tournament's Leaderboard / Scorecard / Manage tabs, profile, settings, help, sign-in |
| `firestore.rules` | Who can read and write tournaments, cards and access codes; tested in `tests/` |

Sign-in setup (methods, authorized domains) is in [docs/AUTH.md](docs/AUTH.md).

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
| `./start.sh --port 5200` | Any mode on another port |

`./stop.sh` only stops the server `./start.sh` started. Vite allows one dev server per project, so if you already have `npm run dev` open, use that or `--prod`.

Both modes use the **live** `pool-maxxing` database once you sign in, so tournaments you create there are real.

Plain npm scripts work too: `npm run dev`, `npm test`, `npm run build`.

`npm run test:rules` checks `firestore.rules` against the Firestore emulator (needs Java 11+). CI runs it on every pull request, and the live deploy ships the rules after the site.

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
