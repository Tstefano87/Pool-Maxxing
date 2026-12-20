import { deleteField, doc, getDoc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { normalizeUsername, type Profile, type ProfileFields } from '../domain/profile';

export const PROFILES = 'profiles';
export const USERNAMES = 'usernames';
/** emailUids/{lowercase email} = { uid }: written by each account for itself; links classic teams to profiles. */
export const EMAIL_UIDS = 'emailUids';

const takenError = () => Object.assign(new Error('username-taken'), { code: 'app/username-taken' });

export async function isUsernameAvailable(username: string) {
  const snap = await getDoc(doc(db, USERNAMES, normalizeUsername(username)));
  return !snap.exists();
}

/** Creates the profile and claims its username in one write (see firestore.rules). */
export async function createProfile(uid: string, f: ProfileFields) {
  const username = normalizeUsername(f.username);
  if (!(await isUsernameAvailable(username))) throw takenError();
  const batch = writeBatch(db);
  batch.set(doc(db, USERNAMES, username), { uid });
  batch.set(doc(db, PROFILES, uid), {
    uid,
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

/** Removes the profile, its username claim and the email link, in one write. */
export async function deleteProfileData(uid: string, email: string) {
  const profile = await getDoc(doc(db, PROFILES, uid));
  const link = email ? await getDoc(doc(db, EMAIL_UIDS, email.toLowerCase())) : null;
  const batch = writeBatch(db);
  if (profile.exists()) {
    batch.delete(doc(db, PROFILES, uid));
    batch.delete(doc(db, USERNAMES, profile.data().username));
  }
  if (link?.exists() && link.data().uid === uid) batch.delete(link.ref);
  await batch.commit();
}

export type EditableProfile = Pick<Profile, 'firstName' | 'lastName' | 'photoUrl' | 'handicapIndex'>;

export async function updateProfileFields(uid: string, f: EditableProfile) {
  await updateDoc(doc(db, PROFILES, uid), {
    firstName: f.firstName.trim(),
    lastName: f.lastName.trim(),
    photoUrl: f.photoUrl?.trim() || null,
    handicapIndex: f.handicapIndex ?? null,
    email: deleteField(), // older profiles stored it; profiles are readable by other players
    updatedAt: serverTimestamp(),
  });
}
