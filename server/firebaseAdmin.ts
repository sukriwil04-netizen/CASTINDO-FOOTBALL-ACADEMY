import fs from 'node:fs';
import path from 'node:path';
import {
  App,
  applicationDefault,
  cert,
  getApp,
  getApps,
  initializeApp,
} from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';
import { Firestore, getFirestore, initializeFirestore } from 'firebase-admin/firestore';

export const MASTER_ADMIN_EMAIL = 'sukriwil04@gmail.com';
export const MASTER_ADMIN_NAME = 'Mohammad Wildan Kemal Pasha';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  const defaultConfig: FirebaseAppletConfig = {
    projectId: 'infra-scanner-hpthm',
    firestoreDatabaseId: 'ai-studio-castindofootball-9a3b526f-d73a-4f0c-9ca9-5dde1fce2e6a',
  };

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      return {
        projectId:
          (typeof parsed?.projectId === 'string' && parsed.projectId.trim()) ||
          defaultConfig.projectId,
        firestoreDatabaseId:
          (typeof parsed?.firestoreDatabaseId === 'string' && parsed.firestoreDatabaseId.trim()) ||
          defaultConfig.firestoreDatabaseId,
      };
    }
  } catch (err) {
    console.warn('[FirebaseAdmin] Failed to read firebase-applet-config.json, using defaults:', err);
  }
  return defaultConfig;
}

const appletConfig = loadFirebaseAppletConfig();

export const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID?.trim() || appletConfig.projectId;
export const FIREBASE_DATABASE_ID =
  process.env.FIREBASE_DATABASE_ID?.trim() || appletConfig.firestoreDatabaseId;

export type AdminCredentialMode =
  | 'service_account_env'
  | 'service_account_file'
  | 'cloud_run_adc'
  | 'public_key_only';

let cachedAdminApp: App | null = null;
let cachedAdminDb: Firestore | null = null;
let credentialMode: AdminCredentialMode = 'public_key_only';
let loggedAdminDbFallback = false;
let loggedRevocationFallback = false;
let adminDbUnavailable = false;
let revocationCheckUnavailable = false;

function isCloudRunOrGcpRuntime(): boolean {
  return Boolean(
    process.env.K_SERVICE?.trim() ||
      process.env.CLOUD_RUN_JOB?.trim() ||
      process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
      process.env.GCLOUD_PROJECT?.trim() ||
      process.env.FIREBASE_USE_ADC === 'true'
  );
}

function withBoundedTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timeout after ${timeoutMs}ms (credential/metadata unavailable)`));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function buildAdminApp(): App {
  if (cachedAdminApp) return cachedAdminApp;
  const existingApps = getApps();
  if (existingApps.length > 0) {
    cachedAdminApp = getApp();
    if (process.env.FIREBASE_CLIENT_EMAIL?.trim() && process.env.FIREBASE_PRIVATE_KEY?.trim()) {
      credentialMode = 'service_account_env';
    } else if (
      process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim() &&
      fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS.trim())
    ) {
      credentialMode = 'service_account_file';
    } else if (isCloudRunOrGcpRuntime()) {
      credentialMode = 'cloud_run_adc';
    }
    return cachedAdminApp;
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKeyRaw = process.env.FIREBASE_PRIVATE_KEY?.trim();
  const googleCredsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();

  if (clientEmail && privateKeyRaw) {
    const privateKey = privateKeyRaw.replace(/\\n/g, '\n');
    if (!privateKey.includes('BEGIN PRIVATE KEY') || !clientEmail.includes('@')) {
      console.error(
        '[FirebaseAdmin] Konfigurasi FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY tidak valid. Periksa format kredensial server.'
      );
      throw new FirebaseAuthVerificationError(
        500,
        'FIREBASE_ADMIN_CONFIG_ERROR',
        'Konfigurasi kredensial server Firebase tidak valid.'
      );
    }
    credentialMode = 'service_account_env';
    cachedAdminApp = initializeApp({
      credential: cert({
        projectId: FIREBASE_PROJECT_ID,
        clientEmail,
        privateKey,
      }),
      projectId: FIREBASE_PROJECT_ID,
    });
    return cachedAdminApp;
  }

  if (clientEmail || privateKeyRaw) {
    console.warn(
      '[FirebaseAdmin] Konfigurasi service account parsial terdeteksi (FIREBASE_CLIENT_EMAIL atau FIREBASE_PRIVATE_KEY tidak lengkap). Beralih ke mekanisme ADC/fallback.'
    );
  }

  if (googleCredsPath) {
    if (fs.existsSync(googleCredsPath)) {
      credentialMode = 'service_account_file';
      cachedAdminApp = initializeApp({
        credential: applicationDefault(),
        projectId: FIREBASE_PROJECT_ID,
      });
      return cachedAdminApp;
    }
    console.warn(
      '[FirebaseAdmin] File GOOGLE_APPLICATION_CREDENTIALS tidak ditemukan pada path yang dikonfigurasi. Beralih ke mode runtime.'
    );
  }

  if (isCloudRunOrGcpRuntime()) {
    credentialMode = 'cloud_run_adc';
    cachedAdminApp = initializeApp({
      credential: applicationDefault(),
      projectId: FIREBASE_PROJECT_ID,
    });
    return cachedAdminApp;
  }

  // Fallback for local development without SA JSON: public RS256 certificate verification
  // still validates signature, expiration, aud, and iss against FIREBASE_PROJECT_ID.
  credentialMode = 'public_key_only';
  cachedAdminApp = initializeApp({
    projectId: FIREBASE_PROJECT_ID,
  });
  return cachedAdminApp;
}

export function getFirebaseAdminConfigSummary() {
  buildAdminApp();
  return {
    projectId: FIREBASE_PROJECT_ID,
    databaseId: FIREBASE_DATABASE_ID,
    credentialMode,
    adminFirestoreEnabled: credentialMode !== 'public_key_only' && !adminDbUnavailable,
    revocationCheckEnabled:
      process.env.FIREBASE_CHECK_REVOKED !== 'false' && !revocationCheckUnavailable,
  };
}

export function getFirebaseAdminApp(): App {
  return buildAdminApp();
}

export function getFirebaseAdminAuth() {
  return getAuth(buildAdminApp());
}

export function getFirebaseAdminDb(): Firestore | null {
  buildAdminApp();
  if (credentialMode === 'public_key_only' || adminDbUnavailable) {
    return null;
  }
  if (cachedAdminDb) return cachedAdminDb;
  const app = buildAdminApp();
  try {
    cachedAdminDb = initializeFirestore(app, { preferRest: true }, FIREBASE_DATABASE_ID);
  } catch {
    cachedAdminDb = getFirestore(app, FIREBASE_DATABASE_ID);
  }
  return cachedAdminDb;
}

export class FirebaseAuthVerificationError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'FirebaseAuthVerificationError';
    this.status = status;
    this.code = code;
  }
}

export function looksLikeJwt(token: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const trimmed = token.trim();
  // Reject any legacy/synthetic client tokens immediately
  if (trimmed.startsWith('firebase_') || trimmed.startsWith('cfa_tok_')) {
    return false;
  }
  const parts = trimmed.split('.');
  return parts.length === 3 && parts.every((p) => p.length > 0 && /^[A-Za-z0-9_-]+$/.test(p));
}

function isCredentialOrIamUnavailableError(err: any): boolean {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === 'app/invalid-credential' ||
    code === 'auth/insufficient-permission' ||
    code === 'permission-denied' ||
    code === '7' ||
    code === '16' ||
    msg.includes('could not load the default credentials') ||
    msg.includes('metadata') ||
    msg.includes('permission_denied') ||
    msg.includes('insufficient permission') ||
    msg.includes('credential implementation provided to initializeapp') ||
    msg.includes('credential/metadata unavailable')
  );
}

function assertValidDecodedProjectClaims(decoded: DecodedIdToken): DecodedIdToken {
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  if (!decoded?.uid || decoded.aud !== FIREBASE_PROJECT_ID || decoded.iss !== expectedIssuer) {
    throw new FirebaseAuthVerificationError(
      401,
      'INVALID_PROJECT_TOKEN',
      'Token Firebase bukan berasal dari proyek Castindo Football Academy yang sah.'
    );
  }
  return decoded;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  checkRevoked = process.env.FIREBASE_CHECK_REVOKED !== 'false'
): Promise<DecodedIdToken> {
  if (!looksLikeJwt(idToken)) {
    throw new FirebaseAuthVerificationError(
      401,
      'INVALID_TOKEN',
      'Token autentikasi tidak valid. Harap gunakan Firebase ID Token resmi.'
    );
  }

  const adminAuth = getFirebaseAdminAuth();
  const requireRevocationStrict = process.env.FIREBASE_REQUIRE_REVOCATION_CHECK === 'true';
  const effectiveCheckRevoked = checkRevoked && (!revocationCheckUnavailable || requireRevocationStrict);

  try {
    const decoded = await adminAuth.verifyIdToken(idToken, effectiveCheckRevoked);
    return assertValidDecodedProjectClaims(decoded);
  } catch (err: any) {
    if (err instanceof FirebaseAuthVerificationError) {
      throw err;
    }

    const errCode = String(err?.code || '');
    if (errCode === 'auth/id-token-expired') {
      throw new FirebaseAuthVerificationError(
        401,
        'TOKEN_EXPIRED',
        'Sesi login Firebase telah kedaluwarsa. Silakan muat ulang atau login kembali.'
      );
    }
    if (errCode === 'auth/id-token-revoked') {
      throw new FirebaseAuthVerificationError(
        401,
        'TOKEN_REVOKED',
        'Sesi autentikasi Anda telah dicabut. Silakan login kembali.'
      );
    }
    if (errCode === 'auth/user-disabled') {
      throw new FirebaseAuthVerificationError(
        403,
        'USER_DISABLED',
        'Akun Firebase Anda dinonaktifkan. Hubungi Administrator Akademi.'
      );
    }

    // If checkRevoked failed strictly because runtime has no Auth Lookup IAM / ADC credentials,
    // handle safely according to strictness setting without leaking secrets.
    if (effectiveCheckRevoked && isCredentialOrIamUnavailableError(err)) {
      if (requireRevocationStrict) {
        throw new FirebaseAuthVerificationError(
          503,
          'AUTH_REVOCATION_UNAVAILABLE',
          'Pemeriksaan pencabutan token tidak tersedia karena konfigurasi kredensial server belum lengkap.'
        );
      }

      revocationCheckUnavailable = true;
      if (!loggedRevocationFallback) {
        loggedRevocationFallback = true;
        console.warn(
          '[FirebaseAdmin] Pengecekan pencabutan token (checkRevoked) tidak dapat dijalankan pada kredensial runtime saat ini; melanjutkan verifikasi kriptografis token RS256 & klaim proyek.'
        );
      }

      try {
        const decodedWithoutRevoke = await adminAuth.verifyIdToken(idToken, false);
        return assertValidDecodedProjectClaims(decodedWithoutRevoke);
      } catch (fallbackErr: any) {
        if (fallbackErr instanceof FirebaseAuthVerificationError) {
          throw fallbackErr;
        }
        const fbCode = String(fallbackErr?.code || '');
        if (fbCode === 'auth/id-token-expired') {
          throw new FirebaseAuthVerificationError(
            401,
            'TOKEN_EXPIRED',
            'Sesi login Firebase telah kedaluwarsa. Silakan muat ulang atau login kembali.'
          );
        }
        if (fbCode === 'auth/user-disabled') {
          throw new FirebaseAuthVerificationError(
            403,
            'USER_DISABLED',
            'Akun Firebase Anda dinonaktifkan. Hubungi Administrator Akademi.'
          );
        }
      }
    }

    throw new FirebaseAuthVerificationError(
      401,
      'INVALID_TOKEN',
      'Verifikasi token Firebase gagal. Token tidak valid atau rusak.'
    );
  }
}

export type VerifiedUserRole = 'admin' | 'head_coach' | 'assistant_coach' | 'parent';
export type VerifiedUserStatus = 'pending' | 'approved' | 'rejected';

export interface VerifiedUserContext {
  uid: string;
  id: string;
  email: string;
  emailVerified: boolean;
  name: string;
  role: VerifiedUserRole;
  requestedRole?: 'head_coach' | 'assistant_coach' | null;
  status: VerifiedUserStatus;
  assignedTeamId?: string;
  linkedPlayerIds: string[];
  phone?: string;
  relationship?: string;
  avatarUrl?: string;
  tokenExpiresAt?: number;
}

function decodeFirestoreRestValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const arr = val.arrayValue?.values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreRestValue) : [];
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreRestValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreRestDoc(json: any): Record<string, any> | null {
  if (!json || !json.fields) return null;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(json.fields)) {
    out[k] = decodeFirestoreRestValue(v);
  }
  return out;
}

async function fetchFirestoreDocViaUserToken(
  collectionName: string,
  docId: string,
  idToken: string
): Promise<Record<string, any> | null> {
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${encodeURIComponent(FIREBASE_DATABASE_ID)}/documents/${encodeURIComponent(
    collectionName
  )}/${encodeURIComponent(docId)}`;

  const res = await fetch(endpoint, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (res.status === 404 || res.status === 403) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`Firestore lookup failed (${res.status}) for ${collectionName}/${docId}`);
  }
  const json = await res.json();
  return decodeFirestoreRestDoc(json);
}

