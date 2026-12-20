// Security rules checks against the Firestore emulator: `npm run test:rules`.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

let env: RulesTestEnvironment;
const user = (uid: string, email = uid + '@x.test') => env.authenticatedContext(uid, { email, email_verified: true }).firestore();
const seed = (fn: (db: any) => Promise<unknown>) => env.withSecurityRulesDisabled((c) => fn(c.firestore()) as Promise<void>);

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-pool-maxxing', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

describe('profiles', () => {
  beforeEach(() => seed((db) => setDoc(doc(db, 'profiles/bob'), { uid: 'bob', firstName: 'Bob', lastName: '', username: 'bob', photoUrl: null })));

  it('can be read one at a time, never listed', async () => {
    await assertSucceeds(getDoc(doc(user('ann'), 'profiles/bob')));
    await assertFails(getDocs(collection(user('ann'), 'profiles')));
  });

  it('are created with a username claim and without an email', async () => {
    const db = user('ann');
    const make = (extra: object) => {
      const b = writeBatch(db);
      b.set(doc(db, 'usernames/ann'), { uid: 'ann' });
      b.set(doc(db, 'profiles/ann'), { uid: 'ann', firstName: 'Ann', lastName: 'Lee', username: 'ann', photoUrl: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra });
      return b.commit();
    };
    await assertFails(make({ email: 'ann@x.test' }));
    await assertFails(make({ handicapIndex: 99 }));
    await assertSucceeds(make({ handicapIndex: 12.4 }));
  });
});

describe('emailUids', () => {
  it('each account writes only its own email', async () => {
    await assertSucceeds(setDoc(doc(user('ann'), 'emailUids/ann@x.test'), { uid: 'ann' }));
    await assertFails(setDoc(doc(user('ann'), 'emailUids/bob@x.test'), { uid: 'ann' }));
    await assertFails(setDoc(doc(user('ann'), 'emailUids/ann@x.test'), { uid: 'bob' }));
  });
  it('can be looked up, not listed', async () => {
    await seed((db) => setDoc(doc(db, 'emailUids/bob@x.test'), { uid: 'bob' }));
    await assertSucceeds(getDoc(doc(user('ann'), 'emailUids/bob@x.test')));
    await assertFails(getDocs(collection(user('ann'), 'emailUids')));
  });
});

describe('deleting an account', () => {
  beforeEach(() =>
    seed(async (db) => {
      await setDoc(doc(db, 'profiles/ann'), { uid: 'ann', firstName: 'Ann', lastName: '', username: 'ann', photoUrl: null });
      await setDoc(doc(db, 'usernames/ann'), { uid: 'ann' });
      await setDoc(doc(db, 'emailUids/ann@x.test'), { uid: 'ann' });
    }),
  );
  it('only the owner removes their profile, username and email link', async () => {
    for (const path of ['profiles/ann', 'usernames/ann', 'emailUids/ann@x.test']) await assertFails(deleteDoc(doc(user('eve'), path)));
    const db = user('ann');
    const b = writeBatch(db);
    for (const path of ['profiles/ann', 'usernames/ann', 'emailUids/ann@x.test']) b.delete(doc(db, path));
    await assertSucceeds(b.commit());
  });
});

const course = { name: 'Muni', city: 'Town', tee: 'White', rating: 70, slope: 120, par: Array(9).fill(4), hcp: [1, 2, 3, 4, 5, 6, 7, 8, 9], yards: null, sourceId: null };
const eventData = (extra: object = {}) => ({
  name: 'Club champs', hostUid: 'ann', visibility: 'public', accessCode: null, maxPlayers: 3,
  startsAt: Timestamp.now(), format: 'stroke', handicaps: true, course,
  memberUids: ['ann'], groups: [], scorers: {}, status: 'open', createdAt: serverTimestamp(), ...extra,
});
const strokes = (n = 0) => [n, 0, 0, 0, 0, 0, 0, 0, 0];
const card = (by: string, extra: object = {}) => ({ index: 10, strokes: strokes(4), updatedBy: by, updatedAt: serverTimestamp(), ...extra });

