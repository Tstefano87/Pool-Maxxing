# Sign-in and data access (pool-maxxing)

The app runs on the **`pool-maxxing`** Firebase project. Nothing in the build talks to the old `fantasy-golf-pool` project; `legacy/index.html` is kept as porting reference only and isn't deployed.

## Sign-in

- **Email + password.** New accounts get a verification email and can't see the pool until they click its link (a one-time check per account).
- **Google.** Google accounts are already verified.
- **Forgot password.** Firebase emails a reset link.

An account finds its team by email: after sign-in, the app looks for a player in `golfpool/state/users` whose `email` matches (case-insensitive). `isAdmin` on that player shows the Admin tab. Accounts with no matching player see "No team found".

## Data access (`firestore.rules`)

- **Read** `golfpool/state` and `golfpool/scores`: any signed-in user with a verified email.
- **Write** them: only admins, meaning a document exists at `admins/{lowercase email}` (e.g. `admins/troy@gmail.com`).
- `admins/*` is visible only to admins. Everything else is closed.
- The project's Realtime Database is unused and fully closed (`database.rules.json`).

When the Draft room and player settings are ported, add narrower write rules for players (their own draft queue and prefs; picks via a transaction that checks it's their turn).

## Setup status (pool-maxxing)

Done on 2026-12-15:
- Email/Password and Google sign-in enabled (saved in `firebase.json` under `auth`).
- Authorized domains: `localhost`, `pool-maxxing.web.app`, `pool-maxxing.firebaseapp.com`. Add any preview-channel domain you test on in the console (Authentication → Settings → Authorized domains).
- Firestore created in `us-central1`, rules deployed.
- Seeded: `admins/tstefano87@gmail.com` and a `golfpool/state` with one player, Troy.

To add a player until the Admin panel is ported: in the console, Firestore → `golfpool/state` → `users` map → add `{ email, inDraft: true }` under their name. To make someone an admin, also create `admins/{their lowercase email}`.

Optional: Authentication → Templates to set the sender name and edit the verification and reset emails.

Redeploy rules after editing them:
```bash
firebase deploy --only firestore:rules
```