async function readTrustedDoc(
  collectionName: string,
  docId: string,
  rawIdToken?: string
): Promise<Record<string, any> | null> {
  const adminDb = getFirebaseAdminDb();
  if (adminDb) {
    try {
      const lookupTimeoutMs = credentialMode === 'cloud_run_adc' ? 2000 : 8000;
      const snap = await withBoundedTimeout(
        adminDb.doc(`${collectionName}/${docId}`).get(),
        lookupTimeoutMs,
        `FirestoreAdmin(${collectionName}/${docId})`
      );
      return snap.exists ? (snap.data() as Record<string, any>) : null;
    } catch (err: any) {
      if (isCredentialOrIamUnavailableError(err)) {
        adminDbUnavailable = true;
        if (!loggedAdminDbFallback) {
          loggedAdminDbFallback = true;
          console.warn(
            '[FirebaseAdmin] Akses Firestore Admin SDK via ADC tidak tersedia pada kredensial runtime saat ini; beralih ke fallback terautentikasi.'
          );
        }
        if (rawIdToken) {
          return fetchFirestoreDocViaUserToken(collectionName, docId, rawIdToken);
        }
        if (process.env.FIREBASE_REQUIRE_ADMIN_DB === 'true') {
          throw new FirebaseAuthVerificationError(
            503,
            'FIREBASE_ADMIN_DB_UNAVAILABLE',
            'Layanan Firestore Admin SDK tidak memiliki izin kredensial pada runtime saat ini.'
          );
        }
        return null;
      }
      throw err;
    }
  }

  if (rawIdToken) {
    return fetchFirestoreDocViaUserToken(collectionName, docId, rawIdToken);
  }

  return null;
}