describe('creating tournaments', () => {
  it('anyone verified hosts, with a valid course and a scorecard of 9 or 18 holes', async () => {
    await assertSucceeds(setDoc(doc(user('ann'), 'events/e1'), eventData()));
    await assertSucceeds(setDoc(doc(user('ann'), 'events/e2'), eventData({ memberUids: [] })));
    await assertFails(setDoc(doc(user('ann'), 'events/e3'), eventData({ hostUid: 'bob' })));
    await assertFails(setDoc(doc(user('ann'), 'events/e4'), eventData({ memberUids: ['ann', 'bob'] })));
    await assertFails(setDoc(doc(user('ann'), 'events/e5'), eventData({ course: { ...course, par: Array(12).fill(4) } })));
    await assertFails(setDoc(doc(user('ann'), 'events/e6'), eventData({ maxPlayers: 500 })));
    await assertFails(setDoc(doc(user('ann'), 'events/e8'), eventData({ format: 'skins', maxPlayers: 5 })));
    await assertSucceeds(setDoc(doc(user('ann'), 'events/e9'), eventData({ format: 'skins', maxPlayers: 4, opts: { best: 1, h2h: false, carry: true } })));
    await assertFails(setDoc(doc(user('ann'), 'events/e10'), eventData({ format: 'scramble', shared: { 't-g1': ['ann'] } }))); // shared cards come from groups, later
    await assertFails(setDoc(doc(env.authenticatedContext('eve', { email: 'eve@x.test', email_verified: false }).firestore(), 'events/e7'), eventData({ hostUid: 'eve', memberUids: [] })));
  });
  it('a private one claims its access code in the same write', async () => {
    const db = user('ann');
    const make = (id: string, code: string, claim: boolean) => {
      const b = writeBatch(db);
      b.set(doc(db, 'events/' + id), eventData({ visibility: 'private', accessCode: code }));
      if (claim) b.set(doc(db, 'eventCodes/' + code), { eventId: id });
      return b.commit();
    };
    await assertFails(make('p1', 'ABCDEFGH', false));
    await assertSucceeds(make('p1', 'ABCDEFGH', true));
    await assertFails(make('p2', 'ABCDEFGH', true)); // taken
  });
});

describe('tournament access', () => {
  beforeEach(() =>
    seed(async (db) => {
      await setDoc(doc(db, 'events/pub'), eventData({ createdAt: Timestamp.now() }));
      await setDoc(doc(db, 'events/priv'), eventData({ visibility: 'private', accessCode: 'ABCDEFGH', createdAt: Timestamp.now() }));
      await setDoc(doc(db, 'eventCodes/ABCDEFGH'), { eventId: 'priv' });
    }),
  );
  it('public ones are open to everyone; private ones only to players', async () => {
    await assertSucceeds(getDoc(doc(user('bob'), 'events/pub')));
    await assertSucceeds(getDocs(query(collection(user('bob'), 'events'), where('visibility', '==', 'public'))));
    await assertFails(getDoc(doc(user('bob'), 'events/priv')));
    await assertSucceeds(getDoc(doc(user('ann'), 'events/priv')));
    await assertFails(getDocs(collection(user('bob'), 'eventCodes')));
  });
  it('people join themselves while there is room; private ones need the code', async () => {
    await assertFails(updateDoc(doc(user('bob'), 'events/pub'), { memberUids: ['ann', 'cy'] }));
    await assertSucceeds(updateDoc(doc(user('bob'), 'events/pub'), { memberUids: ['ann', 'bob'] }));
    await assertSucceeds(updateDoc(doc(user('cy'), 'events/pub'), { memberUids: ['ann', 'bob', 'cy'] }));
    await assertFails(updateDoc(doc(user('dee'), 'events/pub'), { memberUids: ['ann', 'bob', 'cy', 'dee'] })); // full
    await assertFails(updateDoc(doc(user('bob'), 'events/priv'), { memberUids: ['ann', 'bob'], lastJoin: { uid: 'bob', code: 'WRONGONE' } }));
    await assertSucceeds(updateDoc(doc(user('bob'), 'events/priv'), { memberUids: ['ann', 'bob'], lastJoin: { uid: 'bob', code: 'ABCDEFGH' } }));
  });
  it('only the host changes settings, and never who hosts it or who can see it', async () => {
    await assertFails(updateDoc(doc(user('bob'), 'events/pub'), { status: 'live' }));
    await assertSucceeds(updateDoc(doc(user('ann'), 'events/pub'), { status: 'live', name: 'Club championship' }));
    await assertFails(updateDoc(doc(user('ann'), 'events/pub'), { visibility: 'private' }));
    await assertFails(updateDoc(doc(user('ann'), 'events/pub'), { hostUid: 'bob' }));
  });
});

