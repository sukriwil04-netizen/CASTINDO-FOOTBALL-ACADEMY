import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { DecodedIdToken } from 'firebase-admin/auth';

import { getApps } from 'firebase-admin/app';
import {
  FIREBASE_DATABASE_ID,
  FIREBASE_PROJECT_ID,
  FirebaseAuthVerificationError,
  MASTER_ADMIN_EMAIL,
  MASTER_ADMIN_NAME,
  VerifiedUserContext,
  getFirebaseAdminApp,
  getFirebaseAdminConfigSummary,
  looksLikeJwt,
  resolveTrustedUserContext,
  verifyFirebaseIdToken,
} from '../server/firebaseAdmin.ts';
import {
  AuthDependencies,
  authenticateFirebaseRequest,
  extractBearerToken,
} from '../server/authMiddleware.ts';
import {
  createAcademyApiMiddleware,
  normalizeOrigin,
  resolveAllowedOrigins,
} from '../server/apiPlugin.ts';
import { DatabaseStore } from '../server/database.ts';
import { createEmptyDatabase } from '../src/utils/initialData.ts';
import { AcademyDatabase, Player, TechnicalTacticalEvaluation, User } from '../src/types/database.ts';

import {
  AUTH_TOKEN_KEY,
  authenticatedFetch,
  clearDatabaseCache,
  getAuthHeaders,
} from '../src/services/api.ts';
import { auth } from '../src/lib/firebase.ts';
import { safeStorage } from '../src/utils/safeStorage.ts';

const hadGlobalWindow = 'window' in globalThis;

// Synthetic test-only RS256-shaped JWT strings (strictly local test fixtures)
const TOKENS = {
  admin: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJ1c3ItMSIsInJvbGUiOiJhZG1pbiJ9.sig_admin_valid',
  headCoach: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJjb2FjaC1oZWFkIn0.sig_head_coach_valid',
  assistantCoach: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJjb2FjaC1hc3N0In0.sig_asst_coach_valid',
  parent1: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJwYXJlbnQtMSJ9.sig_parent1_valid',
  parent2: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJwYXJlbnQtMiJ9.sig_parent2_valid',
  pendingCoach: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJwZW5kaW5nLWNvYWNoIn0.sig_pending_valid',
  rejectedUser: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJyZWplY3RlZC0xIn0.sig_rejected_valid',
  unverifiedEmail: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJ1bnZlcmlmaWVkLTEifQ.sig_unverified_valid',
  expired: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJwYXJlbnQtMSIsImV4cCI6MX0.sig_expired',
  revoked: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJwYXJlbnQtMSIsInJldiI6dHJ1ZX0.sig_revoked',
  disabled: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJkaXNhYmxlZC0xIn0.sig_disabled',
  wrongProject: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJhdHRhY2tlciIsImF1ZCI6Indyb25nLXByb2plY3QifQ.sig_wrong',
  invalidSig: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJ0YW1wZXJlZCJ9.sig_invalid',
};

function makeDecodedToken(
  uid: string,
  email: string,
  emailVerified = true,
  aud = FIREBASE_PROJECT_ID
): DecodedIdToken {
  const nowSec = Math.floor(Date.now() / 1000);
  return {
    uid,
    sub: uid,
    email,
    email_verified: emailVerified,
    aud,
    iss: `https://securetoken.google.com/${aud}`,
    iat: nowSec - 60,
    exp: nowSec + 3600,
    auth_time: nowSec - 60,
    firebase: {
      identities: { email: [email] },
      sign_in_provider: 'google.com',
    },
  } as DecodedIdToken;
}

