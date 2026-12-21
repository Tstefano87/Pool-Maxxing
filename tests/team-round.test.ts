// A full best ball (team stroke play) round by 8 golfers, through the real security rules on the
// Firestore emulator: host, joins, teams with scorers, live scoring, the leaderboard, final.
// Runs with `npm run test:rules`.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { arrayUnion, collection, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { sharedCards, teamBoard, teamMatches } from '../src/scoreboard/formats';
import type { Card, Course, Group } from '../src/scoreboard/scoring';

let env: RulesTestEnvironment;
const user = (uid: string) => env.authenticatedContext(uid, { email: uid + '@x.test', email_verified: true }).firestore();

const par = [4, 4, 3, 5, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 5, 4];
const course: Course = { name: 'Test Links', city: 'Town', tee: 'White', rating: 71.2, slope: 128, par, hcp: [1, 11, 17, 5, 9, 3, 15, 7, 13, 2, 12, 18, 6, 10, 4, 16, 8, 14], yards: null, sourceId: null };
const golfers = ['ann', 'bob', 'cy', 'dee', 'eve', 'finn', 'gus', 'hal'];
const index: Record<string, number> = { ann: 4.2, bob: 12.8, cy: 18.5, dee: 9.1, eve: 6.7, finn: 15.3, gus: 22.0, hal: 1.9 };
let seed = 11;
const rnd = () => ((seed = (seed * 9301 + 49297) % 233280), seed / 233280);
/** Each golfer's 18 scores, roughly by handicap. */
const strokes: Record<string, number[]> = Object.fromEntries(golfers.map((u) => [u, par.map((p) => Math.max(2, p + Math.round(rnd() * (index[u] / 9 + 1.2) - 0.4)))]));
const card = (by: string, u: string, holes: number) => ({ index: index[u], strokes: strokes[u].map((s, i) => (i < holes ? s : 0)), updatedBy: by, updatedAt: serverTimestamp() });

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-team-round', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  await env.clearFirestore();
});
afterAll(() => env.cleanup());

describe('a best ball round with 8 golfers', () => {
  const ev = (uid: string) => doc(user(uid), 'events/round');
  const teams: Group[] = [
    { id: 'g1', name: 'Team Birdie', teeTime: '8:00', uids: ['ann', 'bob', 'cy', 'dee'], scorerUid: 'ann' },
    { id: 'g2', name: 'Team Eagle', teeTime: '8:10', uids: ['eve', 'finn', 'gus', 'hal'], scorerUid: 'eve' },
  ];

  it('the host creates it and 7 golfers join; a 9th is turned away', async () => {
    await assertSucceeds(setDoc(ev('ann'), {
      name: 'Saturday team stroke play', hostUid: 'ann', visibility: 'public', accessCode: null, maxPlayers: 8,
      startsAt: Timestamp.now(), format: 'bestball', handicaps: true, course, memberUids: ['ann'], groups: [], scorers: {},
      opts: { best: 2, h2h: true, carry: true }, ryder: null, shared: {}, status: 'open', createdAt: serverTimestamp(),
    }));
    for (const u of golfers.slice(1)) await assertSucceeds(updateDoc(ev(u), { memberUids: arrayUnion(u) }));
    await assertFails(updateDoc(ev('ivy'), { memberUids: arrayUnion('ivy') }));
    expect((await getDoc(ev('ann'))).data()!.memberUids).toEqual(golfers);
  });

  it('nobody scores before the host starts the round', async () => {
    await assertFails(setDoc(doc(user('bob'), 'events/round/cards/bob'), card('bob', 'bob', 1)));
  });

  it('the host makes two teams of four with a scorer each, then starts the round', async () => {
    await assertFails(updateDoc(ev('bob'), { status: 'live' }));
    const scorers = Object.fromEntries(teams.flatMap((g) => g.uids.filter((u) => u !== g.scorerUid).map((u) => [u, g.scorerUid])));
    await assertSucceeds(updateDoc(ev('ann'), { groups: teams, scorers, shared: sharedCards('bestball', teams, null), status: 'live' }));
  });

  it('Team Birdie keeps their own cards; Team Eagle’s scorer keeps everyone’s', async () => {
    for (const u of teams[0].uids) await assertSucceeds(setDoc(doc(user(u), 'events/round/cards/' + u), card(u, u, 18)));
    await assertSucceeds(setDoc(doc(user('eve'), 'events/round/cards/eve'), card('eve', 'eve', 18)));
    for (const u of ['finn', 'gus', 'hal']) {
      await assertSucceeds(setDoc(doc(user(u), 'events/round/cards/' + u), { ...card(u, u, 0), strokes: Array(18).fill(0) })); // handicap first
      await assertSucceeds(setDoc(doc(user('eve'), 'events/round/cards/' + u), card('eve', u, 18)));
    }
    await assertFails(setDoc(doc(user('eve'), 'events/round/cards/gus'), { ...card('eve', 'gus', 18), index: 30 })); // scorers can't change a handicap
    await assertFails(setDoc(doc(user('bob'), 'events/round/cards/finn'), card('bob', 'finn', 18))); // other team
    await assertFails(setDoc(doc(user('zed'), 'events/round/cards/zed'), card('zed', 'ann', 18))); // not playing
  });

  it('anyone signed in watches the leaderboard, and it adds up', async () => {
    const snap = await getDocs(collection(user('zed'), 'events/round/cards'));
    const cards: Record<string, Card> = Object.fromEntries(snap.docs.map((d) => [d.id, { uid: d.id, index: d.data().index, strokes: d.data().strokes }]));
    expect(Object.keys(cards).sort()).toEqual([...golfers].sort());

    // Gross check, worked out separately: the best 2 scores on each hole against double par.
    const gross = teamBoard('bestball', teams, cards, course, false, 2);
    for (const g of teams) {
      const total = par.reduce((t, _, i) => t + g.uids.map((u) => strokes[u][i]).sort((a, b) => a - b).slice(0, 2).reduce((x, y) => x + y, 0), 0);
      expect(gross.find((r) => r.id === g.id)).toMatchObject({ thru: 18, total, toPar: total - 144 });
    }

    const net = teamBoard('bestball', teams, cards, course, true, 2);
    const [m] = teamMatches('bestball', teams, cards, course, true, 2);
    expect(net.every((r) => r.thru === 18)).toBe(true);
    expect(m.done).toBe(true);
    console.log(
      '\nBest ball, best 2 of 4 count, 85% handicaps — ' + course.name + ' (par 72, so 144 for two balls)\n' +
        net.map((r) => `  ${r.pos.padEnd(3)} ${r.name.padEnd(12)} net ${r.total} (${r.toPar > 0 ? '+' : ''}${r.toPar})   gross ${gross.find((x) => x.id === r.id)!.total}   ${r.uids.join(', ')}`).join('\n') +
        `\n  Head to head: ${m.up > 0 ? m.a.name : m.up < 0 ? m.b.name : 'Halved'} ${m.up ? m.label : ''}\n` +
        golfers.map((u) => `  ${u.padEnd(5)} index ${String(index[u]).padStart(4)}  ${strokes[u].join(' ')}  = ${strokes[u].reduce((a, b) => a + b, 0)}`).join('\n'),
    );
  });

  it('once final, only the host can change a card', async () => {
    await assertSucceeds(updateDoc(ev('ann'), { status: 'done' }));
    await assertFails(setDoc(doc(user('bob'), 'events/round/cards/bob'), card('bob', 'bob', 17)));
    await assertSucceeds(setDoc(doc(user('ann'), 'events/round/cards/bob'), card('ann', 'bob', 18)));
  });
});
