import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
  type FirestoreSettings,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  if (typeof window !== 'undefined') {
    // Force XHR HTTP long-polling (disabling Fetch ReadableStreams) so buffering proxies,
    // VPNs, and mobile carrier networks never stall WebChannel streams for 5-10s+.
    const settings: FirestoreSettings = {
      experimentalForceLongPolling: true,
      experimentalLongPollingOptions: { timeoutSeconds: 15 },
      useFetchStreams: false,
    } as FirestoreSettings;
    try {
      return initializeFirestore(app, settings, firebaseConfig.firestoreDatabaseId);
    } catch {
      return getFirestore(app, firebaseConfig.firestoreDatabaseId);
    }
  }
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let firestoreFatalAssertionDetected = false;

export function isFirestoreInternalAssertionError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? `${error.message} ${error.stack ?? ''}`
      : typeof error === 'string'
      ? error
      : String(error ?? '');
  return (
    msg.includes('INTERNAL ASSERTION FAILED') ||
    msg.includes('(ID: ca9)') ||
    msg.includes('(ID: b815)')
  );
}

export function hasFirestoreFatalAssertion(): boolean {
  return firestoreFatalAssertionDetected;
}

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    if (isFirestoreInternalAssertionError(event.error ?? event.message)) {
      firestoreFatalAssertionDetected = true;
    }
  });
  window.addEventListener('unhandledrejection', (event) => {
    if (isFirestoreInternalAssertionError(event.reason)) {
      firestoreFatalAssertionDetected = true;
    }
  });
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (isFirestoreInternalAssertionError(error)) {
    firestoreFatalAssertionDetected = true;
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogle(): Promise<User | null> {
  try {
    const credential = await signInWithPopup(auth, googleProvider);
    return credential.user;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    // Android standalone PWA / TWA / WebView APKs often block popups — fall back cleanly to redirect auth
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function waitForVisibleDocument(): Promise<void> {
  if (typeof document === 'undefined' || document.visibilityState === 'visible') {
    return;
  }
  await new Promise<void>((resolve) => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        document.removeEventListener('visibilitychange', onVis);
        resolve();
      }
    };
    document.addEventListener('visibilitychange', onVis);
  });
}

let reachabilityCache: { value: boolean; checkedAt: number } | null = null;
let reachabilityInFlight: Promise<boolean> | null = null;
const REACHABILITY_TTL_MS = 10_000;

async function probeFirestoreEndpoint(timeoutMs = 3000): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  if (typeof fetch === 'undefined') {
    return true;
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId
    )}/documents:runQuery?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
      body: JSON.stringify({
        structuredQuery: {
          select: { fields: [{ fieldPath: 'elo' }] },
          from: [{ collectionId: 'players' }],
          where: {
            compositeFilter: {
              op: 'AND',
              filters: [
                {
                  fieldFilter: {
                    field: { fieldPath: 'elo' },
                    op: 'GREATER_THAN_OR_EQUAL',
                    value: { integerValue: '0' },
                  },
                },
                {
                  fieldFilter: {
                    field: { fieldPath: 'elo' },
                    op: 'LESS_THAN_OR_EQUAL',
                    value: { integerValue: '4000' },
                  },
                },
              ],
            },
          },
          limit: 1,
        },
      }),
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkFirestoreReachable(forceRefresh = false): Promise<boolean> {
  if (typeof window === 'undefined') return true;
  if (firestoreFatalAssertionDetected) return false;
  const now = Date.now();
  if (!forceRefresh && reachabilityCache && now - reachabilityCache.checkedAt < REACHABILITY_TTL_MS) {
    return reachabilityCache.value;
  }
  if (!forceRefresh && reachabilityInFlight) {
    return reachabilityInFlight;
  }
  const probePromise = probeFirestoreEndpoint().then((ok) => {
    reachabilityCache = { value: ok, checkedAt: Date.now() };
    if (reachabilityInFlight === probePromise) {
      reachabilityInFlight = null;
    }
    return ok;
  });
  reachabilityInFlight = probePromise;
  return probePromise;
}

// Validate Firestore connectivity on app boot
async function testConnection() {
  await waitForVisibleDocument();
  try {
    await auth.authStateReady();
  } catch {
    // Proceed even if auth readiness throws
  }
  await waitForVisibleDocument();
  const reachable = await checkFirestoreReachable();
  if (!reachable) {
    return;
  }
  await waitForVisibleDocument();
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isFirestoreInternalAssertionError(error)) {
      firestoreFatalAssertionDetected = true;
      return;
    }
    if (
      error instanceof Error &&
      error.message.includes('the client is offline') &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void getRedirectResult(auth).catch(() => {});
  void testConnection();
}