describe('scorecards', () => {
  beforeEach(() =>
    seed(async (db) => {
      await setDoc(doc(db, 'events/e'), eventData({ memberUids: ['ann', 'bob', 'cy'], scorers: { bob: 'cy' }, status: 'live', createdAt: Timestamp.now() }));
      await setDoc(doc(db, 'events/e/cards/bob'), card('bob', { updatedAt: Timestamp.now() }));
    }),
  );
  it('golfers keep their own card; the group scorer keeps theirs but not their handicap', async () => {
    await assertSucceeds(setDoc(doc(user('bob'), 'events/e/cards/bob'), card('bob')));
    await assertFails(setDoc(doc(user('ann'), 'events/e/cards/cy'), card('cy'))); // ann is the host, but the writer must be named
    await assertFails(setDoc(doc(user('bob'), 'events/e/cards/cy'), card('bob')));
    await assertSucceeds(setDoc(doc(user('cy'), 'events/e/cards/bob'), card('cy', { strokes: strokes(5) })));
    await assertFails(setDoc(doc(user('cy'), 'events/e/cards/bob'), card('cy', { index: 2 })));
    await assertFails(setDoc(doc(user('bob'), 'events/e/cards/bob'), card('bob', { strokes: [4, 4] })));
    await assertFails(setDoc(doc(user('dee'), 'events/e/cards/dee'), card('dee')));
  });
  it('the host edits any card, even after the round; players only while it is live', async () => {
    await seed((db) => updateDoc(doc(db, 'events/e'), { status: 'done' }));
    await assertFails(setDoc(doc(user('bob'), 'events/e/cards/bob'), card('bob')));
    await assertSucceeds(setDoc(doc(user('ann'), 'events/e/cards/bob'), card('ann', { strokes: strokes(3) })));
  });
  it('a shared card (scramble team, Ryder Cup ball) is kept by the golfers listed for it, without a handicap', async () => {
    await seed((db) => updateDoc(doc(db, 'events/e'), { format: 'scramble', shared: { 't-g1': ['bob', 'cy'] } }));
    const team = (by: string, extra: object = {}) => card(by, { index: null, ...extra });
    await assertSucceeds(setDoc(doc(user('bob'), 'events/e/cards/t-g1'), team('bob')));
    await assertSucceeds(setDoc(doc(user('cy'), 'events/e/cards/t-g1'), team('cy', { strokes: strokes(3) })));
    await assertFails(setDoc(doc(user('cy'), 'events/e/cards/t-g1'), team('cy', { index: 5 })));
    await assertFails(setDoc(doc(user('zed'), 'events/e/cards/t-g1'), team('zed')));
    await assertFails(setDoc(doc(user('bob'), 'events/e/cards/t-g2'), team('bob')));
    await seed((db) => updateDoc(doc(db, 'events/e'), { status: 'done' }));
    await assertFails(setDoc(doc(user('bob'), 'events/e/cards/t-g1'), team('bob')));
    await assertSucceeds(setDoc(doc(user('ann'), 'events/e/cards/t-g1'), team('ann')));
  });
  it('anyone who can see the tournament watches the scores', async () => {
    await assertSucceeds(getDocs(collection(user('zed'), 'events/e/cards')));
  });
});

