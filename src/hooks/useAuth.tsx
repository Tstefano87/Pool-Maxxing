import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile as setAuthDisplayName,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { authContinueUrl } from '../lib/hosts';
import { fullName, type Profile, type ProfileFields } from '../domain/profile';
import { createProfile, deleteProfileData, isUsernameAvailable, PROFILES, updateProfileFields } from '../lib/profiles';
import { leaveEvent, listMine } from '../scoreboard/events';

// Gates, in order:
//   signedOut    → no Firebase user, or an anonymous one (a TV showing a leaderboard, see TvPage)
//   unverified   → email/password account whose email link hasn't been clicked yet
//   needsProfile → no profile yet (Google sign-ins)
//   ready        → session available
//   error        → signed in and verified, but the profile couldn't be read

export type AuthStatus = 'loading' | 'signedOut' | 'unverified' | 'needsProfile' | 'ready' | 'error';
export type Session = { uid: string; email: string; profile: Profile };
export type SignUpFields = Omit<ProfileFields, 'photoUrl'> & { email: string; password: string };

type FirebaseUserValue = {
  fbUser: User | null;
  authReady: boolean;
  signIn: (email: string, password: string, remember: boolean) => Promise<void>;
  signUp: (f: SignUpFields) => Promise<void>;
  completeProfile: (f: ProfileFields) => Promise<void>;
  saveProfile: (f: Pick<ProfileFields, 'firstName' | 'lastName' | 'photoUrl'>) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  sendReset: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  checkVerified: () => Promise<boolean>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  /** Why a Google sign-in by redirect failed, if it did. */
  redirectError: unknown;
  /** Your profile: undefined while loading, null if you haven't made one, 'error' if it couldn't be read. */
  profile: Profile | null | undefined | 'error';
};

const AuthContext = createContext<FirebaseUserValue | null>(null);

/** Where links in verification / reset emails send people back to. */

