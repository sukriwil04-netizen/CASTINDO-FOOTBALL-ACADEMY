import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DecodedIdToken } from 'firebase-admin/auth';

import {
  compareSemver,
  isNewerVersion,
  isValidSemver,
  isVersionBelowMinimum,
  normalizeSemver,
  suggestNextMinorVersion,
  suggestNextPatchVersion,
} from '../src/config/appVersion.ts';
import {
  clearStaticAssetCachesOnly,
  evaluateAppUpdateState,
  evaluateBuildManifestSync,
  getSnoozedUpdate,
  saveSnoozedUpdate,
  applySafeAppUpdate,
  SW_RELOAD_GUARD_KEY,
} from '../src/utils/appUpdateEvaluator.ts';
import {
  evaluateAndroidApkUpdate,
  evaluateIosNativeUpdate,
} from '../src/services/nativeUpdateService.ts';
import { AppVersionStore, getDeployedBuildMetadata } from '../server/versionStore.ts';
import { createAcademyApiMiddleware } from '../server/apiPlugin.ts';
import { DatabaseStore } from '../server/database.ts';
import { AuthDependencies } from '../server/authMiddleware.ts';
import {
  FIREBASE_PROJECT_ID,
  MASTER_ADMIN_EMAIL,
  MASTER_ADMIN_NAME,
  VerifiedUserContext,
} from '../server/firebaseAdmin.ts';
import { createEmptyDatabase } from '../src/utils/initialData.ts';
import { AUTH_TOKEN_KEY, AUTH_USER_KEY, AUTH_USER_OBJECT_KEY } from '../src/services/api.ts';
import { safeStorage } from '../src/utils/safeStorage.ts';

const TOKENS = {
  admin: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJhZG1pbi11aWQifQ.sig_admin',
  coach: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJjb2FjaC11aWQifQ.sig_coach',
  parent: 'eyJhbGciOiJSUzI1NiJ9.eyJ1aWQiOiJwYXJlbnQtdWlkIn0.sig_parent',
};

function makeDecoded(uid: string, email: string): DecodedIdToken {
  const nowSec = Math.floor(Date.now() / 1000);
  return {
    uid,
    sub: uid,
    email,
    email_verified: true,
    aud: FIREBASE_PROJECT_ID,
    iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    iat: nowSec - 30,
    exp: nowSec + 3600,
    auth_time: nowSec - 30,
    firebase: { identities: { email: [email] }, sign_in_provider: 'google.com' },
  } as DecodedIdToken;
}

let tmpDir = '';
let versionStoreFile = '';
let versionStore: AppVersionStore;
let server: http.Server;
let baseUrl = '';

before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'castindo-update-test-'));
  versionStoreFile = path.join(tmpDir, 'app_version.json');
  versionStore = new AppVersionStore({ filePath: versionStoreFile });

  const isolatedDb = DatabaseStore.createInMemoryForTest(createEmptyDatabase());

  const authDeps: AuthDependencies = {
    verifyIdToken: async (idToken: string) => {
      if (idToken === TOKENS.admin) return makeDecoded('admin-uid', MASTER_ADMIN_EMAIL);
      if (idToken === TOKENS.coach) return makeDecoded('coach-uid', 'coach@gmail.com');
      if (idToken === TOKENS.parent) return makeDecoded('parent-uid', 'parent@gmail.com');
      throw new Error('Token invalid');
    },
    resolveUserContext: async (decoded: DecodedIdToken): Promise<VerifiedUserContext> => {
      if (decoded.uid === 'admin-uid') {
        return {
          uid: decoded.uid,
          id: decoded.uid,
          email: MASTER_ADMIN_EMAIL,
          emailVerified: true,
          name: MASTER_ADMIN_NAME,
          role: 'admin',
          status: 'approved',
          assignedTeamId: 'team-b',
          linkedPlayerIds: [],
        };
      }
      if (decoded.uid === 'coach-uid') {
        return {
          uid: decoded.uid,
          id: decoded.uid,
          email: 'coach@gmail.com',
          emailVerified: true,
          name: 'Coach Hadi',
          role: 'head_coach',
          status: 'approved',
          assignedTeamId: 'team-b',
          linkedPlayerIds: [],
        };
      }
      return {
        uid: decoded.uid,
        id: decoded.uid,
        email: 'parent@gmail.com',
        emailVerified: true,
        name: 'Wali Murid',
        role: 'parent',
        status: 'approved',
        linkedPlayerIds: ['pl-1'],
      };
    },
  };

  const middleware = createAcademyApiMiddleware({
    authDeps,
    dbStore: isolatedDb,
    versionStore,
  });

  server = http.createServer((req, res) => {
    middleware(req, res, () => {
      res.statusCode = 404;
      res.end('Not found');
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
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (tmpDir && fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('1. SemVer parser, comparator, and bump suggestions work accurately', () => {
  assert.equal(isValidSemver('2.1.0'), true);
  assert.equal(isValidSemver('v2.1.3'), true);
  assert.equal(isValidSemver('not-a-version'), false);
  assert.equal(normalizeSemver('v2.1.0'), '2.1.0');

  assert.equal(compareSemver('2.1.0', '2.0.0') > 0, true);
  assert.equal(compareSemver('2.10.0', '2.2.0') > 0, true);
  assert.equal(compareSemver('2.2.0', '2.2.0-rc.1') > 0, true);
  assert.equal(compareSemver('2.1.0', '2.1.0'), 0);

  assert.equal(isNewerVersion('2.2.0', '2.1.0'), true);
  assert.equal(isNewerVersion('2.1.0', '2.1.0'), false);
  assert.equal(isNewerVersion('2.0.9', '2.1.0'), false);

  assert.equal(isVersionBelowMinimum('1.9.0', '2.0.0'), true);
  assert.equal(isVersionBelowMinimum('2.1.0', '2.0.0'), false);

  assert.equal(suggestNextPatchVersion('2.1.0'), '2.1.1');
  assert.equal(suggestNextMinorVersion('2.1.3'), '2.2.0');
});

test('2. GET /api/app-version is public with strict no-cache headers', async () => {
  const res = await fetch(`${baseUrl}/api/app-version`);
  assert.equal(res.status, 200);
  const cc = res.headers.get('cache-control') || '';
  assert.match(cc, /no-store/);
  assert.match(cc, /no-cache/);
  assert.match(cc, /must-revalidate/);

  const body = await res.json();
  assert.equal(body.version, '2.1.0');
  assert.ok(Array.isArray(body.changelog) && body.changelog.length >= 1);
  assert.ok(typeof body.serverTime === 'string');
});

test('3. POST /api/app-version enforces Admin-only RBAC and validates payload', async () => {
  // Unauthenticated -> 401
  const unauthRes = await fetch(`${baseUrl}/api/app-version`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: '2.2.0', changelog: ['Test'] }),
  });
  assert.equal(unauthRes.status, 401);

  // Coach -> 403
  const coachRes = await fetch(`${baseUrl}/api/app-version`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKENS.coach}`,
    },
    body: JSON.stringify({ version: '2.2.0', changelog: ['Test'] }),
  });
  assert.equal(coachRes.status, 403);

  // Parent -> 403
  const parentRes = await fetch(`${baseUrl}/api/app-version`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKENS.parent}`,
    },
    body: JSON.stringify({ version: '2.2.0', changelog: ['Test'] }),
  });
  assert.equal(parentRes.status, 403);

  // Admin with invalid semver -> 400
  const invalidRes = await fetch(`${baseUrl}/api/app-version`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKENS.admin}`,
    },
    body: JSON.stringify({ version: 'invalid', changelog: ['Test'] }),
  });
  assert.equal(invalidRes.status, 400);

  // Admin publishes valid v2.2.0 -> 200 and persisted cleanly
  const publishRes = await fetch(`${baseUrl}/api/app-version`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKENS.admin}`,
    },
    body: JSON.stringify({
      version: '2.2.0',
      releaseDate: '2026-11-18',
      changelog: [
        'Peningkatan laporan LTAD dan ekspor PDF rapor orang tua',
        'Perbaikan responsivitas tampilan tablet',
      ],
      mandatory: false,
      androidApk: {
        latestVersionName: '2.2.0',
        latestVersionCode: 20200,
        minSupportedVersionCode: 20100,
        distributionChannel: 'signed_apk',
        apkUrl: 'https://downloads.castindofa.id/app-release-2.2.0.apk',
        sha256: 'abc123def456',
      },
      iosNative: {
        latestVersion: '2.2.0',
        distributionChannel: 'app_store',
        appStoreUrl: 'https://apps.apple.com/id/app/castindo-cfa/id1234567890',
      },
    }),
  });
  assert.equal(publishRes.status, 200);
  const published = await publishRes.json();
  assert.equal(published.success, true);
  assert.equal(published.manifest.version, '2.2.0');
  assert.equal(published.manifest.updatedBy, MASTER_ADMIN_NAME);

  // Verify persisted on disk
  const persisted = JSON.parse(fs.readFileSync(versionStoreFile, 'utf-8'));
  assert.equal(persisted.version, '2.2.0');
  assert.equal(persisted.changelog.length, 2);

  // Verify GET /api/app-version/android-manifest reflects latest update
  const androidRes = await fetch(`${baseUrl}/api/app-version/android-manifest`);
  assert.equal(androidRes.status, 200);
  const androidManifest = await androidRes.json();
  assert.equal(androidManifest.latestVersionName, '2.2.0');
  assert.equal(androidManifest.latestVersionCode, 20200);
  assert.equal(androidManifest.distributionChannel, 'signed_apk');
  assert.match(androidManifest.securityNotice, /ACTION_INSTALL_PACKAGE|Google Play/);
});

