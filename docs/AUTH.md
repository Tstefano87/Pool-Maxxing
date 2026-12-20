# Sign-in and data access (pool-maxxing)

The app runs on the **`pool-maxxing`** Firebase project.

## Sign-in

- **Email + password.** New accounts get a verification email and can't use the app until they click its link (a one-time check per account).
- **Google.** Google accounts are already verified.
- **Forgot password.** Firebase emails a reset link.

After sign-in, accounts without a profile pick a name and a permanent username.

## Data access (`firestore.rules`)

- `profiles/{uid}`, `usernames/{name}`: readable one at a time by verified accounts; each account writes only its own.
- `events/{id}`: a tournament. Public ones are readable by every verified account, private ones by their golfers and host. Only the host changes settings, players, groups and status; golfers add or remove only themselves (private tournaments need the access code).
- `events/{id}/cards/{uid}`: a golfer's scorecard, readable by anyone who can see the tournament. Written by the golfer or their group's scorer while the round is live, and by the host at any time.
- `eventCodes/{code}`: finds a private tournament from its access code; can be looked up, never listed.
- `admins/{lowercase email}`: visible only to admins. Everything else is closed.

`npm run test:rules` checks these against the Firestore emulator.

## Setup status (pool-maxxing)

- Email/Password and Google sign-in enabled (saved in `firebase.json` under `auth`).
- Authorized domains: `localhost`, `pool-maxxing.web.app`, `pool-maxxing.firebaseapp.com`. Add any preview-channel domain you test on in the console (Authentication → Settings → Authorized domains).
- Firestore in `us-central1`. Rules deploy with the site when `master` changes (see the README).

Optional: Authentication → Templates to set the sender name and edit the verification and reset emails.
