import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

const endpoint = /^(127\.0\.0\.1|localhost):(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
assert(endpoint, 'A loopback Firestore emulator is required');
const rulesFile = process.env.BLOKZA_FIRESTORE_RULES ?? 'firestore.rules';
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-blokza-isolated',
    firestore: { host: endpoint[1], port: Number(endpoint[2]), rules: await readFile(rulesFile, 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'leaderboard/archive-score'), {
      name: 'Archive', score: 2000, blocksPlaced: 20, timestamp: serverTimestamp(),
    });
    await setDoc(doc(db, 'users/owner'), { name: 'Owner', xp: 40, blocksPlaced: 4 });
  });
});

after(async () => { await env?.cleanup(); });

test('anonymous players can view the existing global archive', async () => {
  const snapshot = await assertSucceeds(getDocs(collection(env.unauthenticatedContext().firestore(), 'leaderboard')));
  assert.equal(snapshot.docs[0].data().score, 2000);
});

for (const [label, uid] of [['anonymous', null], ['signed-in', 'owner']]) {
  test(label + ' players cannot create, update or delete global scores', async () => {
    const db = (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
    await assertFails(setDoc(doc(db, 'leaderboard/new-'+label), {
      name: 'Archive', score: 2500, blocksPlaced: 25, timestamp: serverTimestamp(),
    }));
    await assertFails(updateDoc(doc(db, 'leaderboard/archive-score'), { score: 2500, timestamp: serverTimestamp() }));
    await assertFails(deleteDoc(doc(db, 'leaderboard/archive-score')));
  });
}

test('the account owner can read and update existing progress', async () => {
  const db = env.authenticatedContext('owner').firestore();
  const own = doc(db, 'users/owner');
  assert.equal((await assertSucceeds(getDoc(own))).data().xp, 40);
  await assertSucceeds(updateDoc(own, { xp: 50, blocksPlaced: 5 }));
  await assertFails(updateDoc(own, { xp: -1 }));
  await assertFails(deleteDoc(own));
});

test('a new account can create its own valid progress', async () => {
  const db = env.authenticatedContext('new-owner').firestore();
  await assertSucceeds(setDoc(doc(db, 'users/new-owner'), { name: 'New Owner', xp: 0, blocksPlaced: 0 }));
});

test('progress is private to the account owner', async () => {
  for (const ctx of [env.unauthenticatedContext(), env.authenticatedContext('other')]) {
    const item = doc(ctx.firestore(), 'users/owner');
    await assertFails(getDoc(item));
    await assertFails(updateDoc(item, { xp: 999 }));
  }
});