test('4. Upgrade simulation (v2.1.0 -> v2.2.0): notification, Perbarui Sekarang, Nanti, and auth/data preservation', async () => {
  // Up to date -> unobtrusive / silent
  const upToDate = evaluateAppUpdateState({
    currentVersion: '2.2.0',
    remoteManifest: {
      version: '2.2.0',
      releaseDate: '2026-11-18',
      changelog: ['Sudah terbaru'],
      mandatory: false,
    },
    hasSwUpdate: false,
  });
  assert.equal(upToDate.isUpdateAvailable, false);
  assert.equal(upToDate.shouldShowNotification, false);

  // Client is still running old v2.1.0 -> Notification triggers cleanly
  const outdated = evaluateAppUpdateState({
    currentVersion: '2.1.0',
    remoteManifest: {
      version: '2.2.0',
      releaseDate: '2026-11-18',
      changelog: ['Fitur pembaruan otomatis aktif', 'Optimasi jadwal sesi 7v7'],
      mandatory: false,
    },
    hasSwUpdate: true,
  });
  assert.equal(outdated.isUpdateAvailable, true);
  assert.equal(outdated.shouldShowNotification, true);
  assert.equal(outdated.latestVersion, '2.2.0');
  assert.equal(outdated.changelog.length, 2);

  // User clicks "Nanti" -> optional banner hides for snoozed version
  saveSnoozedUpdate('2.2.0', 1000);
  const snoozedRecord = getSnoozedUpdate(2000);
  assert.equal(snoozedRecord?.version, '2.2.0');

  const snoozedOptional = evaluateAppUpdateState({
    currentVersion: '2.1.0',
    remoteManifest: {
      version: '2.2.0',
      releaseDate: '2026-11-18',
      changelog: ['Fitur baru'],
      mandatory: false,
    },
    hasSwUpdate: true,
    snoozedVersion: '2.2.0',
  });
  assert.equal(snoozedOptional.isUpdateAvailable, true);
  assert.equal(snoozedOptional.shouldShowNotification, false);

  // Mandatory update cannot be suppressed permanently by snooze
  const mandatoryState = evaluateAppUpdateState({
    currentVersion: '2.0.0',
    remoteManifest: {
      version: '2.2.0',
      minimumSupportedVersion: '2.1.0',
      releaseDate: '2026-11-18',
      changelog: ['Pembaruan keamanan wajib'],
      mandatory: false,
    },
    hasSwUpdate: false,
    snoozedVersion: '2.2.0',
  });
  assert.equal(mandatoryState.isMandatory, true);
  assert.equal(mandatoryState.shouldShowNotification, true);

  // Simulate Auth Token & User Session in safeStorage + mock CacheStorage during "Perbarui Sekarang"
  const fakeToken = TOKENS.admin;
  safeStorage.setItem(AUTH_TOKEN_KEY, fakeToken);
  safeStorage.setItem(AUTH_USER_KEY, 'admin-uid');
  safeStorage.setItem(AUTH_USER_OBJECT_KEY, JSON.stringify({ id: 'admin-uid', role: 'admin' }));

  const deletedCaches: string[] = [];
  const preservedCaches: string[] = [];
  const originalWindow = (globalThis as any).window;
  (globalThis as any).window = {
    caches: {
      keys: async () => ['workbox-precache-v2-old', 'firebase-user-media', 'google-fonts-cache'],
      delete: async (name: string) => {
        deletedCaches.push(name);
        return true;
      },
    },
  };

  let swUpdateCalled = false;
  let reloadCount = 0;
  let noWaitingResult: Awaited<ReturnType<typeof applySafeAppUpdate>> | null = null;
  let waitingResult: Awaited<ReturnType<typeof applySafeAppUpdate>> | null = null;
  try {
    const cleaned = await clearStaticAssetCachesOnly();
    assert.deepEqual(cleaned, ['workbox-precache-v2-old']);

    // Without a waiting Service Worker, applySafeAppUpdate must NOT reload or claim success
    noWaitingResult = await applySafeAppUpdate({
      targetVersion: '2.2.0',
      hasWaitingWorker: false,
      reloadFn: () => {
        reloadCount += 1;
      },
    });
    assert.equal(noWaitingResult.applied, false);
    assert.equal(noWaitingResult.reason, 'no_waiting_worker');
    assert.equal(reloadCount, 0);

    // With a waiting Service Worker, passes reloadPage=false so vite-plugin-pwa won't double reload,
    // then executes ONE controlled reload.
    waitingResult = await applySafeAppUpdate({
      targetVersion: '2.2.0',
      hasWaitingWorker: true,
      skipReloadGuard: true,
      updateSW: async (reloadPage) => {
        assert.equal(reloadPage, false);
        swUpdateCalled = true;
      },
      reloadFn: () => {
        reloadCount += 1;
      },
    });
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = originalWindow;
    }
  }

  assert.equal(waitingResult?.applied, true);
  assert.equal(swUpdateCalled, true);
  assert.equal(reloadCount, 1);
  assert.equal(deletedCaches.includes('firebase-user-media'), false);
  assert.equal(deletedCaches.includes('google-fonts-cache'), false);
  assert.equal(preservedCaches.length, 0);

  // Verify auth tokens and user data remain completely preserved after update!
  assert.equal(safeStorage.getItem(AUTH_TOKEN_KEY), fakeToken);
  assert.equal(safeStorage.getItem(AUTH_USER_KEY), 'admin-uid');
  assert.match(safeStorage.getItem(AUTH_USER_OBJECT_KEY) || '', /admin-uid/);
});

