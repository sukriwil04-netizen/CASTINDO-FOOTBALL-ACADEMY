import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  enableNetwork,
  doc,
  getDocFromServer,
  Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

if (typeof window !== 'undefined') {
  setPersistence(auth, browserLocalPersistence).catch(() => {
    setPersistence(auth, browserSessionPersistence).catch(() => {
      // Fall back to Firebase SDK in-memory default if browser blocks all web storage
    });
  });
}

// CRITICAL: Pass the named firestoreDatabaseId from firebase-applet-config.json.
// Use experimentalAutoDetectLongPolling (instead of forcing long polling unconditionally)
// so healthy HTTP/2 WebChannel connections succeed quickly without hitting 10s long-poll stalls,
// while still falling back automatically inside buffering proxies/iframes.
function createFirestoreClient(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreClient();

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
  const errMessage = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: errMessage,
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

let bootConnectionChecked = false;

// Validate connection to Firestore on application boot
export async function testConnection(): Promise<void> {
  if (
    !firebaseConfig?.projectId ||
    !firebaseConfig?.apiKey ||
    !firebaseConfig?.firestoreDatabaseId
  ) {
    console.error('Please check your Firebase configuration. Missing project/database config.');
    return;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }

  const probe = async () => {
    await getDocFromServer(doc(db, 'test', 'connection'));
  };

  try {
    await probe();
    bootConnectionChecked = true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (!msg.includes('the client is offline')) {
      // Server was reached cleanly (e.g. permission-denied or not-found proves backend connectivity)
      bootConnectionChecked = true;
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }

    // Retry once after ensuring Firestore network is enabled to avoid transient startup/proxy stalls
    try {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      await enableNetwork(db).catch(() => {});
      await probe();
      bootConnectionChecked = true;
    } catch (retryError) {
      const retryMsg = retryError instanceof Error ? retryError.message : String(retryError);
      if (
        retryMsg.includes('the client is offline') &&
        (typeof navigator === 'undefined' || navigator.onLine !== false)
      ) {
        console.error('Please check your Firebase configuration. The client is offline.');
      }
    }
  }
}

if (typeof window !== 'undefined') {
  const scheduleBootCheck = () => {
    setTimeout(() => {
      testConnection();
    }, 0);
  };

  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    scheduleBootCheck();
  }

  window.addEventListener('online', () => {
    enableNetwork(db).catch(() => {});
    if (!bootConnectionChecked) {
      testConnection();
    }
  });
}

export { firebaseConfig };
