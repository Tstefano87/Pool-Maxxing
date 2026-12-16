// Every Firestore document the app touches.
export const STATE_DOC = ['golfpool', 'state'] as const; // settings, players, teams, draft
export const SCORES_DOC = ['golfpool', 'scores'] as const; // live scores, written by the score sync
export const ADMINS_COLLECTION = 'admins'; // admins/{lowercase email} — write access (see firestore.rules)