test('5. Cross-platform Android APK & iOS Native evaluation handles channels safely', async () => {
  const androidRes = await fetch(`${baseUrl}/api/app-version/android-manifest`);
  const androidManifest = await androidRes.json();

  // Outdated signed APK wrapper -> prompts legitimate HTTPS download + OS installer (no fake silent claim)
  const signedEval = evaluateAndroidApkUpdate(androidManifest, 20100);
  assert.equal(signedEval.updateAvailable, true);
  assert.equal(signedEval.actionStrategy, 'prompt_user_installer');
  assert.equal(signedEval.sha256, 'abc123def456');

  // Up-to-date APK
  const currentApkEval = evaluateAndroidApkUpdate(androidManifest, 20200);
  assert.equal(currentApkEval.updateAvailable, false);
  assert.equal(currentApkEval.actionStrategy, 'up_to_date');

  // Unsafe javascript: URL sanitized out
  const unsafeEval = evaluateAndroidApkUpdate(
    {
      latestVersionName: '2.3.0',
      latestVersionCode: 20300,
      minSupportedVersionCode: 20100,
      distributionChannel: 'signed_apk',
      apkUrl: 'javascript:alert(1)',
    },
    20100
  );
  assert.equal(unsafeEval.apkUrl, '');

  // iOS App Store evaluation
  const verRes = await fetch(`${baseUrl}/api/app-version`);
  const fullManifest = await verRes.json();
  const iosEval = evaluateIosNativeUpdate(fullManifest, '2.1.0');
  assert.equal(iosEval.updateAvailable, true);
  assert.equal(iosEval.actionStrategy, 'open_app_store');
  assert.match(iosEval.appStoreUrl, /^https:\/\/apps\.apple\.com\//);
});

test('6. Android In-App APK Update: wrapper detection, TWA exclusion, package & signature mismatch protection', async () => {
  const {
    detectAndroidHostRuntime,
    getInstalledAndroidApkIdentity,
  } = await import('../src/services/nativeUpdateService.ts');

  // 1) TWA runtime must NEVER trigger .apk sideload installer even if manifest uses signed_apk
  const twaRuntime = detectAndroidHostRuntime({
    document: { referrer: 'android-app://com.android.chrome' },
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14)' },
  });
  assert.equal(twaRuntime, 'twa');

  const twaEval = evaluateAndroidApkUpdate(
    {
      appId: 'id.castindofa.academy',
      latestVersionName: '2.3.0',
      latestVersionCode: 20300,
      minSupportedVersionCode: 20100,
      distributionChannel: 'signed_apk',
      apkUrl: 'https://downloads.castindofa.id/app-2.3.0.apk',
    },
    20100,
    ['Pembaruan'],
    { runtime: 'twa', appId: 'id.castindofa.academy', versionCode: 20100 }
  );
  assert.equal(twaEval.actionStrategy, 'pwa_sw_update');
  assert.equal(twaEval.securityBlockedReason, 'TWA_USE_PWA_ONLY');
  assert.equal(twaEval.apkUrl, '');

  // 2) Capacitor wrapper detection reads actual installed identity without fabrication
  const capIdentity = await getInstalledAndroidApkIdentity({
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        CastindoApkUpdater: {
          getAppInfo: async () => ({
            appId: 'id.castindofa.academy',
            versionName: '2.1.0',
            versionCode: 20100,
            signerSha256: 'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99',
            canRequestPackageInstalls: true,
          }),
          installVerifiedApk: async () => ({ status: 'launched' }),
        },
      },
    },
  });
  assert.equal(capIdentity.runtime, 'capacitor');
  assert.equal(capIdentity.appId, 'id.castindofa.academy');
  assert.equal(capIdentity.versionCode, 20100);
  assert.equal(capIdentity.hasNativeInstallerBridge, true);

  // 3) Package name mismatch is strictly rejected
  const pkgMismatchEval = evaluateAndroidApkUpdate(
    {
      appId: 'id.fake.clone',
      latestVersionName: '2.3.0',
      latestVersionCode: 20300,
      minSupportedVersionCode: 20100,
      distributionChannel: 'signed_apk',
      apkUrl: 'https://downloads.castindofa.id/app-2.3.0.apk',
    },
    20100,
    [],
    capIdentity
  );
  assert.equal(pkgMismatchEval.updateAvailable, false);
  assert.equal(pkgMismatchEval.securityBlockedReason, 'PACKAGE_NAME_MISMATCH');

  // 4) Signing certificate mismatch is strictly rejected
  const sigMismatchEval = evaluateAndroidApkUpdate(
    {
      appId: 'id.castindofa.academy',
      latestVersionName: '2.3.0',
      latestVersionCode: 20300,
      minSupportedVersionCode: 20100,
      distributionChannel: 'signed_apk',
      apkUrl: 'https://downloads.castindofa.id/app-2.3.0.apk',
      expectedSignerSha256: '11'.repeat(32),
    },
    20100,
    [],
    capIdentity
  );
  assert.equal(sigMismatchEval.updateAvailable, false);
  assert.equal(sigMismatchEval.securityBlockedReason, 'SIGNATURE_MISMATCH');
});