export function AuthProvider({ children }: { children: ReactNode }) {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [redirectError, setRedirectError] = useState<unknown>(null);
  // user.reload() mutates the same object, so bump this to re-render after it.
  const [, setTick] = useState(0);

  useEffect(() => {
    // Surface errors from a Google redirect sign-in (used when popups are blocked).
    getRedirectResult(auth).catch(setRedirectError);
    return onAuthStateChanged(auth, (u) => {
      setFbUser(u);
      setAuthReady(true);
    });
  }, []);

  // Your own profile, kept live (it changes when you edit it).
  const [profile, setProfile] = useState<Profile | null | undefined | 'error'>(undefined);
  const profileUid = fbUser?.emailVerified ? fbUser.uid : null;
  useEffect(() => {
    setProfile(undefined);
    if (!profileUid) return;
    return onSnapshot(
      doc(db, PROFILES, profileUid),
      (s) => setProfile(s.exists() ? (s.data() as Profile) : null),
      (e) => {
        console.error('[auth] profile', e);
        setProfile('error');
      },
    );
  }, [profileUid]);

  const signIn = useCallback(async (email: string, password: string, remember: boolean) => {
    await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUp = useCallback(async (f: SignUpFields) => {
    if (!(await isUsernameAvailable(f.username))) {
      throw Object.assign(new Error('username-taken'), { code: 'app/username-taken' });
    }
    await setPersistence(auth, browserLocalPersistence);
    const cred = await createUserWithEmailAndPassword(auth, f.email.trim(), f.password);
    const user = cred.user;
    await setAuthDisplayName(user, { displayName: fullName(f) }).catch(() => {});
    try {
      await createProfile(user.uid, { ...f, photoUrl: null });
    } catch (e) {
      // Rare (the name was taken a moment ago): the account exists, so they'll pick a
      // username on the "Finish your profile" step after verifying.
      console.error('[auth] profile not created at sign-up', e);
    }
    await sendEmailVerification(user, authContinueUrl());
  }, []);

  const completeProfile = useCallback(async (f: ProfileFields) => {
    const u = auth.currentUser;
    if (!u) throw new Error('Not signed in');
    await createProfile(u.uid, f);
  }, []);

  const saveProfile = useCallback(async (f: Pick<ProfileFields, 'firstName' | 'lastName' | 'photoUrl'>) => {
    const u = auth.currentUser;
    if (!u) throw new Error('Not signed in');
    await updateProfileFields(u.uid, f);
    await setAuthDisplayName(u, { displayName: fullName(f) }).catch(() => {});
  }, []);

  // Firebase only deletes a sign-in made in the last few minutes, so check before touching any data.
  const deleteAccount = useCallback(async () => {
    const u = auth.currentUser;
    if (!u) throw new Error('Not signed in');
    const fail = (code: string) => Object.assign(new Error(code), { code });
    if (!(Date.now() - Date.parse(u.metadata.lastSignInTime || '') < 4 * 60_000)) throw fail('app/recent-login');
    const mine = await listMine(u.uid);
    if (mine.some((e) => e.hostUid === u.uid && e.status !== 'done')) throw fail('app/still-hosting');
    for (const e of mine) if (e.status === 'open' && e.hostUid !== u.uid) await leaveEvent(e.id, u.uid);
    await deleteProfileData(u.uid, u.email || '');
    await deleteUser(u);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await setPersistence(auth, browserLocalPersistence);
    try {
      await signInWithPopup(auth, provider);
    } catch (e: any) {
      if (e?.code === 'auth/popup-blocked' || e?.code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(auth, provider);
      } else throw e;
    }
  }, []);

  const sendReset = useCallback(async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim(), authContinueUrl());
    } catch (e: any) {
      // Don't reveal whether an account exists for this email.
      if (e?.code !== 'auth/user-not-found') throw e;
    }
  }, []);

  const resendVerification = useCallback(async () => {
    if (auth.currentUser) await sendEmailVerification(auth.currentUser, authContinueUrl());
  }, []);

  const checkVerified = useCallback(async () => {
    const u = auth.currentUser;
    if (!u) return false;
    await u.reload();
    if (u.emailVerified) await u.getIdToken(true);
    setTick((t) => t + 1);
    return u.emailVerified;
  }, []);

  const logout = useCallback(() => signOut(auth), []);

  return (
    <AuthContext.Provider
      value={{
        fbUser,
        authReady,
        signIn,
        signUp,
        completeProfile,
        saveProfile,
        signInWithGoogle,
        sendReset,
        resendVerification,
        redirectError,
        profile,
        deleteAccount,
        checkVerified,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/** The Firebase user and sign-in actions. */
export function useFirebaseUser() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useFirebaseUser must be used inside AuthProvider');
  return ctx;
}

/** Which gate the user is at, and their session once ready. */
export function useAuth() {
  const ctx = useFirebaseUser();
  const { fbUser, authReady, profile } = ctx;

  const status: AuthStatus = !authReady
    ? 'loading'
    : !fbUser || fbUser.isAnonymous
      ? 'signedOut'
      : !fbUser.emailVerified
        ? 'unverified'
        : profile === 'error'
          ? 'error'
          : profile === undefined
            ? 'loading'
            : !profile
              ? 'needsProfile'
              : 'ready';

  const session = useMemo<Session | null>(
    () =>
      status === 'ready' && fbUser && profile && profile !== 'error' ? { uid: fbUser.uid, email: fbUser.email || '', profile } : null,
    [status, fbUser, profile],
  );

  return { ...ctx, status, session };
}

/** Friendly text for Firebase Auth error codes. */
export function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-login-credentials':
      return 'Email or password is incorrect.';
    case 'auth/invalid-email':
      return "That doesn't look like a valid email address.";
    case 'auth/email-already-in-use':
      return 'An account with that email already exists. Sign in instead, or reset your password.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'Choose a stronger password (at least 8 characters).';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a few minutes and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return '';
    case 'auth/account-exists-with-different-credential':
      return 'This email is already registered with a password. Sign in with your password first.';
    case 'auth/network-request-failed':
      return "Couldn't reach the server. Check your connection and try again.";
    case 'auth/operation-not-allowed':
      return 'This sign-in method isn’t turned on yet. Ask the admin to enable it in Firebase.';
    case 'auth/unauthorized-domain':
      return 'Sign-in isn’t allowed from this address yet. Ask the admin to add it in Firebase.';
    case 'app/recent-login':
    case 'auth/requires-recent-login':
      return 'For your security, sign out and sign back in, then delete your account within a few minutes.';
    case 'app/still-hosting':
      return "You're hosting tournaments that aren't final yet. Finish or delete them first.";
    case 'app/username-taken':
      return 'That username is taken. Try another.';
    case 'app/code-collision':
      return "Couldn't make a unique access code. Try creating the tournament again.";
    case 'app/bad-code':
      return "That code doesn't match a tournament. Check it and try again.";
    case 'app/join-closed':
      return "You can't join that tournament: it's full or final, or you're already in it.";
    case 'app/course-lookup':
      return "Couldn't reach the course database. Try again, or enter the scorecard yourself.";
    case 'permission-denied':
      return "You don't have permission to do that.";
    case 'auth/quota-exceeded':
      return "We've hit today's email limit. Try again tomorrow, or sign in with Google.";
    default:
      console.error('[auth]', e);
      return `Something went wrong${code ? ` (${code.replace('auth/', '')})` : ''}. Please try again.`;
  }
}
