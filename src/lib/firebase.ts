import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';
import {
  getFirestore,
  doc,
  onSnapshot,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import type { PosDatabaseState } from '@/types/pos';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.projectId &&
      firebaseConfig.appId
  );
}

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;
let cachedAuth: Auth | null = null;
let authPromise: Promise<void> | null = null;

function ensureFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) return null;
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  return cachedApp;
}

export function getFirebaseDb(): Firestore | null {
  const app = ensureFirebaseApp();
  if (!app) return null;
  if (!cachedDb) {
    cachedDb = getFirestore(app);
  }
  return cachedDb;
}

async function ensureFirebaseAuth(): Promise<void> {
  const app = ensureFirebaseApp();
  if (!app) return;
  if (!cachedAuth) {
    cachedAuth = getAuth(app);
  }
  if (cachedAuth.currentUser) return;
  if (!authPromise) {
    authPromise = signInAnonymously(cachedAuth)
      .then(() => undefined)
      .catch((err) => {
        authPromise = null;
        throw err;
      });
  }
  return authPromise;
}

const FIRESTORE_COLLECTION = 'warmpos_state';
const FIRESTORE_DOC_ID = 'main';

export function subscribePosStateRemote(
  onData: (state: PosDatabaseState) => void,
  onError: (err: Error) => void
): (() => void) | null {
  const db = getFirebaseDb();
  if (!db) return null;

  let unsubSnapshot: (() => void) | null = null;
  let cancelled = false;

  void ensureFirebaseAuth()
    .then(() => {
      if (cancelled) return;
      const ref = doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID);
      unsubSnapshot = onSnapshot(
        ref,
        (snap) => {
          if (snap.exists()) {
            onData(snap.data() as PosDatabaseState);
          }
        },
        (error) => {
          onError(error);
        }
      );
    })
    .catch((err) => {
      if (!cancelled) {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    });

  return () => {
    cancelled = true;
    unsubSnapshot?.();
  };
}

export async function pushPosStateRemote(state: PosDatabaseState): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await ensureFirebaseAuth();
  const ref = doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID);
  // Strip undefined fields safely before writing to Firestore
  const cleanState = JSON.parse(JSON.stringify(state)) as PosDatabaseState;
  await setDoc(ref, cleanState, { merge: false });
}