describe('TV codes', () => {
  const tv = (uid: string) => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore();
  const giveCode = (db: any, code: string, old?: string, eventId = 'priv') => {
    const b = writeBatch(db);
    b.update(doc(db, 'events/' + eventId), { screenCode: code });
    b.set(doc(db, 'screens/' + code), { eventId });
    if (old) b.delete(doc(db, 'screens/' + old));
    return b.commit();
  };
  const watch = (uid: string, code: string) => setDoc(doc(tv(uid), `screens/${code}/viewers/${uid}`), { at: serverTimestamp() });
  beforeEach(() =>
    seed(async (db) => {
      await setDoc(doc(db, 'events/priv'), eventData({ visibility: 'private', accessCode: 'ABCDEFGH', memberUids: ['ann', 'bob'], createdAt: Timestamp.now() }));
      await setDoc(doc(db, 'events/other'), eventData({ createdAt: Timestamp.now() }));
      await setDoc(doc(db, 'events/priv/cards/bob'), card('bob', { updatedAt: Timestamp.now() }));
      await setDoc(doc(db, 'profiles/bob'), { uid: 'bob', firstName: 'Bob', lastName: '', username: 'bob', photoUrl: null });
    }),
  );

  it('only the host makes one, claiming it in the same write', async () => {
    await assertFails(giveCode(user('bob'), 'TVCDE'));
    await assertFails(setDoc(doc(user('ann'), 'screens/TVCDE'), { eventId: 'priv' })); // the tournament must point at it
    await assertFails(giveCode(user('ann'), 'TVCD1')); // letters only
    await assertSucceeds(giveCode(user('ann'), 'TVCDE'));
    await assertFails(giveCode(user('ann'), 'TVCDE', undefined, 'other')); // taken
    await assertFails(setDoc(doc(user('ann'), 'events/new'), eventData({ screenCode: 'QWERT' })));
  });

  it('a TV with the code sees that leaderboard and nothing else', async () => {
    await giveCode(user('ann'), 'TVCDE');
    const db = tv('tv1');
    await assertFails(getDoc(doc(db, 'events/priv')));
    await assertFails(getDocs(collection(db, 'events/priv/cards')));
    await assertFails(watch('tv1', 'WRONG'));
    await assertFails(setDoc(doc(db, 'screens/TVCDE/viewers/tv2'), { at: serverTimestamp() })); // only itself
    await assertSucceeds(watch('tv1', 'TVCDE'));
    await assertSucceeds(watch('tv1', 'TVCDE')); // again, after a reload
    await assertSucceeds(getDoc(doc(db, 'events/priv')));
    await assertSucceeds(getDocs(collection(db, 'events/priv/cards')));
    await assertSucceeds(getDoc(doc(db, 'profiles/bob')));
    await assertFails(getDocs(collection(db, 'screens')));
    await assertFails(getDoc(doc(db, 'events/other'))); // public tournaments still need an account
    await assertFails(setDoc(doc(db, 'events/priv/cards/bob'), card('tv1')));
    await assertFails(updateDoc(doc(db, 'events/priv'), { memberUids: ['ann', 'bob', 'tv1'], lastJoin: { uid: 'tv1', code: 'ABCDEFGH' } }));
  });

  it('a new code cuts off TVs on the old one', async () => {
    await giveCode(user('ann'), 'TVCDE');
    await watch('tv1', 'TVCDE');
    await assertSucceeds(getDoc(doc(tv('tv1'), 'events/priv')));
    await assertSucceeds(giveCode(user('ann'), 'NEWCD', 'TVCDE'));
    await assertFails(getDoc(doc(tv('tv1'), 'events/priv')));
    await assertFails(watch('tv1', 'TVCDE'));
    await assertSucceeds(watch('tv1', 'NEWCD'));
    await assertSucceeds(getDoc(doc(tv('tv1'), 'events/priv')));
  });
});
