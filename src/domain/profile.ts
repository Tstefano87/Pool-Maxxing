// Player profiles: Firestore profiles/{uid}, with each username claimed in usernames/{name}.
// firestore.rules enforces the same limits as validateProfile below.

export type Profile = {
  uid: string;
  firstName: string;
  lastName: string;
  username: string; // lowercase; can't be changed after sign-up
  email: string;
  photoUrl: string | null;
};

export type ProfileFields = Pick<Profile, 'firstName' | 'lastName' | 'username' | 'photoUrl'>;
export type ProfileErrors = Partial<Record<keyof ProfileFields, string>>;

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
export const NAME_MAX = 50;

export const normalizeUsername = (s: string) => s.trim().toLowerCase();

export const fullName = (p: Pick<Profile, 'firstName' | 'lastName'> | null | undefined) =>
  [p?.firstName, p?.lastName].filter(Boolean).join(' ');

export function isHttpUrl(s: string) {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/** First and last name from a single display name, e.g. Google's "Mary Ann Smith" → Mary Ann / Smith. */
export function splitName(displayName: string | null | undefined) {
  const parts = (displayName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { firstName: parts[0] || '', lastName: '' };
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts[parts.length - 1] };
}

/** A starting username from an email address: lowercase, letters/digits/_ only, 3–20 long. */
export function suggestUsername(email: string | null | undefined) {
  let s = (email || '').split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
  if (s.length < 3) s = (s + 'golfer').slice(0, 20);
  return s;
}

export function validateProfile(f: ProfileFields): ProfileErrors {
  const e: ProfileErrors = {};
  if (!f.firstName.trim()) e.firstName = 'Enter your first name.';
  else if (f.firstName.trim().length > NAME_MAX) e.firstName = `Keep it under ${NAME_MAX} characters.`;
  if (!f.lastName.trim()) e.lastName = 'Enter your last name.';
  else if (f.lastName.trim().length > NAME_MAX) e.lastName = `Keep it under ${NAME_MAX} characters.`;
  if (!USERNAME_RE.test(normalizeUsername(f.username)))
    e.username = 'Use 3–20 lowercase letters, numbers or underscores.';
  if (f.photoUrl && !isHttpUrl(f.photoUrl.trim())) e.photoUrl = 'Use a link that starts with https://';
  return e;
}
