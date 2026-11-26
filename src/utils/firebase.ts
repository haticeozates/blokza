import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, query, orderBy, limit, doc, setDoc, getDoc } from 'firebase/firestore';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { mergeLeaderboardEntries, readLocalLeaderboard } from './localLeaderboard';

const firebaseConfig = {
  apiKey: "AIzaSyATXV8yeteRePn4NHqHS7dMSv12EGOhA5U",
  authDomain: "block-blast-hatice.firebaseapp.com",
  projectId: "block-blast-hatice",
  storageBucket: "block-blast-hatice.firebasestorage.app",
  messagingSenderId: "788369580868",
  appId: "1:788369580868:web:d2772405c7ca944e476d11"
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export interface LeaderboardEntry {
  id?: string;
  name: string;
  score: number;
  blocksPlaced?: number;
  timestamp?: any;
  source?: 'global' | 'local' | 'rival';
}

export const getTopScores = async (): Promise<LeaderboardEntry[]> => {
  const localEntries = typeof localStorage !== 'undefined' ? readLocalLeaderboard(localStorage) : [];

  try {
    const q = query(collection(db, 'leaderboard'), orderBy('score', 'desc'), limit(10));
    const snapshot = await getDocs(q);
    const globalEntries = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data(), source: 'global' as const } as LeaderboardEntry));
    return mergeLeaderboardEntries(globalEntries, localEntries);
  } catch(e) {
    console.error("Firebase Error:", e);
    return mergeLeaderboardEntries([], localEntries);
  }
};

// V4.0 User Progress Functions
export const saveUserProgress = async (userId: string, data: { name: string, xp: number, blocksPlaced: number }) => {
  try {
    await setDoc(doc(db, "users", userId), data, { merge: true });
  } catch(e) {
    console.error("Progress Save Error:", e);
  }
};

export const getUserProgress = async (userId: string) => {
  try {
    const docRef = doc(db, "users", userId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return docSnap.data();
    }
    return null;
  } catch(e) {
    console.error("Progress Fetch Error:", e);
    return null;
  }
};