test('7. HTTPS APK download progress, real SHA-256 verification, offline/failure/cancel & OS installer handoff', async () => {
  const {
    computeArrayBufferSha256,
    downloadAndVerifyApkUpdate,
    installVerifiedApkWithBridge,
  } = await import('../src/services/nativeUpdateService.ts');

  const apkPayload = new TextEncoder().encode('CASTINDO_MOCK_SIGNED_APK_BINARY_V2_3_0');
  const validSha256 = await computeArrayBufferSha256(apkPayload);
  const progressEvents: number[] = [];

  const mockFetchOk = (async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(apkPayload.slice(0, 16));
        controller.enqueue(apkPayload.slice(16));
        controller.close();
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { 'Content-Length': String(apkPayload.byteLength) },
    });
  }) as unknown as typeof fetch;

  // 1) Happy path download + SHA-256 verification + progress callbacks
  const okResult = await downloadAndVerifyApkUpdate({
    apkUrl: 'https://cdn.castindofa.id/releases/castindo-2.3.0.apk',
    expectedSha256: validSha256,
    expectedAppId: 'id.castindofa.academy',
    installedAppId: 'id.castindofa.academy',
    expectedSignerSha256: 'aa'.repeat(32),
    installedSignerSha256: 'AA'.repeat(32),
    fetchFn: mockFetchOk,
    onProgress: (p) => progressEvents.push(p.percent),
  });
  assert.equal(okResult.ok, true);
  assert.equal(okResult.sha256Hex, validSha256);
  assert.ok(progressEvents.includes(100));

  // 2) SHA-256 mismatch rejects tampered APK
  const badShaResult = await downloadAndVerifyApkUpdate({
    apkUrl: 'https://cdn.castindofa.id/releases/castindo-2.3.0.apk',
    expectedSha256: 'ff'.repeat(32),
    fetchFn: mockFetchOk,
  });
  assert.equal(badShaResult.ok, false);
  assert.equal(badShaResult.errorCode, 'SHA256_MISMATCH');

  // 3) Network failure / HTTP 500 returns clean error without crashing
  const failFetch = (async () => new Response('Server error', { status: 500 })) as unknown as typeof fetch;
  const httpErrResult = await downloadAndVerifyApkUpdate({
    apkUrl: 'https://cdn.castindofa.id/releases/castindo-2.3.0.apk',
    expectedSha256: validSha256,
    fetchFn: failFetch,
  });
  assert.equal(httpErrResult.ok, false);
  assert.equal(httpErrResult.errorCode, 'NETWORK_ERROR');

  // 4) Offline condition blocks cleanly
  const origNav = (globalThis as any).navigator;
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: false },
    configurable: true,
  });
  try {
    const offlineResult = await downloadAndVerifyApkUpdate({
      apkUrl: 'https://cdn.castindofa.id/releases/castindo-2.3.0.apk',
      expectedSha256: validSha256,
      fetchFn: mockFetchOk,
    });
    assert.equal(offlineResult.ok, false);
    assert.equal(offlineResult.errorCode, 'OFFLINE');
  } finally {
    if (origNav !== undefined) {
      Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
    }
  }

  // 5) Abort / user cancellation stops cleanly
  const ac = new AbortController();
  ac.abort();
  const abortedResult = await downloadAndVerifyApkUpdate({
    apkUrl: 'https://cdn.castindofa.id/releases/castindo-2.3.0.apk',
    expectedSha256: validSha256,
    signal: ac.signal,
    fetchFn: (async () => {
      throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
    }) as unknown as typeof fetch,
  });
  assert.equal(abortedResult.ok, false);
  assert.equal(abortedResult.errorCode, 'ABORTED');

  // 6) Package name & signature mismatch rejected inside download gate too
  const pkgBad = await downloadAndVerifyApkUpdate({
    apkUrl: 'https://cdn.castindofa.id/releases/castindo-2.3.0.apk',
    expectedSha256: validSha256,
    expectedAppId: 'id.other.app',
    installedAppId: 'id.castindofa.academy',
    fetchFn: mockFetchOk,
  });
  assert.equal(pkgBad.errorCode, 'PACKAGE_NAME_MISMATCH');

  const sigBad = await downloadAndVerifyApkUpdate({
    apkUrl: 'https://cdn.castindofa.id/releases/castindo-2.3.0.apk',
    expectedSha256: validSha256,
    expectedSignerSha256: '11'.repeat(32),
    installedSignerSha256: '22'.repeat(32),
    fetchFn: mockFetchOk,
  });
  assert.equal(sigBad.errorCode, 'SIGNATURE_MISMATCH');

  // 7) OS permission check & explicit OS installer confirmation (no silent install)
  const permMissing = await installVerifiedApkWithBridge({
    bridge: {
      canRequestPackageInstalls: async () => false,
      installVerifiedApk: async () => ({ status: 'launched' }),
    },
    apkUrl: 'https://cdn.castindofa.id/releases/castindo-2.3.0.apk',
    sha256Hex: validSha256,
    expectedAppId: 'id.castindofa.academy',
    versionCode: 20300,
    versionName: '2.3.0',
    bytes: apkPayload,
  });
  assert.equal(permMissing.ok, false);
  assert.equal(permMissing.status, 'permission_required');

  const userCancelInstall = await installVerifiedApkWithBridge({
    bridge: {
      canRequestPackageInstalls: async () => true,
      installVerifiedApk: async () => ({ status: 'cancelled' }),
    },
    apkUrl: 'https://cdn.castindofa.id/releases/castindo-2.3.0.apk',
    sha256Hex: validSha256,
    expectedAppId: 'id.castindofa.academy',
    versionCode: 20300,
    versionName: '2.3.0',
    bytes: apkPayload,
  });
  assert.equal(userCancelInstall.ok, false);
  assert.equal(userCancelInstall.errorCode, 'USER_CANCELLED');

  const launchedInstall = await installVerifiedApkWithBridge({
    bridge: {
      canRequestPackageInstalls: async () => true,
      installVerifiedApk: async () => ({ status: 'launched' }),
    },
    apkUrl: 'https://cdn.castindofa.id/releases/castindo-2.3.0.apk',
    sha256Hex: validSha256,
    expectedAppId: 'id.castindofa.academy',
    versionCode: 20300,
    versionName: '2.3.0',
    bytes: apkPayload,
  });
  assert.equal(launchedInstall.ok, true);
  assert.equal(launchedInstall.status, 'launched');
});

