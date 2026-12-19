import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';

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
      name: 'Archive',
      score: 2000,
      blocksPlaced: 20,
      timestamp: serverTimestamp(),
    });
    await setDoc(doc(db, 'users/owner'), { name: 'Owner', xp: 40, blocksPlaced: 4 });
    await setDoc(doc(db, 'users/deletable-owner'), { name: 'DeleteMe', xp: 100, blocksPlaced: 10 });
  });
});

after(async () => {
  await env?.cleanup();
});

test('leaderboard allows bounded list (limit <= 50) and single get, denies unbounded and >50 list', async () => {
  const anonDb = env.unauthenticatedContext().firestore();

  const singleSnap = await assertSucceeds(getDoc(doc(anonDb, 'leaderboard/archive-score')));
  assert.equal(singleSnap.data().score, 2000);

  const boundedQuery = query(collection(anonDb, 'leaderboard'), orderBy('score', 'desc'), limit(10));
  const boundedSnap = await assertSucceeds(getDocs(boundedQuery));
  assert.equal(boundedSnap.docs[0].data().score, 2000);

  const maxAllowedQuery = query(collection(anonDb, 'leaderboard'), limit(50));
  await assertSucceeds(getDocs(maxAllowedQuery));

  await assertFails(getDocs(collection(anonDb, 'leaderboard')));
  await assertFails(getDocs(query(collection(anonDb, 'leaderboard'), limit(51))));
  await assertFails(getDocs(query(collection(anonDb, 'leaderboard'), limit(100))));
});

for (const [label, uid] of [['anonymous', null], ['signed-in', 'owner']]) {
  test(`${label} players cannot create, update or delete global leaderboard scores`, async () => {
    const db = (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
    await assertFails(
      setDoc(doc(db, `leaderboard/new-${label}`), {
        name: 'Archive',
        score: 2500,
        blocksPlaced: 25,
        timestamp: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(db, 'leaderboard/archive-score'), {
        score: 2500,
        timestamp: serverTimestamp(),
      }),
    );
    await assertFails(deleteDoc(doc(db, 'leaderboard/archive-score')));
  });
}

test('account owner can read and perform valid monotonic updates on own progress', async () => {
  const db = env.authenticatedContext('owner').firestore();
  const own = doc(db, 'users/owner');

  assert.equal((await assertSucceeds(getDoc(own))).data().xp, 40);
  await assertSucceeds(updateDoc(own, { name: 'Owner Pro', xp: 50, blocksPlaced: 5 }));
  await assertSucceeds(updateDoc(own, { xp: 50, blocksPlaced: 5 }));
});

test('account owner can delete their own progress document (GDPR/KVKK compliance)', async () => {
  const db = env.authenticatedContext('deletable-owner').firestore();
  const own = doc(db, 'users/deletable-owner');

  await assertSucceeds(deleteDoc(own));
});

test('new account can create its own valid progress', async () => {
  const db = env.authenticatedContext('new-owner').firestore();
  await assertSucceeds(
    setDoc(doc(db, 'users/new-owner'), {
      name: 'New Owner',
      xp: 0,
      blocksPlaced: 0,
    }),
  );
});

test('non-owners cannot read, create, update, or delete another user progress document', async () => {
  for (const ctx of [env.unauthenticatedContext(), env.authenticatedContext('other')]) {
    const db = ctx.firestore();
    const target = doc(db, 'users/owner');
    await assertFails(getDoc(target));
    await assertFails(setDoc(doc(db, 'users/someone-else'), { name: 'Intruder', xp: 0, blocksPlaced: 0 }));
    await assertFails(updateDoc(target, { name: 'Hacked', xp: 999, blocksPlaced: 99 }));
    await assertFails(deleteDoc(target));
  }
});

test('user progress create rejects missing fields, extra keys, invalid names, and out-of-range numbers', async () => {
  const db = env.authenticatedContext('bad-create').firestore();
  const target = doc(db, 'users/bad-create');

  // Missing required fields
  await assertFails(setDoc(target, { name: 'Valid', xp: 10 }));
  await assertFails(setDoc(target, { name: 'Valid', blocksPlaced: 1 }));
  await assertFails(setDoc(target, { xp: 10, blocksPlaced: 1 }));

  // Extra unexpected keys
  await assertFails(setDoc(target, { name: 'Valid', xp: 10, blocksPlaced: 1, admin: true }));

  // Invalid names (empty, whitespace-only, embedded newline, >18 chars)
  await assertFails(setDoc(target, { name: '', xp: 0, blocksPlaced: 0 }));
  await assertFails(setDoc(target, { name: '   ', xp: 0, blocksPlaced: 0 }));
  await assertFails(setDoc(target, { name: 'Line1\nLine2', xp: 0, blocksPlaced: 0 }));
  await assertFails(setDoc(target, { name: '1234567890123456789', xp: 0, blocksPlaced: 0 }));

  // Negative, float, and over-cap numeric values
  await assertFails(setDoc(target, { name: 'Valid', xp: -1, blocksPlaced: 0 }));
  await assertFails(setDoc(target, { name: 'Valid', xp: 10_000_001, blocksPlaced: 0 }));
  await assertFails(setDoc(target, { name: 'Valid', xp: 10.5, blocksPlaced: 0 }));
  await assertFails(setDoc(target, { name: 'Valid', xp: 0, blocksPlaced: -1 }));
  await assertFails(setDoc(target, { name: 'Valid', xp: 0, blocksPlaced: 5_000_001 }));
  await assertFails(setDoc(target, { name: 'Valid', xp: 0, blocksPlaced: 2.5 }));
});

test('user progress update rejects decreasing xp/blocksPlaced, extra keys, invalid names, and caps', async () => {
  const db = env.authenticatedContext('owner').firestore();
  const own = doc(db, 'users/owner');

  // Decreasing xp or blocksPlaced (anti-wipe monotonic guard)
  await assertFails(updateDoc(own, { xp: 10 }));
  await assertFails(updateDoc(own, { blocksPlaced: 1 }));

  // Negative & over-cap values
  await assertFails(updateDoc(own, { xp: -1 }));
  await assertFails(updateDoc(own, { xp: 10_000_001 }));
  await assertFails(updateDoc(own, { blocksPlaced: -1 }));
  await assertFails(updateDoc(own, { blocksPlaced: 5_000_001 }));

  // Extra keys & invalid names
  await assertFails(updateDoc(own, { extraField: 'nope' }));
  await assertFails(updateDoc(own, { name: '   ' }));
  await assertFails(updateDoc(own, { name: 'Bad\nName' }));
});

test('unknown collections and nested subcollections are denied for all callers', async () => {
  for (const ctx of [env.unauthenticatedContext(), env.authenticatedContext('owner')]) {
    const db = ctx.firestore();
    await assertFails(getDoc(doc(db, 'secrets/config')));
    await assertFails(setDoc(doc(db, 'secrets/config'), { flag: true }));
    await assertFails(getDoc(doc(db, 'users/owner/private/item')));
    await assertFails(setDoc(doc(db, 'users/owner/private/item'), { flag: true }));
  }
});
