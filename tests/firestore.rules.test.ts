// Security rules checks against the Firestore emulator: `npm run test:rules`.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

let env: RulesTestEnvironment;
const HOUR = 3600_000;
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
    await assertSucceeds(make({}));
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

describe('classic pool', () => {
  beforeEach(() =>
    seed(async (db) => {
      await setDoc(doc(db, 'golfpool/state'), { users: {} });
      await setDoc(doc(db, 'classicMembers/ann@x.test'), {});
      await setDoc(doc(db, 'admins/boss@x.test'), {});
    }),
  );
  it('only members and admins can read it; only admins write', async () => {
    await assertSucceeds(getDoc(doc(user('ann'), 'golfpool/state')));
    await assertFails(getDoc(doc(user('eve'), 'golfpool/state')));
    await assertSucceeds(getDoc(doc(user('boss'), 'golfpool/state')));
    await assertFails(updateDoc(doc(user('ann'), 'golfpool/state'), { x: 1 }));
    await assertSucceeds(updateDoc(doc(user('boss'), 'golfpool/state'), { x: 1 }));
  });
  it('unverified accounts are shut out', async () => {
    const db = env.authenticatedContext('ann', { email: 'ann@x.test', email_verified: false }).firestore();
    await assertFails(getDoc(doc(db, 'golfpool/state')));
  });
});

describe('tournaments', () => {
  it('anyone verified lists them; only admins edit', async () => {
    await seed((db) => setDoc(doc(db, 'admins/boss@x.test'), {}));
    await assertSucceeds(getDocs(collection(user('ann'), 'tournaments')));
    await assertFails(setDoc(doc(user('ann'), 'tournaments/t1'), { name: 'Fake Open' }));
    await assertSucceeds(setDoc(doc(user('boss'), 'tournaments/t1'), { name: 'Masters Tournament', espnId: '401916383' }));
  });
});

describe('pools', () => {
  const draftAt = () => new Date(Date.now() + 48 * HOUR);
  const publicPool = (uid: string, extra: object = {}) => {
    const d = draftAt();
    return {
      name: 'Crew', hostUid: uid, eventId: 'e', eventName: 'Event', eventStart: '2027-04-08',
      eventStartsAt: Timestamp.fromMillis(d.getTime() + 24 * HOUR), eventEndsAt: Timestamp.fromMillis(d.getTime() + 120 * HOUR),
      draftAt: Timestamp.fromDate(d), joinClosesAt: Timestamp.fromMillis(d.getTime() - HOUR),
      draftType: 'snake', draftOrder: 'random', scoring: { mode: 'stroke', teamSize: 2 },
      visibility: 'public', accessCode: null, memberUids: [uid], status: 'open', createdAt: serverTimestamp(), ...extra,
    };
  };
  const create = (uid: string, id: string, active: number, extra: object = {}) => {
    const db = user(uid);
    const b = writeBatch(db);
    b.set(doc(db, 'pools', id), publicPool(uid, extra));
    b.set(doc(db, 'hosts', uid), { active }, { merge: true });
    return b.commit();
  };

  it('a host can run at most 5 at once', async () => {
    for (let i = 1; i <= 5; i++) await assertSucceeds(create('ann', 'p' + i, i));
    await assertFails(create('ann', 'p6', 6));
  });

  it('accepts only known wild-card kinds', async () => {
    await assertFails(create('ann', 'p1', 1, { wildCard: 'lefties' }));
    await assertSucceeds(create('ann', 'p1', 1, { wildCard: 'international' }));
  });

  it('rejects a buy-in over $10,000', async () => {
    await assertFails(create('ann', 'p1', 1, { buyIn: 10_001 }));
    await assertSucceeds(create('ann', 'p1', 1, { buyIn: 20 }));
  });

  it('lets people join a public pool only before joining closes', async () => {
    await assertSucceeds(create('ann', 'p1', 1));
    await assertSucceeds(updateDoc(doc(user('bob'), 'pools/p1'), { memberUids: ['ann', 'bob'] }));
    await assertFails(updateDoc(doc(user('cat'), 'pools/p1'), { memberUids: ['ann', 'bob', 'dan'] }));
    await seed((db) => updateDoc(doc(db, 'pools/p1'), { joinClosesAt: Timestamp.fromMillis(Date.now() - 1000) }));
    await assertFails(updateDoc(doc(user('cat'), 'pools/p1'), { memberUids: ['ann', 'bob', 'cat'] }));
  });
});

describe('pool history', () => {
  const record = (extra: object = {}) => ({
    poolId: 'p1', name: 'Crew', eventId: 'e1', eventName: 'Masters', eventStart: '2027-04-08', hostUid: 'h',
    memberUids: ['h', 'm'], mode: 'stroke', buyIn: null, teams: [], closedAt: serverTimestamp(), ...extra,
  });
  beforeEach(() =>
    seed(async (db) => {
      await setDoc(doc(db, 'pools/p1'), { hostUid: 'h', memberUids: ['h', 'm'], status: 'live', eventId: 'e1', eventEndsAt: Timestamp.fromMillis(Date.now() - HOUR) });
      await setDoc(doc(db, 'hosts/h'), { active: 1 });
    }),
  );
  const close = (uid: string, extra: object = {}) => {
    const db = user(uid);
    const b = writeBatch(db);
    b.update(doc(db, 'pools/p1'), { status: 'done' });
    b.update(doc(db, 'hosts/' + uid), { active: 0, closedPool: 'p1' });
    b.set(doc(db, 'poolHistory/p1'), record(extra));
    return b.commit();
  };

  it('is saved only by the host, while closing the pool', async () => {
    await assertFails(setDoc(doc(user('h'), 'poolHistory/p1'), record()));
    await assertFails(close('h', { memberUids: ['h'] }));
    await assertSucceeds(close('h'));
    await assertFails(updateDoc(doc(user('h'), 'poolHistory/p1'), { name: 'Edited' }));
  });

  it('only the pool’s members read it', async () => {
    await close('h');
    await assertSucceeds(getDocs(query(collection(user('m'), 'poolHistory'), where('memberUids', 'array-contains', 'm'))));
    await assertFails(getDoc(doc(user('eve'), 'poolHistory/p1')));
  });
});

