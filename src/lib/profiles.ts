import { doc, getDoc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { normalizeUsername, type ProfileFields } from '../domain/profile';

export const PROFILES = 'profiles';
export const USERNAMES = 'usernames';

const takenError = () => Object.assign(new Error('username-taken'), { code: 'app/username-taken' });

export async function isUsernameAvailable(username: string) {
  const snap = await getDoc(doc(db, USERNAMES, normalizeUsername(username)));
  return !snap.exists();
}

/** Creates the profile and claims its username in one write (see firestore.rules). */
export async function createProfile(uid: string, email: string, f: ProfileFields) {
  const username = normalizeUsername(f.username);
  if (!(await isUsernameAvailable(username))) throw takenError();
  const batch = writeBatch(db);
  batch.set(doc(db, USERNAMES, username), { uid });
  batch.set(doc(db, PROFILES, uid), {
    uid,
    email,
    username,
    firstName: f.firstName.trim(),
    lastName: f.lastName.trim(),
    photoUrl: f.photoUrl?.trim() || null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (e: any) {
    // Someone claimed the name between the check and the write.
    if (e?.code === 'permission-denied' && !(await isUsernameAvailable(username))) throw takenError();
    throw e;
  }
}

export async function updateProfileFields(uid: string, f: Pick<ProfileFields, 'firstName' | 'lastName' | 'photoUrl'>) {
  await updateDoc(doc(db, PROFILES, uid), {
    firstName: f.firstName.trim(),
    lastName: f.lastName.trim(),
    photoUrl: f.photoUrl?.trim() || null,
    updatedAt: serverTimestamp(),
  });
}