/**
 * Resolves user role & profile strictly from trusted Firestore collections
 * (/admins/{uid}, /staff/{uid}, /users/{uid}) using the verified Firebase UID.
 * Never trusts HTTP headers, request bodies, or local JSON role overrides.
 */
export async function resolveTrustedUserContext(
  decoded: DecodedIdToken,
  rawIdToken?: string
): Promise<VerifiedUserContext> {
  const uid = decoded.uid;
  const email = (decoded.email || '').trim().toLowerCase();
  const emailVerified = Boolean(decoded.email_verified);
  const tokenName =
    (typeof decoded.name === 'string' && decoded.name.trim()) ||
    (email ? email.split('@')[0] : 'Pengguna CFA');
  const avatarUrl = typeof decoded.picture === 'string' ? decoded.picture : '';

  if (!email || !emailVerified) {
    throw new FirebaseAuthVerificationError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Alamat email akun Google harus terverifikasi untuk mengakses sistem.'
    );
  }

  const isMasterAdmin = email === MASTER_ADMIN_EMAIL && emailVerified;

  let adminDoc: Record<string, any> | null = null;
  let staffDoc: Record<string, any> | null = null;
  let userDoc: Record<string, any> | null = null;

  try {
    [adminDoc, staffDoc, userDoc] = await Promise.all([
      readTrustedDoc('admins', uid, rawIdToken),
      readTrustedDoc('staff', uid, rawIdToken),
      readTrustedDoc('users', uid, rawIdToken),
    ]);
  } catch (err: any) {
    if (err instanceof FirebaseAuthVerificationError) {
      throw err;
    }
    throw new FirebaseAuthVerificationError(
      503,
      'AUTH_RESOLUTION_UNAVAILABLE',
      'Gagal memverifikasi hak akses pengguna dari Firestore. Silakan coba lagi.'
    );
  }

  let resolvedRole: VerifiedUserRole = 'parent';
  let resolvedStatus: VerifiedUserStatus = 'approved';

  if (isMasterAdmin || adminDoc) {
    resolvedRole = 'admin';
    resolvedStatus = 'approved';
  } else if (
    staffDoc &&
    (staffDoc.role === 'head_coach' || staffDoc.role === 'assistant_coach')
  ) {
    resolvedRole = staffDoc.role;
    resolvedStatus = userDoc?.status === 'rejected' ? 'rejected' : 'approved';
  } else {
    // Any user without an authoritative /admins/{uid} or /staff/{uid} marker is strictly 'parent'
    resolvedRole = 'parent';
    if (userDoc?.status === 'rejected') {
      resolvedStatus = 'rejected';
    } else if (userDoc?.status === 'pending') {
      resolvedStatus = 'pending';
    } else {
      resolvedStatus = 'approved';
    }
  }

  const linkedPlayerIds = Array.isArray(userDoc?.linkedPlayerIds)
    ? userDoc.linkedPlayerIds.filter((x: unknown): x is string => typeof x === 'string')
    : [];

  return {
    uid,
    id: uid,
    email,
    emailVerified,
    name: isMasterAdmin
      ? MASTER_ADMIN_NAME
      : (typeof userDoc?.name === 'string' && userDoc.name.trim()) || tokenName,
    role: resolvedRole,
    requestedRole:
      userDoc?.requestedRole === 'head_coach' || userDoc?.requestedRole === 'assistant_coach'
        ? userDoc.requestedRole
        : undefined,
    status: resolvedStatus,
    assignedTeamId:
      (typeof staffDoc?.assignedTeamId === 'string' && staffDoc.assignedTeamId) ||
      (typeof userDoc?.assignedTeamId === 'string' && userDoc.assignedTeamId) ||
      undefined,
    linkedPlayerIds,
    phone: typeof userDoc?.phone === 'string' ? userDoc.phone : undefined,
    relationship:
      typeof userDoc?.relationship === 'string' ? userDoc.relationship : undefined,
    avatarUrl:
      (typeof userDoc?.avatarUrl === 'string' && userDoc.avatarUrl) || avatarUrl,
    tokenExpiresAt: typeof decoded.exp === 'number' ? decoded.exp : undefined,
  };
}