function buildSeededTestDatabase(): AcademyDatabase {
  const base = createEmptyDatabase();
  const now = '2026-11-17T08:00:00.000Z';

  const testUsers: User[] = [
    {
      id: 'usr-1',
      name: MASTER_ADMIN_NAME,
      email: MASTER_ADMIN_EMAIL,
      role: 'admin',
      status: 'approved',
      assignedTeamId: 'team-b',
      createdAt: now,
    },
    {
      id: 'coach-head',
      name: 'Coach Hadi',
      email: 'coach.hadi@gmail.com',
      role: 'head_coach',
      status: 'approved',
      assignedTeamId: 'team-b',
      createdAt: now,
    },
    {
      id: 'coach-asst',
      name: 'Coach Raka',
      email: 'coach.raka@gmail.com',
      role: 'assistant_coach',
      status: 'approved',
      assignedTeamId: 'team-b',
      createdAt: now,
    },
    {
      id: 'parent-1',
      name: 'Budi Santoso',
      email: 'budi.parent@gmail.com',
      role: 'parent',
      status: 'approved',
      phone: '081200001111',
      relationship: 'Ayah',
      linkedPlayerIds: ['p-child-1'],
      createdAt: now,
    },
    {
      id: 'parent-2',
      name: 'Siti Aminah',
      email: 'siti.parent@gmail.com',
      role: 'parent',
      status: 'approved',
      phone: '081200002222',
      relationship: 'Ibu',
      linkedPlayerIds: ['p-child-2'],
      createdAt: now,
    },
    {
      id: 'pending-coach',
      name: 'Calon Pelatih',
      email: 'pending.coach@gmail.com',
      role: 'parent',
      requestedRole: 'head_coach',
      status: 'pending',
      linkedPlayerIds: [],
      createdAt: now,
    },
  ];

  const players: Player[] = [
    {
      id: 'p-child-1',
      fullName: 'Rafi Pratama',
      nickname: 'Rafi',
      birthDate: '2017-05-12',
      birthYear: 2017,
      joinDate: '2026-08-01',
      teamId: 'team-b',
      primaryPosition: 'Gelandang',
      dominantFoot: 'Kanan',
      guardianName: 'Budi Santoso',
      guardianContact: '081200001111',
      guardianRelation: 'Ayah',
      status: 'active',
      coachNotes: 'Fokus sentuhan pertama',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'p-child-2',
      fullName: 'Dimas Saputra',
      nickname: 'Dimas',
      birthDate: '2017-02-20',
      birthYear: 2017,
      joinDate: '2026-08-01',
      teamId: 'team-b',
      primaryPosition: 'Penyerang',
      dominantFoot: 'Kiri',
      guardianName: 'Siti Aminah',
      guardianContact: '081200002222',
      guardianRelation: 'Ibu',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const unpublishedEval: TechnicalTacticalEvaluation = {
    id: 'eval-draft-1',
    playerId: 'p-child-1',
    date: '2026-11-10',
    context: 'Latihan',
    evaluatorName: 'Coach Hadi',
    dribblingScore: 3,
    passingScore: 4,
    ballControlScore: 3,
    firstTouchScore: 4,
    finishingScore: 3,
    ballShieldingScore: 3,
    oneVsOneScore: 4,
    bodyOrientationScore: 3,
    supportAfterPassScore: 4,
    spaceUtilizationScore: 3,
    decisionMakingScore: 4,
    attackingPositionScore: 3,
    defendingPositionScore: 3,
    transitionScore: 4,
    understanding7v7Score: 3,
    observedEvidence: 'Internal coach draft note',
    strengths: 'Passing vision',
    improvementFocus: 'Scanning',
    publishedToParents: false,
    createdAt: now,
  };

  base.users = testUsers;
  base.players = players;
  base.evaluations = [unpublishedEval];
  base.playerRegistrations = [
    {
      id: 'reg-p1',
      registrationNumber: 'REG-2026-101',
      fullName: 'Calon Atlet Satu',
      nickname: 'Calon1',
      birthPlace: 'Jakarta',
      birthDate: '2017-04-04',
      birthYear: 2017,
      gender: 'Laki-laki',
      address: 'Jl. Merdeka 1',
      school: 'SDN 1',
      schoolGrade: '3',
      primaryPosition: 'Gelandang',
      dominantFoot: 'Kanan',
      playingExperience: '6 bulan',
      parentId: 'parent-1',
      guardianName: 'Budi Santoso',
      guardianContact: '081200001111',
      guardianRelation: 'Ayah',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'reg-p2',
      registrationNumber: 'REG-2026-102',
      fullName: 'Calon Atlet Dua',
      nickname: 'Calon2',
      birthPlace: 'Bandung',
      birthDate: '2016-09-10',
      birthYear: 2016,
      gender: 'Laki-laki',
      address: 'Jl. Asia Afrika 2',
      school: 'SDN 2',
      schoolGrade: '4',
      primaryPosition: 'Bek',
      dominantFoot: 'Kiri',
      playingExperience: '1 tahun',
      parentId: 'parent-2',
      guardianName: 'Siti Aminah',
      guardianContact: '081200002222',
      guardianRelation: 'Ibu',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
  ];
  base.promotionReviews = [
    {
      id: 'prom-secret-1',
      playerId: 'p-child-1',
      reviewDate: '2026-11-01',
      coachesInvolved: ['Coach Hadi'],
      techUnderPressure: 4,
      tacticalPrinciplesTimA: 4,
      decisionMaking: 4,
      motorDemands: 4,
      performanceConsistency: 4,
      learningAttitude: 4,
      adaptabilityToIntensity: 4,
      observedEvidence: 'Confidential promotion evaluation',
      playerStrengths: 'Quick decision making',
      developmentNeeds: 'Left foot finishing',
      recommendation: 'Perlu Target Perkembangan Lanjutan',
      followUpPlan: 'Review 4 minggu',
      createdAt: now,
    },
  ];
  return base;
}

const TRUSTED_CONTEXTS: Record<string, VerifiedUserContext> = {
  'usr-1': {
    uid: 'usr-1',
    id: 'usr-1',
    email: MASTER_ADMIN_EMAIL,
    emailVerified: true,
    name: MASTER_ADMIN_NAME,
    role: 'admin',
    status: 'approved',
    assignedTeamId: 'team-b',
    linkedPlayerIds: [],
  },
  'coach-head': {
    uid: 'coach-head',
    id: 'coach-head',
    email: 'coach.hadi@gmail.com',
    emailVerified: true,
    name: 'Coach Hadi',
    role: 'head_coach',
    status: 'approved',
    assignedTeamId: 'team-b',
    linkedPlayerIds: [],
  },
  'coach-asst': {
    uid: 'coach-asst',
    id: 'coach-asst',
    email: 'coach.raka@gmail.com',
    emailVerified: true,
    name: 'Coach Raka',
    role: 'assistant_coach',
    status: 'approved',
    assignedTeamId: 'team-b',
    linkedPlayerIds: [],
  },
  'parent-1': {
    uid: 'parent-1',
    id: 'parent-1',
    email: 'budi.parent@gmail.com',
    emailVerified: true,
    name: 'Budi Santoso',
    role: 'parent',
    status: 'approved',
    phone: '081200001111',
    relationship: 'Ayah',
    linkedPlayerIds: ['p-child-1'],
  },
  'parent-2': {
    uid: 'parent-2',
    id: 'parent-2',
    email: 'siti.parent@gmail.com',
    emailVerified: true,
    name: 'Siti Aminah',
    role: 'parent',
    status: 'approved',
    phone: '081200002222',
    relationship: 'Ibu',
    linkedPlayerIds: ['p-child-2'],
  },
  'pending-coach': {
    uid: 'pending-coach',
    id: 'pending-coach',
    email: 'pending.coach@gmail.com',
    emailVerified: true,
    name: 'Calon Pelatih',
    role: 'parent',
    requestedRole: 'head_coach',
    status: 'pending',
    linkedPlayerIds: [],
  },
  'rejected-1': {
    uid: 'rejected-1',
    id: 'rejected-1',
    email: 'rejected@gmail.com',
    emailVerified: true,
    name: 'Ditolak',
    role: 'parent',
    status: 'rejected',
    linkedPlayerIds: [],
  },
  'unverified-1': {
    uid: 'unverified-1',
    id: 'unverified-1',
    email: 'unverified@gmail.com',
    emailVerified: false,
    name: 'Belum Verifikasi',
    role: 'parent',
    status: 'approved',
    linkedPlayerIds: [],
  },
};

function createTestAuthDeps(storeRef: () => DatabaseStore): AuthDependencies {
  return {
    verifyIdToken: async (token: string) => {
      if (!looksLikeJwt(token)) {
        throw new FirebaseAuthVerificationError(401, 'INVALID_TOKEN', 'Format token tidak valid.');
      }
      if (token === TOKENS.admin) return makeDecodedToken('usr-1', MASTER_ADMIN_EMAIL);
      if (token === TOKENS.headCoach) return makeDecodedToken('coach-head', 'coach.hadi@gmail.com');
      if (token === TOKENS.assistantCoach) return makeDecodedToken('coach-asst', 'coach.raka@gmail.com');
      if (token === TOKENS.parent1) return makeDecodedToken('parent-1', 'budi.parent@gmail.com');
      if (token === TOKENS.parent2) return makeDecodedToken('parent-2', 'siti.parent@gmail.com');
      if (token === TOKENS.pendingCoach) return makeDecodedToken('pending-coach', 'pending.coach@gmail.com');
      if (token === TOKENS.rejectedUser) return makeDecodedToken('rejected-1', 'rejected@gmail.com');
      if (token === TOKENS.unverifiedEmail) return makeDecodedToken('unverified-1', 'unverified@gmail.com', false);
      if (token === TOKENS.expired) {
        throw new FirebaseAuthVerificationError(401, 'TOKEN_EXPIRED', 'Token kedaluwarsa.');
      }
      if (token === TOKENS.revoked) {
        throw new FirebaseAuthVerificationError(401, 'TOKEN_REVOKED', 'Token dicabut.');
      }
      if (token === TOKENS.disabled) {
        throw new FirebaseAuthVerificationError(403, 'USER_DISABLED', 'Akun dinonaktifkan.');
      }
      if (token === TOKENS.wrongProject) {
        throw new FirebaseAuthVerificationError(401, 'INVALID_PROJECT_TOKEN', 'Proyek token salah.');
      }
      throw new FirebaseAuthVerificationError(401, 'INVALID_TOKEN', 'Signature token tidak sah.');
    },
    resolveUserContext: async (decoded: DecodedIdToken) => {
      const ctx = TRUSTED_CONTEXTS[decoded.uid];
      if (!ctx) {
        return {
          uid: decoded.uid,
          id: decoded.uid,
          email: decoded.email || 'unknown@gmail.com',
          emailVerified: Boolean(decoded.email_verified),
          name: 'User',
          role: 'parent',
          status: 'approved',
          linkedPlayerIds: [],
        };
      }
      // Reflect live in-memory linkedPlayerIds changes during workflow tests
      const dbUser = storeRef().getUserById(decoded.uid);
      return {
        ...ctx,
        linkedPlayerIds: dbUser?.linkedPlayerIds ? [...dbUser.linkedPlayerIds] : ctx.linkedPlayerIds,
      };
    },
  };
}

let testDbStore: DatabaseStore;
let server: http.Server;
let baseUrl: string;
const dataFilesSnapshotBefore = new Map<string, number>();

before(async () => {
  if (!hadGlobalWindow) {
    (globalThis as any).window = {};
  }
  // Record timestamps of live data/ files so we verify zero disk/backup mutation
  const dataDir = path.resolve(process.cwd(), 'data');
  for (const fname of ['castindo_db.json', 'castindo_db.backup.json', 'castindo_registered_history_snapshot.json']) {
    const fpath = path.join(dataDir, fname);
    if (fs.existsSync(fpath)) {
      dataFilesSnapshotBefore.set(fpath, fs.statSync(fpath).mtimeMs);
    }
  }

  testDbStore = DatabaseStore.createInMemoryForTest(buildSeededTestDatabase());
  const middleware = createAcademyApiMiddleware({
    authDeps: createTestAuthDeps(() => testDbStore),
    dbStore: testDbStore,
  });

  server = http.createServer((req, res) => {
    middleware(req, res, () => {
      res.statusCode = 404;
      res.end('Not Found');
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  // Confirm zero modification to production local JSON / backup files
  for (const [fpath, mtimeBefore] of dataFilesSnapshotBefore.entries()) {
    assert.equal(
      fs.statSync(fpath).mtimeMs,
      mtimeBefore,
      `File cadangan/data ${fpath} tidak boleh berubah selama pengujian!`
    );
  }
  if (!hadGlobalWindow) {
    delete (globalThis as any).window;
  }
});

async function apiReq(
  pathname: string,
  options: {
    method?: string;
    token?: string | null;
    body?: any;
    headers?: Record<string, string>;
  } = {}
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  const res = await fetch(`${baseUrl}${pathname}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, data: json };
}

// =========================================================================
// 12 MANDATORY TEST SCENARIOS (TAHAP E)
// =========================================================================

test('1. Login dengan akun valid (Firebase ID Token + Trusted Role Resolution)', async () => {
  assert.equal(looksLikeJwt(TOKENS.admin), true);
  assert.equal(looksLikeJwt('cfa_tok_usr-1_fake'), false);
  assert.equal(looksLikeJwt('firebase_usr-1'), false);

  // Real verifyFirebaseIdToken rejects unauthenticated/fake tokens cleanly
  await assert.rejects(
    () => verifyFirebaseIdToken('cfa_tok_usr-1_fake'),
    (err: any) => err instanceof FirebaseAuthVerificationError && err.status === 401
  );

  // Master admin email resolves authoritatively to admin even without browser claims
  const resolvedAdmin = await resolveTrustedUserContext(
    makeDecodedToken('usr-master-uid', MASTER_ADMIN_EMAIL)
  );
  assert.equal(resolvedAdmin.role, 'admin');
  assert.equal(resolvedAdmin.status, 'approved');
  assert.equal(resolvedAdmin.name, MASTER_ADMIN_NAME);

  // Ordinary verified email without /admins or /staff record resolves strictly to parent
  const resolvedOrdinary = await resolveTrustedUserContext(
    makeDecodedToken('random-uid-123', 'wali.baru@gmail.com')
  );
  assert.equal(resolvedOrdinary.role, 'parent');

  const res = await apiReq('/api/auth/me', { token: TOKENS.parent1 });
  assert.equal(res.status, 200);
  assert.equal(res.data.user.id, 'parent-1');
  assert.equal(res.data.user.role, 'parent');
  assert.equal(res.data.user.emailVerified, true);
});

test('2. Login dengan token tidak valid & penonaktifan endpoint auth lama', async () => {
  const invalidTokens = [
    'not-a-jwt',
    'cfa_tok_usr-1_2026',
    'firebase_usr-1',
    TOKENS.wrongProject,
    TOKENS.invalidSig,
  ];

  for (const badToken of invalidTokens) {
    const res = await apiReq('/api/auth/me', { token: badToken });
    assert.equal(res.status, 401, `Expected 401 for token ${badToken}`);
  }

  // Legacy password/token endpoints must return 410 LEGACY_AUTH_DISABLED
  const legacyRoutes = [
    '/api/auth/login',
    '/api/auth/setup-admin',
    '/api/auth/recover-admin',
    '/api/auth/register-parent',
    '/api/auth/register-coach',
    '/api/auth/register-parent-athlete',
    '/api/parent/register',
  ];
  for (const route of legacyRoutes) {
    const res = await apiReq(route, {
      method: 'POST',
      body: { email: MASTER_ADMIN_EMAIL, password: 'any' },
    });
    assert.equal(res.status, 410, `Expected 410 for legacy route ${route}`);
    assert.equal(res.data.code, 'LEGACY_AUTH_DISABLED');
  }
});

test('3. Permintaan API tanpa token ditolak (401), rute publik non-sensitif tetap 200', async () => {
  const protectedGets = [
    '/api/auth/me',
    '/api/database',
    '/api/database/version',
    '/api/database/health-stats',
    '/api/database/recovery-snapshot-info',
    '/api/players',
    '/api/registrations',
    '/api/registrations/check-status/REG-2026-101',
    '/api/users',
    '/api/parent/audit-logs',
  ];

  for (const endpoint of protectedGets) {
    const noTokenRes = await apiReq(endpoint);
    assert.equal(noTokenRes.status, 401, `Expected 401 without token on ${endpoint}`);
    assert.equal(noTokenRes.data.code, 'UNAUTHORIZED');
  }

  const protectedPost = await apiReq('/api/sports-science/ai-calculator', {
    method: 'POST',
    body: { nama: 'Test', usia: 9, durationMinutes: 60, rpe: 5 },
  });
  assert.equal(protectedPost.status, 401);

  assert.equal(extractBearerToken({ authorization: 'Basic abc123' }), null);
  assert.equal(extractBearerToken({ authorization: 'Bearer    ' }), null);

  const pubInfo = await apiReq('/api/public/academy-info');
  assert.equal(pubInfo.status, 200);
  assert.equal(pubInfo.data.academyName, 'CASTINDO FOOTBALL ACADEMY');

  const setupStatus = await apiReq('/api/auth/admin-setup-status');
  assert.equal(setupStatus.status, 200);
});

test('4. Permintaan API dengan token kedaluwarsa, dicabut, atau belum verifikasi email', async () => {
  const expiredRes = await apiReq('/api/players', { token: TOKENS.expired });
  assert.equal(expiredRes.status, 401);
  assert.equal(expiredRes.data.code, 'TOKEN_EXPIRED');

  const revokedRes = await apiReq('/api/players', { token: TOKENS.revoked });
  assert.equal(revokedRes.status, 401);
  assert.equal(revokedRes.data.code, 'TOKEN_REVOKED');

  const disabledRes = await apiReq('/api/players', { token: TOKENS.disabled });
  assert.equal(disabledRes.status, 403);
  assert.equal(disabledRes.data.code, 'USER_DISABLED');

  const unverifiedRes = await apiReq('/api/auth/me', { token: TOKENS.unverifiedEmail });
  assert.equal(unverifiedRes.status, 403);
  assert.equal(unverifiedRes.data.code, 'EMAIL_NOT_VERIFIED');

  const rejectedRes = await apiReq('/api/auth/me', { token: TOKENS.rejectedUser });
  assert.equal(rejectedRes.status, 403);
  assert.equal(rejectedRes.data.code, 'ACCOUNT_REJECTED');
});

test('5. Percobaan memalsukan UID melalui header (x-user-id / x-uid) & body parentId', async () => {
  // Parent-1 tries spoofing admin UID in headers & query params
  const meSpoof = await apiReq('/api/auth/me?userId=usr-1', {
    token: TOKENS.parent1,
    headers: {
      'x-user-id': 'usr-1',
      'x-uid': 'usr-1',
      'x-role': 'admin',
    },
  });
  assert.equal(meSpoof.status, 200);
  assert.equal(meSpoof.data.user.id, 'parent-1');
  assert.equal(meSpoof.data.user.role, 'parent');

  // Cannot mutate admin account even with spoofed header
  const putSpoof = await apiReq('/api/users/usr-1', {
    method: 'PUT',
    token: TOKENS.parent1,
    headers: { 'x-user-id': 'usr-1' },
    body: { name: 'Hacked Admin' },
  });
  assert.equal(putSpoof.status, 403);

  // Creating registration with spoofed parentId + approved status must clamp to parent-1 + pending
  const createRegSpoof = await apiReq('/api/registrations', {
    method: 'POST',
    token: TOKENS.parent1,
    headers: { 'x-user-id': 'usr-1' },
    body: {
      parentId: 'parent-2',
      status: 'approved',
      approvedPlayerId: 'p-child-2',
      fullName: 'Anak Spoof Test',
      nickname: 'Spoof',
      birthPlace: 'Jakarta',
      birthDate: '2017-01-15',
      gender: 'Laki-laki',
      address: 'Jl. Uji 10',
      school: 'SDN Uji',
      schoolGrade: '3',
      primaryPosition: 'Bek',
      dominantFoot: 'Kanan',
      playingExperience: 'Baru mulai',
    },
  });
  assert.equal(createRegSpoof.status, 201);
  assert.equal(createRegSpoof.data.parentId, 'parent-1');
  assert.equal(createRegSpoof.data.status, 'pending');
  assert.equal(createRegSpoof.data.approvedPlayerId, undefined);
});

test('6. Percobaan mengubah role / status / linkedPlayerIds melalui request', async () => {
  // Parent tries escalating role to admin & linking another child via PUT /api/users/:id
  const parentEscalation = await apiReq('/api/users/parent-1', {
    method: 'PUT',
    token: TOKENS.parent1,
    body: {
      name: 'Budi Santoso Valid Update',
      role: 'admin',
      status: 'approved',
      linkedPlayerIds: ['p-child-1', 'p-child-2'],
      assignedTeamId: 'team-a',
      email: 'fakeadmin@gmail.com',
    },
  });
  assert.equal(parentEscalation.status, 200);
  assert.equal(parentEscalation.data.name, 'Budi Santoso Valid Update');
  assert.equal(parentEscalation.data.role, 'parent');
  assert.deepEqual(parentEscalation.data.linkedPlayerIds, ['p-child-1']);
  assert.equal(parentEscalation.data.email, 'budi.parent@gmail.com');

  // Coach tries escalating role to admin
  const coachEscalation = await apiReq('/api/users/coach-head', {
    method: 'PUT',
    token: TOKENS.headCoach,
    body: { role: 'admin', name: 'Coach Hadi Updated' },
  });
  assert.equal(coachEscalation.status, 200);
  assert.equal(coachEscalation.data.role, 'head_coach');

  // Pending coach applicant cannot access coaching write endpoints or player roster
  const pendingPlayers = await apiReq('/api/players', { token: TOKENS.pendingCoach });
  assert.equal(pendingPlayers.status, 200);
  assert.deepEqual(pendingPlayers.data, []);

  const pendingSession = await apiReq('/api/sessions', {
    method: 'POST',
    token: TOKENS.pendingCoach,
    body: { date: '2026-11-20', teamId: 'team-b', focus: 'Passing' },
  });
  assert.equal(pendingSession.status, 403);
});

test('7. Pengujian akses Administrator penuh & sanitasi password', async () => {
  const usersRes = await apiReq('/api/users', { token: TOKENS.admin });
  assert.equal(usersRes.status, 200);
  assert.ok(Array.isArray(usersRes.data) && usersRes.data.length >= 6);
  for (const u of usersRes.data) {
    assert.equal(u.password, undefined);
  }

  const healthRes = await apiReq('/api/database/health-stats', { token: TOKENS.admin });
  assert.equal(healthRes.status, 200);
  assert.ok(healthRes.data.playersCount >= 2);

  const snapRes = await apiReq('/api/database/recovery-snapshot-info', { token: TOKENS.admin });
  assert.equal(snapRes.status, 200);

  const createdPlayerRes = await apiReq('/api/players', {
    method: 'POST',
    token: TOKENS.admin,
    body: {
      fullName: 'Alvaro Putra',
      nickname: 'Alvaro',
      birthDate: '2016-06-15',
      teamId: 'team-a',
      primaryPosition: 'Kiper',
      dominantFoot: 'Kanan',
    },
  });
  assert.equal(createdPlayerRes.status, 201);
  assert.equal(createdPlayerRes.data.fullName, 'Alvaro Putra');

  const motorTestRes = await apiReq('/api/motor-tests', {
    method: 'POST',
    token: TOKENS.admin,
    body: { name: 'Sprint 20m', category: 'Kecepatan', unit: 'detik', higherIsBetter: false },
  });
  assert.equal(motorTestRes.status, 201);

  const approveRegRes = await apiReq('/api/registrations/reg-p2/approve', {
    method: 'POST',
    token: TOKENS.admin,
    body: { teamId: 'team-a', adminNotes: 'Lolos verifikasi admin' },
  });
  assert.equal(approveRegRes.status, 200);
  assert.equal(approveRegRes.data.success, true);
});

test('8. Pengujian akses Pelatih (Head Coach vs Assistant Coach vs batas Admin)', async () => {
  // Head coach sees players & can create training sessions
  const playersRes = await apiReq('/api/players', { token: TOKENS.headCoach });
  assert.equal(playersRes.status, 200);
  assert.ok(playersRes.data.length >= 2);

  const sessionRes = await apiReq('/api/sessions', {
    method: 'POST',
    token: TOKENS.headCoach,
    body: { date: '2026-11-18', teamId: 'team-b', focus: 'First Touch & Rondo 4v2' },
  });
  assert.equal(sessionRes.status, 201);

  // Coach can update ONLY the 4 allowed coaching fields on player
  const validCoachUpdate = await apiReq('/api/players/p-child-1', {
    method: 'PUT',
    token: TOKENS.headCoach,
    body: {
      coachNotes: 'Perkembangan passing meningkat pesat',
      individualTarget: 'Tingkatkan kontrol kaki kiri',
    },
  });
  assert.equal(validCoachUpdate.status, 200);
  assert.equal(validCoachUpdate.data.coachNotes, 'Perkembangan passing meningkat pesat');

  // Coach CANNOT alter protected roster fields (fullName, teamId, status, parentId)
  const illegalCoachUpdate = await apiReq('/api/players/p-child-1', {
    method: 'PUT',
    token: TOKENS.headCoach,
    body: { fullName: 'Nama Diubah Pelatih' },
  });
  assert.equal(illegalCoachUpdate.status, 403);

  // Coach CANNOT access admin-only endpoints or PII collections
  assert.equal((await apiReq('/api/players', { method: 'POST', token: TOKENS.headCoach, body: { fullName: 'X', birthDate: '2017-01-01', teamId: 'team-b' } })).status, 403);
  assert.equal((await apiReq('/api/players/p-child-1', { method: 'DELETE', token: TOKENS.headCoach })).status, 403);
  assert.equal((await apiReq('/api/registrations', { token: TOKENS.headCoach })).status, 403);
  assert.equal((await apiReq('/api/registrations/reg-p1/approve', { method: 'POST', token: TOKENS.headCoach, body: { teamId: 'team-b' } })).status, 403);
  assert.equal((await apiReq('/api/motor-tests', { method: 'POST', token: TOKENS.headCoach, body: { name: 'X', category: 'Y', unit: 's' } })).status, 403);
  assert.equal((await apiReq('/api/parent/invite-codes', { token: TOKENS.headCoach })).status, 403);
  assert.equal((await apiReq('/api/parent/link-requests', { token: TOKENS.headCoach })).status, 403);
  assert.equal((await apiReq('/api/parent/audit-logs', { token: TOKENS.headCoach })).status, 403);
  assert.equal((await apiReq('/api/database/recovery-snapshot-info', { token: TOKENS.headCoach })).status, 403);
  assert.equal((await apiReq('/api/database/sync-from-client', { method: 'POST', token: TOKENS.headCoach, body: {} })).status, 403);

  // Coach /api/users returns ONLY self & /api/database strips admin PII collections
  const coachUsers = await apiReq('/api/users', { token: TOKENS.headCoach });
  assert.equal(coachUsers.status, 200);
  assert.equal(coachUsers.data.length, 1);
  assert.equal(coachUsers.data[0].id, 'coach-head');

  const coachDb = await apiReq('/api/database', { token: TOKENS.headCoach });
  assert.equal(coachDb.status, 200);
  assert.equal(coachDb.data.users.length, 1);
  assert.deepEqual(coachDb.data.playerRegistrations, []);
  assert.deepEqual(coachDb.data.parentInviteCodes, []);
  assert.deepEqual(coachDb.data.parentLinkRequests, []);
  assert.deepEqual(coachDb.data.parentAuditLogs, []);

  // Promotion Review: Head Coach allowed, Assistant Coach denied (403)
  const promPayload = {
    playerId: 'p-child-1',
    reviewDate: '2026-11-18',
    coachesInvolved: ['Coach Hadi'],
    techUnderPressure: 4,
    tacticalPrinciplesTimA: 4,
    decisionMaking: 4,
    motorDemands: 4,
    performanceConsistency: 4,
    learningAttitude: 4,
    adaptabilityToIntensity: 4,
    observedEvidence: 'Siap diuji coba bersama Tim A',
    playerStrengths: 'Ketenangan',
    developmentNeeds: 'Kecepatan transisi',
    recommendation: 'Direkomendasikan trial Tim A',
    followUpPlan: 'Trial 2 minggu',
  };
  assert.equal((await apiReq('/api/promotion-reviews', { method: 'POST', token: TOKENS.assistantCoach, body: promPayload })).status, 403);
  assert.equal((await apiReq('/api/promotion-reviews', { method: 'POST', token: TOKENS.headCoach, body: promPayload })).status, 200);
});

test('9. Pengujian akses Orang Tua / Pengguna Biasa (Isolasi anak & blokir fitur staf/admin)', async () => {
  // Sees ONLY linked child
  const pList = await apiReq('/api/players', { token: TOKENS.parent1 });
  assert.equal(pList.status, 200);
  assert.equal(pList.data.length, 1);
  assert.equal(pList.data[0].id, 'p-child-1');

  assert.equal((await apiReq('/api/players/p-child-1', { token: TOKENS.parent1 })).status, 200);
  assert.equal((await apiReq('/api/players/p-child-2', { token: TOKENS.parent1 })).status, 403);

  // Scoped DB must hide promotionReviews, unpublished evaluations, invite codes, and other registrations
  const pDb = await apiReq('/api/database', { token: TOKENS.parent1 });
  assert.equal(pDb.status, 200);
  assert.deepEqual(pDb.data.promotionReviews, []);
  assert.deepEqual(pDb.data.parentInviteCodes, []);
  assert.equal(pDb.data.evaluations.find((e: any) => e.id === 'eval-draft-1'), undefined);
  assert.ok(pDb.data.playerRegistrations.every((r: any) => r.parentId === 'parent-1'));

  // Parent CANNOT access another family's registration or delete registrations
  assert.equal((await apiReq('/api/registrations/reg-p2', { token: TOKENS.parent1 })).status, 403);
  assert.equal((await apiReq('/api/registrations/check-status/REG-2026-102', { token: TOKENS.parent1 })).status, 403);
  assert.equal((await apiReq('/api/registrations/reg-p1', { method: 'DELETE', token: TOKENS.parent1 })).status, 403);

  // Duplicate check for non-admin strips matchedPlayer PII
  const dupCheck = await apiReq('/api/registrations/check-duplicate?fullName=Dimas%20Saputra&birthDate=2017-02-20', {
    token: TOKENS.parent1,
  });
  assert.equal(dupCheck.status, 200);
  assert.equal(dupCheck.data.isDuplicate, true);
  assert.equal(dupCheck.data.matchedPlayer, undefined);

  // Parent blocked from all staff/admin mutations
  assert.equal((await apiReq('/api/sessions', { method: 'POST', token: TOKENS.parent1, body: { date: '2026-11-20', teamId: 'team-b', focus: 'X' } })).status, 403);
  assert.equal((await apiReq('/api/evaluations', { method: 'POST', token: TOKENS.parent1, body: { playerId: 'p-child-1' } })).status, 403);
  assert.equal((await apiReq('/api/database/health-stats', { token: TOKENS.parent1 })).status, 403);
  assert.equal((await apiReq('/api/parent/invite-codes', { token: TOKENS.parent1 })).status, 403);
  assert.equal((await apiReq('/api/parent/child/p-child-2/basic-info', { method: 'PUT', token: TOKENS.parent1, body: { updates: { school: 'X' } } })).status, 403);
  assert.equal((await apiReq('/api/seed-demo', { method: 'POST', token: TOKENS.parent1 })).status, 403);
  assert.equal((await apiReq('/api/reset-data', { method: 'POST', token: TOKENS.parent1 })).status, 403);
});

test('10. Pengujian Logout dan Pemulihan Sesi (Client Auth Header & Cache Hygiene)', async () => {
  const originalUser = auth.currentUser;
  try {
    // Seed stale synthetic token in storage -> getAuthHeaders must ignore it
    safeStorage.setItem(AUTH_TOKEN_KEY, 'firebase_usr-1_stale');
    Object.defineProperty(auth, 'currentUser', { value: null, configurable: true });
    const headersWithoutUser = await getAuthHeaders(false);
    assert.equal(headersWithoutUser['Authorization'], undefined);

    // Simulate active Firebase session recovery -> getAuthHeaders fetches live JWT
    Object.defineProperty(auth, 'currentUser', {
      value: {
        uid: 'parent-1',
        getIdToken: async () => TOKENS.parent1,
      },
      configurable: true,
    });
    const restoredHeaders = await getAuthHeaders(false);
    assert.equal(restoredHeaders['Authorization'], `Bearer ${TOKENS.parent1}`);
    assert.equal(restoredHeaders['x-user-id'], undefined);

    // Simulate logout -> clear cache & null out Firebase user -> subsequent API call fails 401
    clearDatabaseCache();
    safeStorage.removeItem(AUTH_TOKEN_KEY);
    Object.defineProperty(auth, 'currentUser', { value: null, configurable: true });
    const postLogoutHeaders = await getAuthHeaders(false);
    assert.equal(postLogoutHeaders['Authorization'], undefined);

    const postLogoutRes = await fetch(`${baseUrl}/api/auth/me`, { headers: postLogoutHeaders });
    assert.equal(postLogoutRes.status, 401);
  } finally {
    Object.defineProperty(auth, 'currentUser', { value: originalUser, configurable: true });
    safeStorage.clearAppCache();
  }
});

test('11. Pengujian komunikasi Frontend-Backend (CORS + Token Refresh 401->200 Retry)', async () => {
  // Verify CORS preflight does NOT advertise x-user-id
  const optRes = await fetch(`${baseUrl}/api/players`, { method: 'OPTIONS' });
  assert.equal(optRes.status, 204);
  assert.equal(optRes.headers.get('access-control-allow-headers'), 'Content-Type, Authorization');

  const originalUser = auth.currentUser;
  let tokenCalls = 0;
  try {
    // First call returns expired token -> server replies 401 -> authenticatedFetch calls getIdToken(true) and retries with valid token -> 200 OK
    Object.defineProperty(auth, 'currentUser', {
      value: {
        uid: 'parent-1',
        getIdToken: async (forceRefresh?: boolean) => {
          tokenCalls++;
          return forceRefresh ? TOKENS.parent1 : TOKENS.expired;
        },
      },
      configurable: true,
    });

    const res = await authenticatedFetch(`${baseUrl}/api/auth/me`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.user.id, 'parent-1');
    assert.equal(tokenCalls, 2);
  } finally {
    Object.defineProperty(auth, 'currentUser', { value: originalUser, configurable: true });
    safeStorage.clearAppCache();
  }
});

test('12. Pengujian alur fitur utama aplikasi setelah autentikasi diperbarui', async () => {
  // 1) Admin generates invite code for Alvaro (created in test 7 or create fresh player)
  const pRes = await apiReq('/api/players', {
    method: 'POST',
    token: TOKENS.admin,
    body: {
      fullName: 'Bagas Kurnia',
      nickname: 'Bagas',
      birthDate: '2017-08-08',
      teamId: 'team-b',
      primaryPosition: 'Sayap',
      dominantFoot: 'Kanan',
    },
  });
  assert.equal(pRes.status, 201);
  const newPlayerId = pRes.data.id;

  const invRes = await apiReq('/api/parent/invite-codes', {
    method: 'POST',
    token: TOKENS.admin,
    body: { playerId: newPlayerId, relationship: 'Ayah' },
  });
  assert.equal(invRes.status, 201);
  const inviteCode = invRes.data.code;

  // 2) Parent1 uses invite code to link Bagas
  const linkRes = await apiReq('/api/parent/link-requests', {
    method: 'POST',
    token: TOKENS.parent1,
    body: {
      playerId: newPlayerId,
      relationship: 'Ayah',
      inviteCodeUsed: inviteCode,
    },
  });
  assert.equal(linkRes.status, 201);
  assert.equal(linkRes.data.status, 'approved');

  // 3) Parent1 updates linked child basic info
  const basicUpdateRes = await apiReq(`/api/parent/child/${encodeURIComponent(newPlayerId)}/basic-info`, {
    method: 'PUT',
    token: TOKENS.parent1,
    body: { updates: { school: 'SDN Harapan Bangsa', schoolGrade: '3B' } },
  });
  assert.equal(basicUpdateRes.status, 200);
  assert.equal(basicUpdateRes.data.school, 'SDN Harapan Bangsa');

  // 4) Head Coach records session + attendance + load + published evaluation + published motor test
  const sesRes = await apiReq('/api/sessions', {
    method: 'POST',
    token: TOKENS.headCoach,
    body: { date: '2026-11-19', teamId: 'team-b', focus: 'Finishing 1v1' },
  });
  assert.equal(sesRes.status, 201);
  const sesId = sesRes.data.id;

  const attRes = await apiReq('/api/attendance/batch', {
    method: 'POST',
    token: TOKENS.headCoach,
    body: { sessionId: sesId, records: [{ playerId: newPlayerId, status: 'present', actualMinutes: 75 }] },
  });
  assert.equal(attRes.status, 200);
  assert.ok(attRes.data.some((r: any) => r.playerId === newPlayerId && r.actualMinutes === 75));

  const loadRes = await apiReq('/api/training-load/batch', {
    method: 'POST',
    token: TOKENS.headCoach,
    body: { sessionId: sesId, records: [{ playerId: newPlayerId, actualDurationMinutes: 75, rpe: 6 }] },
  });
  assert.equal(loadRes.status, 200);
  const savedLoad = loadRes.data.find((r: any) => r.playerId === newPlayerId);
  assert.equal(savedLoad?.trainingLoad, 450);

  const evalPubRes = await apiReq('/api/evaluations', {
    method: 'POST',
    token: TOKENS.headCoach,
    body: {
      playerId: newPlayerId,
      date: '2026-11-19',
      context: 'Latihan',
      evaluatorName: 'Coach Hadi',
      dribblingScore: 4,
      passingScore: 4,
      ballControlScore: 4,
      firstTouchScore: 4,
      finishingScore: 4,
      ballShieldingScore: 3,
      oneVsOneScore: 4,
      bodyOrientationScore: 4,
      supportAfterPassScore: 4,
      spaceUtilizationScore: 3,
      decisionMakingScore: 4,
      attackingPositionScore: 4,
      defendingPositionScore: 3,
      transitionScore: 4,
      understanding7v7Score: 4,
      observedEvidence: 'Evaluasi resmi dipublikasikan ke wali',
      strengths: 'Akselerasi dan penyelesaian akhir',
      improvementFocus: 'Koordinasi bertahan',
      publishedToParents: true,
    },
  });
  assert.equal(evalPubRes.status, 200);

  // 5) Parent queries /api/database and sees newly linked Bagas + published evaluation + attendance + load
  const parentDbAfter = await apiReq('/api/database', { token: TOKENS.parent1 });
  assert.equal(parentDbAfter.status, 200);
  assert.ok(parentDbAfter.data.players.some((p: any) => p.id === newPlayerId));
  assert.ok(parentDbAfter.data.evaluations.some((e: any) => e.playerId === newPlayerId && e.publishedToParents === true));
  assert.ok(parentDbAfter.data.trainingLoadRecords.some((l: any) => l.playerId === newPlayerId && l.trainingLoad === 450));

  // 6) Authenticated Sports Scientist calculation
  const calcRes = await apiReq('/api/sports-science/ai-calculator', {
    method: 'POST',
    token: TOKENS.parent1,
    body: { nama: 'Bagas', usia: 9, durationMinutes: 75, rpe: 6, avgHr: 155 },
  });
  assert.equal(calcRes.status, 200);
  assert.equal(calcRes.data.hasil_kalkulasi.srpe_load_score, 450);
  assert.equal(calcRes.data.hasil_kalkulasi.status_beban, 'Optimal');
});

test('13. Pengujian CORS ketat: Allowlist origin sah, preflight OPTIONS, SSE, dan blokir origin asing', async () => {
  const prevAllowedOrigins = process.env.ALLOWED_ORIGINS;
  try {
    process.env.ALLOWED_ORIGINS = 'https://portal.castindo.ac.id, https://app.castindo.test/';
    const allowedSet = resolveAllowedOrigins();
    assert.equal(allowedSet.has('https://portal.castindo.ac.id'), true);
    assert.equal(allowedSet.has('https://app.castindo.test'), true);
    assert.equal(normalizeOrigin('*'), null);

    // 1) Preflight OPTIONS dari origin sah
    const validOrigin = 'https://ais-dev-2omz5uxocvow7of3uvthxe-914986091414.asia-southeast1.run.app';
    const optAllowed = await fetch(`${baseUrl}/api/players`, {
      method: 'OPTIONS',
      headers: {
        Origin: validOrigin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Authorization, Content-Type',
      },
    });
    assert.equal(optAllowed.status, 204);
    assert.equal(optAllowed.headers.get('access-control-allow-origin'), validOrigin);
    assert.notEqual(optAllowed.headers.get('access-control-allow-origin'), '*');
    assert.equal(optAllowed.headers.get('vary'), 'Origin');
    assert.equal(optAllowed.headers.get('access-control-allow-headers'), 'Content-Type, Authorization');

    // 2) Permintaan terautentikasi dari origin env ALLOWED_ORIGINS
    const envOriginRes = await apiReq('/api/auth/me', {
      token: TOKENS.parent1,
      headers: { Origin: 'https://portal.castindo.ac.id' },
    });
    assert.equal(envOriginRes.status, 200);
    assert.equal(envOriginRes.headers.get('access-control-allow-origin'), 'https://portal.castindo.ac.id');

    // 3) Preflight OPTIONS & request dari origin asing ditolak (403) tanpa header CORS
    const evilOrigin = 'https://evil-attacker.example';
    const optBlocked = await fetch(`${baseUrl}/api/players`, {
      method: 'OPTIONS',
      headers: { Origin: evilOrigin },
    });
    assert.equal(optBlocked.status, 403);
    assert.equal(optBlocked.headers.get('access-control-allow-origin'), null);

    const apiBlocked = await apiReq('/api/public/academy-info', {
      headers: { Origin: evilOrigin },
    });
    assert.equal(apiBlocked.status, 403);
    assert.equal(apiBlocked.data.code, 'CORS_ORIGIN_FORBIDDEN');
    assert.equal(apiBlocked.headers.get('access-control-allow-origin'), null);

    // 4) SSE /api/database/events tidak mengirim wildcard '*'
    const sseController = new AbortController();
    const sseRes = await fetch(`${baseUrl}/api/database/events`, {
      headers: {
        Authorization: `Bearer ${TOKENS.headCoach}`,
        Origin: validOrigin,
      },
      signal: sseController.signal,
    });
    assert.equal(sseRes.status, 200);
    assert.equal(sseRes.headers.get('access-control-allow-origin'), validOrigin);
    assert.notEqual(sseRes.headers.get('access-control-allow-origin'), '*');
    sseController.abort();
  } finally {
    if (prevAllowedOrigins === undefined) {
      delete process.env.ALLOWED_ORIGINS;
    } else {
      process.env.ALLOWED_ORIGINS = prevAllowedOrigins;
    }
  }
});

test('14. Pengujian Firebase Admin SDK: Singleton App, Konfigurasi Proyek, ADC/Revocation & Error Aman', async () => {
  assert.equal(FIREBASE_PROJECT_ID, 'infra-scanner-hpthm');
  assert.equal(
    FIREBASE_DATABASE_ID,
    'ai-studio-castindofootball-9a3b526f-d73a-4f0c-9ca9-5dde1fce2e6a'
  );

  // Repeated calls never initialize duplicate Firebase Admin apps
  const app1 = getFirebaseAdminApp();
  const app2 = getFirebaseAdminApp();
  assert.equal(app1, app2);
  assert.equal(getApps().length, 1);

  const summary = getFirebaseAdminConfigSummary();
  assert.equal(summary.projectId, FIREBASE_PROJECT_ID);
  assert.equal(summary.databaseId, FIREBASE_DATABASE_ID);
  assert.equal(summary.revocationCheckEnabled, true);
  assert.equal((summary as any).privateKey, undefined);

  // Strict revocation mode surfaces safe 503 config error without leaking secrets
  const prevRequireRev = process.env.FIREBASE_REQUIRE_REVOCATION_CHECK;
  try {
    process.env.FIREBASE_REQUIRE_REVOCATION_CHECK = 'true';
    await assert.rejects(
      () => verifyFirebaseIdToken(TOKENS.invalidSig, true),
      (err: any) => {
        if (!(err instanceof FirebaseAuthVerificationError)) return false;
        assert.ok(err.status === 401 || err.status === 503);
        assert.equal(err.message.includes('PRIVATE KEY'), false);
        return true;
      }
    );
  } finally {
    if (prevRequireRev === undefined) {
      delete process.env.FIREBASE_REQUIRE_REVOCATION_CHECK;
    } else {
      process.env.FIREBASE_REQUIRE_REVOCATION_CHECK = prevRequireRev;
    }
  }

  // Missing UID or unverified email is rejected cleanly in authMiddleware even with custom verifyIdToken
  const missingUidResult = await authenticateFirebaseRequest(
    { headers: { authorization: `Bearer ${TOKENS.admin}` } },
    {
      verifyIdToken: async () => ({ ...makeDecodedToken('', MASTER_ADMIN_EMAIL), uid: '' }),
    }
  );
  assert.equal(missingUidResult.ok, false);
  if (!missingUidResult.ok) {
    assert.equal(missingUidResult.status, 401);
  }
});

test('15. Audit integritas firestore.rules, blueprint, bebas wildcard CORS & keutuhan firebase-applet-config.json', async () => {
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
  assert.ok(rulesText.includes('match /{document=**} {\n      allow read, write: if false;\n    }'));
  assert.equal(/allow\s+read,\s*write:\s*if\s+true\s*;/.test(rulesText), false);
  assert.ok(rulesText.includes('isVerifiedUser()'));
  assert.ok(rulesText.includes('publishedToParents == true'));
  assert.ok(rulesText.includes('isHeadCoachOrAdmin()'));
  assert.ok(rulesText.includes('isValidOptionalScore1to4'));
  assert.ok(rulesText.includes('existing().isUsed == false || existing().usedByParentId == request.auth.uid'));

  const apiPluginText = fs.readFileSync(path.resolve(process.cwd(), 'server/apiPlugin.ts'), 'utf-8');
  assert.equal(apiPluginText.includes("'Access-Control-Allow-Origin', '*'"), false);
  assert.equal(apiPluginText.includes("'Access-Control-Allow-Origin': '*'"), false);

  const appletConfig = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf-8')
  );
  assert.equal(appletConfig.projectId, 'infra-scanner-hpthm');
  assert.equal(
    appletConfig.firestoreDatabaseId,
    'ai-studio-castindofootball-9a3b526f-d73a-4f0c-9ca9-5dde1fce2e6a'
  );
});