describe('drafts', () => {
  beforeEach(() =>
    seed(async (db) => {
      await setDoc(doc(db, 'pools/p1'), { hostUid: 'ann', memberUids: ['ann', 'bob'], status: 'drafting', draftType: 'snake', scoring: { teamSize: 2 } });
      await setDoc(doc(db, 'poolDrafts/p1'), { hostUid: 'ann', order: ['bob', 'ann'], draftType: 'snake', teamSize: 2, field: ['G1', 'G2', 'G3', 'G4'], picks: [], taken: [], status: 'live' });
    }),
  );
  const pick = (uid: string, forUid: string, golfer: string) =>
    updateDoc(doc(user(uid), 'poolDrafts/p1'), { picks: [{ uid: forUid, golfer }], taken: [golfer], status: 'live' });

  it('only whoever is on the clock (or the host) picks', async () => {
    await assertFails(pick('cat', 'bob', 'G1')); // not in the pool
    await assertFails(pick('bob', 'ann', 'G1')); // wrong slot
    await assertSucceeds(pick('bob', 'bob', 'G1'));
  });
  it('the host can pick for whoever is up, but not a golfer outside the field', async () => {
    await assertFails(pick('ann', 'bob', 'Nobody'));
    await assertSucceeds(pick('ann', 'bob', 'G2'));
  });
});

describe('draft queues, auto draft and wild cards', () => {
  const live = (picks: { uid: string; golfer: string }[], wcTaken: object, status = 'live') => ({
    picks, taken: picks.map((x) => x.golfer), wcTaken, status,
  });
  beforeEach(() =>
    seed(async (db) => {
      await setDoc(doc(db, 'pools/p2'), { hostUid: 'ann', memberUids: ['ann', 'bob', 'cy'], status: 'drafting', draftType: 'linear', scoring: { teamSize: 2 } });
      await setDoc(doc(db, 'poolDrafts/p2'), {
        hostUid: 'ann', order: ['bob', 'cy'], draftType: 'linear', teamSize: 2, field: ['G1', 'G2', 'G3', 'G4', 'G5', 'G6'],
        picks: [], taken: [], wildCards: ['G5', 'G6'], wcTaken: {}, status: 'live',
      });
    }),
  );
  const ref = (uid: string) => doc(user(uid), 'poolDrafts/p2');

  it('members pick for someone else only while that person is on auto draft', async () => {
    await assertFails(updateDoc(ref('cy'), live([{ uid: 'bob', golfer: 'G1' }], {})));
    await assertFails(setDoc(doc(user('cy'), 'poolDrafts/p2/prefs/bob'), { queue: [], auto: true }));
    await assertFails(setDoc(doc(user('eve'), 'poolDrafts/p2/prefs/eve'), { queue: [], auto: true }));
    await assertSucceeds(setDoc(doc(user('bob'), 'poolDrafts/p2/prefs/bob'), { queue: ['G1'], auto: true }));
    await assertSucceeds(getDoc(doc(user('cy'), 'poolDrafts/p2/prefs/bob')));
    await assertFails(getDoc(doc(user('eve'), 'poolDrafts/p2/prefs/bob')));
    await assertSucceeds(updateDoc(ref('cy'), live([{ uid: 'bob', golfer: 'G1' }], {})));
  });

  it('holds every team to exactly one wild card', async () => {
    await assertFails(updateDoc(ref('bob'), live([{ uid: 'bob', golfer: 'G5' }], {})));
    await assertSucceeds(updateDoc(ref('bob'), live([{ uid: 'bob', golfer: 'G5' }], { bob: true })));
    const r1 = [{ uid: 'bob', golfer: 'G5' }, { uid: 'cy', golfer: 'G1' }];
    await assertSucceeds(updateDoc(ref('cy'), live(r1, { bob: true })));
    await assertFails(updateDoc(ref('bob'), live([...r1, { uid: 'bob', golfer: 'G6' }], { bob: true })));
    await assertSucceeds(updateDoc(ref('bob'), live([...r1, { uid: 'bob', golfer: 'G2' }], { bob: true })));
    const r2 = [...r1, { uid: 'bob', golfer: 'G2' }];
    await assertFails(updateDoc(ref('cy'), live([...r2, { uid: 'cy', golfer: 'G3' }], { bob: true }, 'done')));
    await assertSucceeds(updateDoc(ref('cy'), live([...r2, { uid: 'cy', golfer: 'G6' }], { bob: true, cy: true }, 'done')));
  });

  it('rankings are read-only', async () => {
    await assertSucceeds(getDoc(doc(user('bob'), 'rankings/owgr')));
    await assertFails(setDoc(doc(user('bob'), 'rankings/owgr'), { names: 'Me' }));
  });
});
