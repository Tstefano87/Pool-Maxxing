// Copies the top 500 of the Official World Golf Ranking into Firestore rankings/owgr, which the
// draft room uses to sort golfers and make auto picks. OWGR doesn't allow browser requests, so the
// weekly "Update world rankings" GitHub Action runs this with the deploy service account.
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

const url = 'https://apiweb.owgr.com/api/owgr/rankings/getRankings?regionId=0&pageSize=500&pageNumber=1&countryId=0&sortString=Rank+ASC';
const res = await fetch(url);
if (!res.ok) throw new Error('OWGR answered ' + res.status);
const { rankingsList = [] } = await res.json();
// OWGR tags a few names with a birth month to tell namesakes apart, e.g. "Daniel Brown(Oct1994)".
const names = rankingsList
  .sort((a, b) => a.rank - b.rank)
  .map((r) => String(r.player?.fullName ?? '').replace(/\s*\(.*?\)\s*$/, '').trim())
  .filter(Boolean);
if (names.length < 100) throw new Error('OWGR returned only ' + names.length + ' golfers; keeping last week’s list');

initializeApp({ credential: applicationDefault(), projectId: 'pool-maxxing' });
await getFirestore().doc('rankings/owgr').set({ source: 'OWGR', names: names.join('\n'), updated: FieldValue.serverTimestamp() });
console.log('Saved ' + names.length + ' ranked golfers. No. 1: ' + names[0]);
