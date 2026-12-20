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
import { auth } from '../lib/firebase';
import { authContinueUrl } from '../lib/hosts';
import { usePool } from './usePool';
import { teamForEmail } from '../domain/members';
import { fullName, type Profile, type ProfileFields } from '../domain/profile';
import { createProfile, deleteProfileData, isUsernameAvailable, updateProfileFields } from '../lib/profiles';
import { hostedActiveCount, leavePool, listMyPools } from '../lib/pools';

// Firebase Authentication replaces the legacy "pick your name + access code" login.
// An account maps to a pool player through the email saved on that player.
//
// Gates, in order:
//   signedOut  → no Firebase user
//   unverified → email/password account whose email link hasn't been clicked yet
//   needsProfile → no profile yet (Google sign-ins, and accounts made before profiles existed)
//   ready      → session available
//   error      → signed in and verified, but the pool data couldn't be read
//
// Being in a pool isn't a gate: a ready account with no pools lands on the Pools page to
// create or join one. session.user is your team name in the selected pool (null if none).

export type AuthStatus = 'loading' | 'signedOut' | 'unverified' | 'needsProfile' | 'ready' | 'error';
export type Session = { uid: string; email: string; user: string | null; isAdmin: boolean; profile: Profile };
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
    if ((await hostedActiveCount(u.uid)) > 0) throw fail('app/still-hosting');
    for (const p of await listMyPools(u.uid)) if (p.status === 'open' && p.hostUid !== u.uid) await leavePool(p.id, u.uid);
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
        deleteAccount,
        checkVerified,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/** The Firebase user and sign-in actions (usable outside PoolProvider). */
export function useFirebaseUser() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useFirebaseUser must be used inside AuthProvider');
  return ctx;
}

/** Sign-in state combined with the pool: which gate the user is at, and their session. */
export function useAuth() {
  const ctx = useFirebaseUser();
  const { pool, loaded, status: poolStatus, error, profiles, classicAdmin } = usePool();
  const { fbUser, authReady } = ctx;
  const team = fbUser && loaded ? teamForEmail(pool.S, fbUser.email) : null;
  const profile = fbUser && profiles ? profiles.find((p) => p.uid === fbUser.uid) : undefined;

  const status: AuthStatus = !authReady
    ? 'loading'
    : !fbUser
      ? 'signedOut'
      : !fbUser.emailVerified
        ? 'unverified'
        : poolStatus === 'error'
          ? 'error'
          : !loaded || !profiles
            ? 'loading'
            : !profile
              ? 'needsProfile'
              : 'ready';

  const session = useMemo<Session | null>(
    () =>
      status === 'ready' && fbUser && profile
        ? { uid: fbUser.uid, email: fbUser.email || '', user: team, isAdmin: classicAdmin, profile }
        : null,
    [status, fbUser, team, classicAdmin, profile],
  );

  return { ...ctx, status, session, dataError: error };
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
      return "You're still hosting pools. Delete or close them on the Pools page first.";
    case 'app/no-final-scores':
      return 'Couldn’t load the final scores from ESPN, so the pool wasn’t closed. Try again in a minute.';
    case 'app/username-taken':
      return 'That username is taken. Try another.';
    case 'app/host-limit':
      return "You're already hosting 5 pools. Close or delete one to host another.";
    case 'app/code-collision':
      return "Couldn't make a unique access code. Try creating the pool again.";
    case 'app/bad-code':
      return "That code doesn't match a pool. Check it and try again.";
    case 'app/golfer-taken':
      return 'Someone just drafted that golfer. Pick another.';
    case 'app/pick-moved':
      return 'Someone picked first. It is the next team’s turn now.';
    case 'app/wild-card':
      return 'That golfer breaks the wild-card rule: each team drafts exactly one wild card, and a team without one must use its last pick on one.';
    case 'app/draft-over':
      return 'The draft is over.';
    case 'app/no-draft':
      return "The draft hasn't started yet.";
    case 'app/join-closed':
      return "You can't join that pool: you're already in it, or joining has closed.";
    case 'permission-denied':
      return "You don't have permission to do that.";
    case 'auth/quota-exceeded':
      return "We've hit today's email limit. Try again tomorrow, or sign in with Google.";
    default:
      console.error('[auth]', e);
      return `Something went wrong${code ? ` (${code.replace('auth/', '')})` : ''}. Please try again.`;
  }
}