test('8. Server versionStore enforces monotonic versionCode, HTTPS APK URL & Firestore save guard waits safely', async () => {
  const { setActiveFirestoreSaveState } = await import('../src/utils/appUpdateEvaluator.ts');

  // Monotonic versionCode downgrade must be rejected (prev was 20200 in test 3)
  const downgradeRes = await fetch(`${baseUrl}/api/app-version`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKENS.admin}`,
    },
    body: JSON.stringify({
      version: '2.2.1',
      changelog: ['Test downgrade versionCode'],
      androidApk: {
        appId: 'id.castindofa.academy',
        latestVersionCode: 20150,
        distributionChannel: 'signed_apk',
        apkUrl: 'https://downloads.castindofa.id/app-2.2.1.apk',
      },
    }),
  });
  assert.equal(downgradeRes.status, 400);

  // Non-HTTPS APK URL must be rejected for signed_apk
  const httpApkRes = await fetch(`${baseUrl}/api/app-version`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKENS.admin}`,
    },
    body: JSON.stringify({
      version: '2.3.0',
      changelog: ['Test HTTP APK'],
      androidApk: {
        appId: 'id.castindofa.academy',
        latestVersionCode: 20300,
        distributionChannel: 'signed_apk',
        apkUrl: 'http://downloads.castindofa.id/app-2.3.0.apk',
      },
    }),
  });
  assert.equal(httpApkRes.status, 400);

  // Firestore active save guard waits until save completes before triggering reload
  setActiveFirestoreSaveState(true);
  let reloadedAt = 0;
  setTimeout(() => {
    setActiveFirestoreSaveState(false);
  }, 120);

  const started = Date.now();
  await applySafeAppUpdate({
    targetVersion: '2.3.0',
    hasWaitingWorker: true,
    skipReloadGuard: true,
    updateSW: async () => {},
    reloadFn: () => {
      reloadedAt = Date.now();
    },
    maxWaitForSaveMs: 1000,
  });
  assert.ok(reloadedAt - started >= 100, 'Reload should wait until active Firestore save finishes');
});

test('9. PWA Update Scenarios Matrix (Client 2.1.0 vs Hosting Build & Release Manifest)', () => {
  // Skenario 1: Klien 2.1.0, Server Build 2.1.0, Manifest 2.1.0 -> Tidak ada notifikasi update
  const s1 = evaluateAppUpdateState({
    currentVersion: '2.1.0',
    deployedBuildVersion: '2.1.0',
    remoteManifest: {
      version: '2.1.0',
      releaseDate: '2026-11-18',
      changelog: ['Rilis awal'],
      mandatory: false,
    },
    hasSwUpdate: false,
  });
  assert.equal(s1.syncStatus, 'aligned');
  assert.equal(s1.isUpdateAvailable, false);
  assert.equal(s1.shouldShowNotification, false);
  assert.equal(s1.syncWarningMessage, null);

  // Skenario 2: Klien 2.1.0, Server Build 2.1.1, Manifest 2.1.1 -> Notifikasi update muncul & SW siap diterapkan
  const s2 = evaluateAppUpdateState({
    currentVersion: '2.1.0',
    deployedBuildVersion: '2.1.1',
    remoteManifest: {
      version: '2.1.1',
      releaseDate: '2026-11-18',
      changelog: ['Perbaikan PWA & sinkronisasi'],
      mandatory: false,
    },
    hasSwUpdate: true,
  });
  assert.equal(s2.syncStatus, 'update_ready');
  assert.equal(s2.isUpdateAvailable, true);
  assert.equal(s2.shouldShowNotification, true);
  assert.equal(s2.latestVersion, '2.1.1');

  // Skenario 3: Klien 2.1.0, Server Build 2.1.1, Manifest 2.1.0 -> Status sinkronisasi manifest tertinggal, kode baru tetap terdeteksi
  const s3 = evaluateAppUpdateState({
    currentVersion: '2.1.0',
    deployedBuildVersion: '2.1.1',
    remoteManifest: {
      version: '2.1.0',
      releaseDate: '2026-11-18',
      changelog: ['Rilis lama'],
      mandatory: false,
    },
    hasSwUpdate: true,
  });
  assert.equal(s3.syncStatus, 'build_ahead_of_manifest');
  assert.equal(s3.isUpdateAvailable, true);
  assert.equal(s3.shouldShowNotification, true);
  assert.equal(s3.latestVersion, '2.1.1');
  assert.match(s3.syncWarningMessage || '', /Build server \(v2\.1\.1\) lebih baru/i);

  // Skenario 4: Klien 2.1.0, Server Build 2.1.0, Manifest 2.1.1 (belum build & deploy)
  // Harus memunculkan peringatan bahwa manifest mendahului deployment dan TIDAK mengklaim kode baru siap di Web!
  const s4 = evaluateAppUpdateState({
    currentVersion: '2.1.0',
    deployedBuildVersion: '2.1.0',
    remoteManifest: {
      version: '2.1.1',
      releaseDate: '2026-11-18',
      changelog: ['Manifest saja tanpa deploy'],
      mandatory: false,
    },
    hasSwUpdate: false,
  });
  assert.equal(s4.syncStatus, 'manifest_ahead_of_build');
  assert.equal(s4.isUpdateAvailable, false);
  assert.equal(s4.shouldShowNotification, false);
  assert.match(s4.syncWarningMessage || '', /Manifest rilis \(v2\.1\.1\) lebih tinggi/i);

  const syncDirect = evaluateBuildManifestSync({
    clientVersion: '2.1.0',
    deployedBuildVersion: '2.1.0',
    manifestVersion: '2.1.1',
    hasWaitingWorker: false,
  });
  assert.equal(syncDirect.isManifestAheadOfBuild, true);
});

test('10. Single-provider SW architecture, reload-loop guard, rollback rejection, build inspection & cross-platform PWA integrity', async () => {
  // 1) Architecture audit: registerSW must ONLY live inside AppUpdateContext.tsx, never duplicated in hooks or banners
  const rootDir = process.cwd();
  const contextSrc = fs.readFileSync(path.join(rootDir, 'src/context/AppUpdateContext.tsx'), 'utf-8');
  const hookSrc = fs.readFileSync(path.join(rootDir, 'src/hooks/useAppUpdate.ts'), 'utf-8');
  const bannerSrc = fs.readFileSync(path.join(rootDir, 'src/components/pwa/PWAStatusBanner.tsx'), 'utf-8');
  const adminCardSrc = fs.readFileSync(path.join(rootDir, 'src/components/settings/AppUpdateManagementCard.tsx'), 'utf-8');
  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf-8');

  assert.equal((contextSrc.match(/registerSW\(/g) || []).length, 1);
  assert.equal((hookSrc.match(/registerSW\(/g) || []).length, 0);
  assert.equal((bannerSrc.match(/registerSW\(/g) || []).length, 0);
  assert.equal((adminCardSrc.match(/registerSW\(/g) || []).length, 0);
  assert.match(appSrc, /<AppUpdateProvider>/);
  assert.equal(bannerSrc.includes("addEventListener('online'"), false);

  // 2) Cross-platform PWA readiness (Android Chrome PWA/TWA, iOS Safari PWA icons, Desktop standalone + prompt)
  const viteConfigSrc = fs.readFileSync(path.join(rootDir, 'vite.config.ts'), 'utf-8');
  const indexHtmlSrc = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf-8');
  assert.match(viteConfigSrc, /registerType:\s*'prompt'/);
  assert.match(viteConfigSrc, /display:\s*'standalone'/);
  assert.match(indexHtmlSrc, /apple-touch-icon/);
  assert.ok(fs.existsSync(path.join(rootDir, 'public/pwa-192x192.png')));
  assert.ok(fs.existsSync(path.join(rootDir, 'public/pwa-512x512.png')));
  assert.ok(fs.existsSync(path.join(rootDir, 'public/apple-touch-icon.png')));

  // 3) Reload-loop guard + SKIP_WAITING postMessage + single reload check
  const storeMap = new Map<string, string>();
  const postedMessages: any[] = [];
  let swControllerListeners: Array<() => void> = [];
  let reloadClicks = 0;

  const origWindow = (globalThis as any).window;
  const origNavigator = (globalThis as any).navigator;

  (globalThis as any).window = {
    sessionStorage: {
      getItem: (k: string) => storeMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storeMap.set(k, v);
      },
    },
    caches: {
      keys: async () => [],
      delete: async () => true,
    },
  };
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      onLine: true,
      serviceWorker: {
        addEventListener: (_type: string, cb: () => void) => {
          swControllerListeners.push(cb);
        },
        removeEventListener: (_type: string, cb: () => void) => {
          swControllerListeners = swControllerListeners.filter((fn) => fn !== cb);
        },
      },
    },
    configurable: true,
  });

  try {
    const fakeWaiting = {
      state: 'installed',
      postMessage: (msg: any) => {
        postedMessages.push(msg);
        setTimeout(() => {
          swControllerListeners.forEach((fn) => fn());
        }, 15);
      },
    } as unknown as ServiceWorker;

    const fakeReg = {
      waiting: fakeWaiting,
      update: async () => {},
    } as unknown as ServiceWorkerRegistration;

    const first = await applySafeAppUpdate({
      swRegistration: fakeReg,
      targetVersion: '2.1.1',
      updateSW: async (reloadPage) => {
        assert.equal(reloadPage, false);
      },
      reloadFn: () => {
        reloadClicks += 1;
      },
    });
    assert.equal(first.applied, true);
    assert.equal(reloadClicks, 1);
    assert.equal(postedMessages[0]?.type, 'SKIP_WAITING');
    assert.ok(storeMap.has(SW_RELOAD_GUARD_KEY));

    // Immediate repeated invocation must trigger reload-loop protection cleanly
    const second = await applySafeAppUpdate({
      swRegistration: fakeReg,
      targetVersion: '2.1.1',
      reloadFn: () => {
        reloadClicks += 1;
      },
    });
    assert.equal(second.applied, false);
    assert.equal(second.reason, 'reload_loop_prevented');
    assert.equal(reloadClicks, 1);
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = origWindow;
    }
    if (origNavigator !== undefined) {
      Object.defineProperty(globalThis, 'navigator', { value: origNavigator, configurable: true });
    }
  }

  // 4) Publish manifest version downgrade rejection on backend API (prev was 2.2.0 in Test 3)
  const lowerVersionRes = await fetch(`${baseUrl}/api/app-version`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKENS.admin}`,
    },
    body: JSON.stringify({
      version: '2.1.0',
      changelog: ['Downgrade test'],
    }),
  });
  assert.equal(lowerVersionRes.status, 400);

  // 5) Honest deployed build inspector never claims auto-deploy integration
  const isolatedDistRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'castindo-dist-meta-'));
  const origNodeEnv = process.env.NODE_ENV;
  try {
    fs.writeFileSync(
      path.join(isolatedDistRoot, 'package.json'),
      JSON.stringify({ version: '2.1.0' })
    );
    fs.mkdirSync(path.join(isolatedDistRoot, 'dist'));
    fs.writeFileSync(path.join(isolatedDistRoot, 'dist/index.html'), '<html></html>');
    fs.writeFileSync(
      path.join(isolatedDistRoot, 'dist/version.json'),
      JSON.stringify({ version: '2.1.0', buildTime: '2026-11-18T10:00:00.000Z' })
    );
    fs.writeFileSync(path.join(isolatedDistRoot, 'dist/sw.js'), '// workbox sw');

    process.env.NODE_ENV = 'production';
    const verifiedMeta = getDeployedBuildMetadata(isolatedDistRoot);
    assert.equal(verifiedMeta.deploymentVerified, true);
    assert.equal(verifiedMeta.hasServiceWorker, true);
    assert.equal(verifiedMeta.hostingAutoDeployIntegrated, false);

    // Missing sw.js detected honestly
    fs.unlinkSync(path.join(isolatedDistRoot, 'dist/sw.js'));
    const missingSwMeta = getDeployedBuildMetadata(isolatedDistRoot);
    assert.equal(missingSwMeta.deploymentVerified, false);
    assert.equal(missingSwMeta.deploymentStatusReason, 'service_worker_missing');
  } finally {
    process.env.NODE_ENV = origNodeEnv;
    fs.rmSync(isolatedDistRoot, { recursive: true, force: true });
  }
});

test('11. Same-SemVer build revision detection, SSE /api/app-version/events, and public appConfig/version rule', async () => {
  const { computeSourceSnapshot } = await import('../server/buildFingerprint.ts');
  const snap = computeSourceSnapshot(process.cwd(), { useCache: false });
  assert.ok(snap.fingerprint.length === 12);

  // 1) Same SemVer (2.1.0 vs 2.1.0), but different buildFingerprint -> notifies consumer cleanly
  const buildRevisionUpdate = evaluateAppUpdateState({
    currentVersion: '2.1.0',
    deployedBuildVersion: '2.1.0',
    clientBuildFingerprint: 'aaaa1111bbbb',
    clientBuildTime: '2026-12-07T04:00:00.000Z',
    deployedBuildInfo: {
      version: '2.1.0',
      packageVersion: '2.1.0',
      buildNumber: 20100,
      buildTime: '2026-12-07T05:00:00.000Z',
      buildFingerprint: 'cccc2222dddd',
      hasDistBuild: true,
      hasServiceWorker: true,
      distMatchesPackage: true,
      distMatchesSource: true,
      environment: 'development',
      deploymentVerified: false,
      deploymentStatusReason: 'mode_development',
      hostingAutoDeployIntegrated: false,
      serverTime: '2026-12-07T05:00:00.000Z',
    },
    remoteManifest: {
      version: '2.1.0',
      releaseDate: '2026-12-07',
      changelog: ['Perbaikan sinkronisasi'],
      mandatory: false,
    },
    hasSwUpdate: false,
  });

  assert.equal(buildRevisionUpdate.hasBuildRevisionUpdate, true);
  assert.equal(buildRevisionUpdate.hasDeployedBuildUpdate, true);
  assert.equal(buildRevisionUpdate.isUpdateAvailable, true);
  assert.equal(buildRevisionUpdate.shouldShowNotification, true);
  assert.equal(buildRevisionUpdate.syncStatus, 'update_ready');
  assert.equal(buildRevisionUpdate.updateMarker, '2.1.0-build-cccc2222dddd');

  // Snoozing old build does NOT suppress the next build fingerprint
  const snoozedOldBuild = evaluateAppUpdateState({
    currentVersion: '2.1.0',
    deployedBuildVersion: '2.1.0',
    clientBuildFingerprint: 'aaaa1111bbbb',
    deployedBuildInfo: {
      version: '2.1.0',
      packageVersion: '2.1.0',
      buildNumber: 20100,
      buildTime: '2026-12-07T05:05:00.000Z',
      buildFingerprint: 'eeee3333ffff',
      hasDistBuild: true,
      hasServiceWorker: true,
      distMatchesPackage: true,
      environment: 'development',
      deploymentVerified: false,
      deploymentStatusReason: 'mode_development',
      hostingAutoDeployIntegrated: false,
      serverTime: '2026-12-07T05:05:00.000Z',
    },
    remoteManifest: {
      version: '2.1.0',
      releaseDate: '2026-12-07',
      changelog: ['Perbaikan sinkronisasi'],
      mandatory: false,
    },
    hasSwUpdate: false,
    snoozedVersion: '2.1.0-build-cccc2222dddd',
  });
  assert.equal(snoozedOldBuild.shouldShowNotification, true);

  // 2) allowBuildRefresh executes single guarded reload even without waiting SW
  const storeMap = new Map<string, string>();
  const origWindow = (globalThis as any).window;
  (globalThis as any).window = {
    sessionStorage: {
      getItem: (k: string) => storeMap.get(k) ?? null,
      setItem: (k: string, v: string) => storeMap.set(k, v),
    },
    caches: {
      keys: async () => [],
      delete: async () => true,
    },
  };
  let refreshCount = 0;
  try {
    const refreshed = await applySafeAppUpdate({
      hasWaitingWorker: false,
      allowBuildRefresh: true,
      targetVersion: '2.1.0-build-cccc2222dddd',
      reloadFn: () => {
        refreshCount += 1;
      },
    });
    assert.equal(refreshed.applied, true);
    assert.equal(refreshed.reason, 'build_refreshed');
    assert.equal(refreshCount, 1);
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = origWindow;
    }
  }

  // 3) Public SSE /api/app-version/events emits initial version_state cleanly
  const controller = new AbortController();
  const sseRes = await fetch(`${baseUrl}/api/app-version/events`, {
    signal: controller.signal,
  });
  assert.equal(sseRes.status, 200);
  assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);
  const reader = sseRes.body!.getReader();
  const firstChunk = await reader.read();
  const sseText = new TextDecoder().decode(firstChunk.value || new Uint8Array());
  assert.match(sseText, /event:\s*version_state/);
  assert.match(sseText, /"buildFingerprint"/);
  controller.abort();

  // 4) firestore.rules allows public single-doc get on appConfig/version (zero PII)
  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
  assert.match(rules, /allow get:\s*if configId in \['landingMedia', 'version'\]/);

  // 5) Floating update notification displays for ALL users (public landing, Admin, Coach, Parent/Wali)
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  const bannerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/pwa/PWAStatusBanner.tsx'),
    'utf-8'
  );
  assert.match(appSrc, /<PWAStatusBanner\s+allowUpdatePrompt=\{!isAuthLoading\}\s*\/>/);
  assert.match(bannerSrc, /canDisplayPrompt\s*=\s*Boolean\(allowUpdatePrompt\s*&&\s*shouldShowNotification\)/);
  assert.match(bannerSrc, /Pembaruan website tersedia/);
  assert.match(bannerSrc, /Sedang memperbarui website\.\.\./);
  assert.match(bannerSrc, /Perbarui Sekarang/);
  assert.match(bannerSrc, /Nanti/);
});

test('12. Vercel cache headers, content-based Build ID stability, false-positive guard, and one-time update confirmation', async () => {
  const { computeSourceSnapshot } = await import('../server/buildFingerprint.ts');
  const { APPLIED_VERSION_KEY, consumeAppliedUpdateConfirmation } = await import(
    '../src/utils/appUpdateEvaluator.ts'
  );

  // 1) vercel.json anti-cache headers & COOP preservation
  const vercelCfg = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf-8')
  );
  const headerRules: Array<{ source: string; headers: Array<{ key: string; value: string }> }> =
    vercelCfg.headers || [];
  const hasHeader = (source: string, key: string, pattern: RegExp) =>
    headerRules.some(
      (r) =>
        r.source === source &&
        r.headers.some((h) => h.key.toLowerCase() === key.toLowerCase() && pattern.test(h.value))
    );

  assert.equal(hasHeader('/(.*)', 'Cross-Origin-Opener-Policy', /same-origin-allow-popups/), true);
  for (const criticalPath of ['/', '/index.html', '/sw.js', '/registerSW.js', '/manifest.webmanifest', '/version.json']) {
    assert.equal(
      hasHeader(criticalPath, 'Cache-Control', /no-cache.*no-store.*must-revalidate/),
      true,
      `Expected anti-cache header on ${criticalPath}`
    );
  }
  assert.equal(hasHeader('/assets/(.*)', 'Cache-Control', /immutable/), true);

  // 2) Content-based Build ID ignores mtime-only changes (CI/Vercel git clone safety)
  const isolatedSrc = fs.mkdtempSync(path.join(os.tmpdir(), 'castindo-fp-content-'));
  try {
    fs.writeFileSync(path.join(isolatedSrc, 'package.json'), '{"version":"2.1.0"}');
    fs.mkdirSync(path.join(isolatedSrc, 'src'));
    const fileA = path.join(isolatedSrc, 'src/demo.ts');
    fs.writeFileSync(fileA, 'export const val = 1;\n');

    const snap1 = computeSourceSnapshot(isolatedSrc, { useCache: false });
    const future = new Date(Date.now() + 120_000);
    fs.utimesSync(fileA, future, future);
    const snapAfterTouch = computeSourceSnapshot(isolatedSrc, { useCache: false });
    assert.equal(snapAfterTouch.fingerprint, snap1.fingerprint);

    fs.writeFileSync(fileA, 'export const val = 2;\n');
    const snapAfterEdit = computeSourceSnapshot(isolatedSrc, { useCache: false });
    assert.notEqual(snapAfterEdit.fingerprint, snap1.fingerprint);
  } finally {
    fs.rmSync(isolatedSrc, { recursive: true, force: true });
  }

  // 3) Matching fingerprints with newer buildTime do NOT trigger false-positive updates
  const sameFpNewTime = evaluateAppUpdateState({
    currentVersion: '2.1.0',
    deployedBuildVersion: '2.1.0',
    clientBuildFingerprint: 'samehash1234',
    clientBuildTime: '2026-12-20T01:00:00.000Z',
    deployedBuildInfo: {
      version: '2.1.0',
      packageVersion: '2.1.0',
      buildNumber: 20100,
      buildTime: '2026-12-20T05:00:00.000Z',
      buildFingerprint: 'samehash1234',
      hasDistBuild: true,
      hasServiceWorker: true,
      distMatchesPackage: true,
      distMatchesSource: true,
      environment: 'production',
      deploymentVerified: true,
      deploymentStatusReason: 'verified_production_dist',
      hostingAutoDeployIntegrated: false,
      serverTime: '2026-12-20T05:00:00.000Z',
    },
    remoteManifest: {
      version: '2.1.0',
      releaseDate: '2026-12-20',
      changelog: ['Stable'],
      mandatory: false,
    },
    hasSwUpdate: false,
  });
  assert.equal(sameFpNewTime.hasBuildRevisionUpdate, false);
  assert.equal(sameFpNewTime.isUpdateAvailable, false);
  assert.equal(sameFpNewTime.shouldShowNotification, false);

  // 4) One-time post-update confirmation clears marker immediately so it never loops
  safeStorage.setItem(
    APPLIED_VERSION_KEY,
    JSON.stringify({ version: '2.1.0-build-abc123def456', appliedAt: '2026-12-21T06:00:00.000Z' })
  );
  const firstConfirm = consumeAppliedUpdateConfirmation('2.1.0', 'abc123def456');
  assert.equal(firstConfirm?.version, '2.1.0');
  const secondConfirm = consumeAppliedUpdateConfirmation('2.1.0', 'abc123def456');
  assert.equal(secondConfirm, null);

  // 5) AppUpdateManagementCard renders all 3 status labels cleanly
  const cardSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/settings/AppUpdateManagementCard.tsx'),
    'utf-8'
  );
  assert.match(cardSrc, /Website sudah menggunakan versi terbaru/);
  assert.match(cardSrc, /Pembaruan website tersedia/);
  assert.match(cardSrc, /Sedang memperbarui website\.\.\./);
});




