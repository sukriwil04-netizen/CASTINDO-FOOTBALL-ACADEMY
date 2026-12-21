import {
  AppVersionManifest,
  CLIENT_APP_VERSION,
  DeployedBuildInfo,
  compareSemver,
  isNewerVersion,
  isVersionBelowMinimum,
} from '../config/appVersion.ts';
import { safeStorage } from './safeStorage.ts';

export const UPDATE_CHECK_INTERVAL_MS = 60 * 1000; // 1 minute
export const UPDATE_MIN_THROTTLE_MS = 10 * 1000; // 10 seconds between automatic checks
export const SNOOZE_DURATION_MS = 4 * 60 * 60 * 1000; // 4 hours when user clicks "Nanti"
export const SW_RELOAD_GUARD_MS = 10 * 1000; // Prevent duplicate reload loops within 10s

export const SNOOZED_UPDATE_KEY = 'cfa_snoozed_update_v1';
export const APPLIED_VERSION_KEY = 'cfa_last_applied_version_v1';
export const SW_RELOAD_GUARD_KEY = 'cfa_sw_reload_guard_v1';

export const APP_VERSION_PUBLISHED_EVENT = 'cfa:app-version-published';

export interface SnoozedRecord {
  version: string;
  snoozedAt: number;
}

export type BuildManifestSyncStatus =
  | 'aligned'
  | 'update_ready'
  | 'build_ahead_of_manifest'
  | 'manifest_ahead_of_build'
  | 'unknown';

export interface BuildManifestSyncEvaluation {
  syncStatus: BuildManifestSyncStatus;
  isManifestAheadOfBuild: boolean;
  isBuildAheadOfManifest: boolean;
  syncWarningMessage: string | null;
}

export interface EvaluatedUpdateState {
  currentVersion: string;
  latestVersion: string;
  manifestVersion: string | null;
  deployedBuildVersion: string | null;
  hasServerUpdate: boolean;
  hasDeployedBuildUpdate: boolean;
  hasBuildRevisionUpdate: boolean;
  updateMarker: string;
  isMandatory: boolean;
  hasSwUpdate: boolean;
  isUpdateAvailable: boolean;
  shouldShowNotification: boolean;
  syncStatus: BuildManifestSyncStatus;
  syncWarningMessage: string | null;
  changelog: string[];
  releaseDate: string;
}

export interface ApplySafeUpdateResult {
  applied: boolean;
  reason: 'sw_activated' | 'build_refreshed' | 'no_waiting_worker' | 'reload_loop_prevented';
  message: string;
}

export function getSnoozedUpdate(now: number = Date.now()): SnoozedRecord | null {
  try {
    const raw = safeStorage.getItem(SNOOZED_UPDATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.version === 'string' &&
      typeof parsed.snoozedAt === 'number'
    ) {
      if (now - parsed.snoozedAt < SNOOZE_DURATION_MS) {
        return parsed;
      }
      safeStorage.removeItem(SNOOZED_UPDATE_KEY);
    }
  } catch {
    // ignore corrupt snooze marker
  }
  return null;
}

export function saveSnoozedUpdate(version: string, now: number = Date.now()): void {
  try {
    safeStorage.setItem(
      SNOOZED_UPDATE_KEY,
      JSON.stringify({ version, snoozedAt: now })
    );
  } catch {
    // ignore storage errors
  }
}

export function clearSnoozedUpdate(): void {
  safeStorage.removeItem(SNOOZED_UPDATE_KEY);
}

export interface AppliedUpdateConfirmation {
  version: string;
  appliedAt: string;
}

/**
 * Reads and clears the one-time applied update marker after reload so the user
 * receives a single confirmation banner without repeating notifications.
 */
export function consumeAppliedUpdateConfirmation(
  currentVersion: string = CLIENT_APP_VERSION,
  currentBuildFingerprint?: string | null
): AppliedUpdateConfirmation | null {
  try {
    const raw = safeStorage.getItem(APPLIED_VERSION_KEY);
    if (!raw) return null;
    safeStorage.removeItem(APPLIED_VERSION_KEY);

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.version !== 'string' || !parsed.version.trim()) {
      return null;
    }

    const marker = parsed.version.trim();
    const fp = (currentBuildFingerprint || '').trim();
    const displayVersion = marker.includes('-build-')
      ? marker.split('-build-')[0] || currentVersion
      : marker.startsWith('sw-')
      ? currentVersion
      : marker;

    // Only confirm when the client isn't obviously behind a different explicit target build hash
    if (marker.includes('-build-') && fp) {
      const targetFp = marker.split('-build-')[1] || '';
      if (targetFp && targetFp !== fp) {
        return null;
      }
    }

    return {
      version: displayVersion,
      appliedAt:
        typeof parsed.appliedAt === 'string' && parsed.appliedAt
          ? parsed.appliedAt
          : new Date().toISOString(),
    };
  } catch {
    safeStorage.removeItem(APPLIED_VERSION_KEY);
    return null;
  }
}

/**
 * Evaluates whether the Release Manifest, deployed hosting build, and running client are aligned.
 */
export function evaluateBuildManifestSync(params: {
  clientVersion: string;
  deployedBuildVersion?: string | null;
  manifestVersion?: string | null;
  hasWaitingWorker?: boolean;
}): BuildManifestSyncEvaluation {
  const clientVer = params.clientVersion || CLIENT_APP_VERSION;
  const deployedVer = params.deployedBuildVersion || null;
  const manifestVer = params.manifestVersion || null;

  if (!deployedVer || !manifestVer) {
    return {
      syncStatus: 'unknown',
      isManifestAheadOfBuild: false,
      isBuildAheadOfManifest: false,
      syncWarningMessage: null,
    };
  }

  const diff = compareSemver(manifestVer, deployedVer);
  if (diff > 0) {
    return {
      syncStatus: 'manifest_ahead_of_build',
      isManifestAheadOfBuild: true,
      isBuildAheadOfManifest: false,
      syncWarningMessage: `Manifest rilis (v${manifestVer}) lebih tinggi daripada build yang ter-deploy (v${deployedVer}). Jalankan build & deploy aplikasi terlebih dahulu agar kode baru tersedia untuk pengguna.`,
    };
  }

  if (diff < 0) {
    return {
      syncStatus: 'build_ahead_of_manifest',
      isManifestAheadOfBuild: false,
      isBuildAheadOfManifest: true,
      syncWarningMessage: `Build server (v${deployedVer}) lebih baru daripada release manifest (v${manifestVer}). Terbitkan release manifest v${deployedVer} agar catatan perubahan sinkron.`,
    };
  }

  if (params.hasWaitingWorker || isNewerVersion(deployedVer, clientVer)) {
    return {
      syncStatus: 'update_ready',
      isManifestAheadOfBuild: false,
      isBuildAheadOfManifest: false,
      syncWarningMessage: null,
    };
  }

  return {
    syncStatus: 'aligned',
    isManifestAheadOfBuild: false,
    isBuildAheadOfManifest: false,
    syncWarningMessage: null,
  };
}

/**
 * Pure update state evaluator used by AppUpdateProvider and automated tests.
 * Never claims a Web/PWA update is ready if only the manifest was bumped ahead of the deployed build.
 */
export function evaluateAppUpdateState(params: {
  currentVersion: string;
  remoteManifest: Partial<AppVersionManifest> | null;
  deployedBuildVersion?: string | null;
  deployedBuildInfo?: DeployedBuildInfo | null;
  clientBuildTime?: string | null;
  clientBuildFingerprint?: string | null;
  hasSwUpdate: boolean;
  snoozedVersion?: string | null;
}): EvaluatedUpdateState {
  const currentVersion = params.currentVersion || CLIENT_APP_VERSION;
  const remote = params.remoteManifest;
  const manifestVersion = remote?.version || null;
  const deployedBuildVersion =
    params.deployedBuildVersion ?? params.deployedBuildInfo?.version ?? null;

  const deployedFp = params.deployedBuildInfo?.buildFingerprint || null;
  const clientFp = params.clientBuildFingerprint || null;
  const hasFingerprintDiff = Boolean(deployedFp && clientFp && deployedFp !== clientFp);

  const deployedBuildMs = params.deployedBuildInfo?.buildTime
    ? Date.parse(params.deployedBuildInfo.buildTime)
    : Number.NaN;
  const clientBuildMs = params.clientBuildTime ? Date.parse(params.clientBuildTime) : Number.NaN;
  const hasFingerprintMatch = Boolean(deployedFp && clientFp && deployedFp === clientFp);
  const hasBuildTimeAdvance = Boolean(
    !hasFingerprintMatch &&
      deployedBuildVersion &&
      compareSemver(deployedBuildVersion, currentVersion) === 0 &&
      Number.isFinite(deployedBuildMs) &&
      Number.isFinite(clientBuildMs) &&
      deployedBuildMs - clientBuildMs > 10000
  );

  const hasBuildRevisionUpdate = hasFingerprintDiff || hasBuildTimeAdvance;

  const syncEval = evaluateBuildManifestSync({
    clientVersion: currentVersion,
    deployedBuildVersion,
    manifestVersion,
    hasWaitingWorker: params.hasSwUpdate || hasBuildRevisionUpdate,
  });

  const hasSemverDeployedUpdate = Boolean(
    deployedBuildVersion && isNewerVersion(deployedBuildVersion, currentVersion)
  );
  const hasDeployedBuildUpdate = hasSemverDeployedUpdate || hasBuildRevisionUpdate;
  const hasManifestUpdate = Boolean(
    manifestVersion && isNewerVersion(manifestVersion, currentVersion)
  );

  let hasServerUpdate = false;
  let latestVersion = manifestVersion || deployedBuildVersion || currentVersion;

  if (deployedBuildVersion) {
    if (syncEval.syncStatus === 'manifest_ahead_of_build') {
      // Hosting still serves an older SemVer build; only expose an update if there really is
      // a newer deployed build or build revision ahead of the client's current state.
      hasServerUpdate = hasDeployedBuildUpdate;
      latestVersion = hasDeployedBuildUpdate
        ? deployedBuildVersion
        : manifestVersion || deployedBuildVersion;
    } else if (syncEval.syncStatus === 'build_ahead_of_manifest') {
      hasServerUpdate = hasDeployedBuildUpdate;
      latestVersion = hasDeployedBuildUpdate ? deployedBuildVersion : manifestVersion || currentVersion;
    } else {
      hasServerUpdate = hasManifestUpdate || hasDeployedBuildUpdate;
      latestVersion = manifestVersion || deployedBuildVersion;
    }
  } else {
    hasServerUpdate = hasManifestUpdate;
    latestVersion = manifestVersion || currentVersion;
  }

  const belowMin = Boolean(
    remote?.minimumSupportedVersion &&
      isVersionBelowMinimum(currentVersion, remote.minimumSupportedVersion)
  );
  const isMandatory = Boolean(remote?.mandatory || belowMin);

  const isUpdateAvailable = hasServerUpdate || params.hasSwUpdate;
  const buildTag = deployedFp || params.deployedBuildInfo?.buildTime || '';
  const updateMarker =
    hasBuildRevisionUpdate && compareSemver(latestVersion, currentVersion) === 0 && buildTag
      ? `${latestVersion}-build-${buildTag}`
      : hasServerUpdate || hasDeployedBuildUpdate
      ? latestVersion
      : `sw-${currentVersion}`;
  const isSnoozed =
    !isMandatory && Boolean(params.snoozedVersion && params.snoozedVersion === updateMarker);

  const changelog =
    Array.isArray(remote?.changelog) && remote.changelog.length > 0
      ? remote.changelog
      : isUpdateAvailable
      ? ['Pembaruan aplikasi dan perbaikan stabilitas terbaru siap diterapkan.']
      : [];

  return {
    currentVersion,
    latestVersion,
    manifestVersion,
    deployedBuildVersion,
    hasServerUpdate,
    hasDeployedBuildUpdate,
    hasBuildRevisionUpdate,
    updateMarker,
    isMandatory,
    hasSwUpdate: params.hasSwUpdate,
    isUpdateAvailable,
    shouldShowNotification: isUpdateAvailable && !isSnoozed,
    syncStatus: syncEval.syncStatus,
    syncWarningMessage: syncEval.syncWarningMessage,
    changelog,
    releaseDate: remote?.releaseDate || new Date().toISOString().slice(0, 10),
  };
}

/**
 * Clears ONLY Service Worker static asset caches (never Firebase Auth IndexedDB,
 * Firestore offline cache, or user localStorage session keys) before reloading.
 */
export async function clearStaticAssetCachesOnly(): Promise<string[]> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return [];
  }
  const deleted: string[] = [];
  try {
    const cacheNames = await window.caches.keys();
    await Promise.all(
      cacheNames.map(async (cacheName) => {
        if (
          cacheName.startsWith('workbox-precache') ||
          cacheName.startsWith('vite-pwa') ||
          cacheName.includes('html')
        ) {
          const ok = await window.caches.delete(cacheName);
          if (ok) deleted.push(cacheName);
        }
      })
    );
  } catch {
    // ignore CacheStorage read/delete failures on restricted environments
  }
  return deleted;
}

let activeFirestoreSaveInProgress = false;

export function setActiveFirestoreSaveState(saving: boolean): void {
  activeFirestoreSaveInProgress = saving;
}

export function isFirestoreSaveInProgress(): boolean {
  return activeFirestoreSaveInProgress;
}

export async function waitForPendingFirestoreSaves(maxWaitMs: number = 5000): Promise<void> {
  if (!activeFirestoreSaveInProgress) return;
  const startedAt = Date.now();
  while (activeFirestoreSaveInProgress && Date.now() - startedAt < maxWaitMs) {
    await new Promise<void>((resolve) => setTimeout(resolve, 100));
  }
}

function checkAndRecordReloadGuard(targetVersion: string, now: number = Date.now()): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return false;
    }
    const raw = window.sessionStorage.getItem(SW_RELOAD_GUARD_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        parsed.version === targetVersion &&
        typeof parsed.at === 'number' &&
        now - parsed.at < SW_RELOAD_GUARD_MS
      ) {
        return true; // Recent reload already happened for this target version
      }
    }
    window.sessionStorage.setItem(
      SW_RELOAD_GUARD_KEY,
      JSON.stringify({ version: targetVersion, at: now })
    );
  } catch {
    // ignore restricted sessionStorage
  }
  return false;
}

async function waitForInstallingToWaiting(
  reg: ServiceWorkerRegistration,
  timeoutMs: number
): Promise<ServiceWorker | null> {
  if (reg.waiting) return reg.waiting;
  const installing = reg.installing;
  if (!installing) return null;

  return new Promise<ServiceWorker | null>((resolve) => {
    let settled = false;
    const finish = (worker: ServiceWorker | null) => {
      if (settled) return;
      settled = true;
      installing.removeEventListener('statechange', onStateChange);
      clearTimeout(timer);
      resolve(worker);
    };

    const onStateChange = () => {
      if (reg.waiting) {
        finish(reg.waiting);
      } else if (installing.state === 'installed') {
        finish(reg.waiting || installing);
      } else if (installing.state === 'redundant') {
        finish(null);
      }
    };

    const timer = setTimeout(() => {
      finish(reg.waiting || null);
    }, timeoutMs);

    installing.addEventListener('statechange', onStateChange);
  });
}

function createControllerChangeWaiter(timeoutMs: number = 1500): {
  promise: Promise<void>;
  cancel: () => void;
} {
  if (
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !navigator.serviceWorker?.addEventListener
  ) {
    return {
      promise: Promise.resolve(),
      cancel: () => {},
    };
  }

  let settled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onChange: (() => void) | undefined;

  const cleanup = () => {
    if (timer) clearTimeout(timer);
    if (onChange) {
      navigator.serviceWorker.removeEventListener('controllerchange', onChange);
    }
  };

  const promise = new Promise<void>((resolve) => {
    onChange = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    }, timeoutMs);
    navigator.serviceWorker.addEventListener('controllerchange', onChange);
  });

  return { promise, cancel: cleanup };
}

export async function applySafeAppUpdate(options: {
  swRegistration?: ServiceWorkerRegistration | null;
  updateSW?: ((reloadPage?: boolean) => Promise<void>) | null;
  hasWaitingWorker?: boolean;
  allowBuildRefresh?: boolean;
  targetVersion?: string;
  reloadFn?: () => void;
  maxWaitForSaveMs?: number;
  installingWaitMs?: number;
  skipReloadGuard?: boolean;
}): Promise<ApplySafeUpdateResult> {
  await waitForPendingFirestoreSaves(options.maxWaitForSaveMs ?? 5000);

  let reg: ServiceWorkerRegistration | null = options.swRegistration || null;
  if (!reg && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      reg = (await navigator.serviceWorker.getRegistration()) || null;
    } catch {
      reg = null;
    }
  }

  let waitingWorker: ServiceWorker | null = reg?.waiting || null;
  if (!waitingWorker && reg) {
    try {
      await reg.update().catch(() => {});
      waitingWorker =
        reg.waiting ||
        (await waitForInstallingToWaiting(reg, options.installingWaitMs ?? 1200));
    } catch {
      waitingWorker = reg.waiting || null;
    }
  }

  const hasWaiting = Boolean(waitingWorker) || Boolean(options.hasWaitingWorker);

  if (!hasWaiting && !options.allowBuildRefresh) {
    return {
      applied: false,
      reason: 'no_waiting_worker',
      message:
        'Belum ada paket Service Worker baru yang siap diterapkan di browser. Jika Admin baru menerbitkan manifest tanpa build & deploy kode baru, tunggu proses build/deploy selesai atau periksa kembali nanti.',
    };
  }

  const targetMarker = options.targetVersion || CLIENT_APP_VERSION;
  if (!options.skipReloadGuard && checkAndRecordReloadGuard(targetMarker)) {
    return {
      applied: false,
      reason: 'reload_loop_prevented',
      message:
        'Aplikasi baru saja dimuat ulang untuk menerapkan pembaruan ini. Silakan periksa versi aktif pada pengaturan.',
    };
  }

  if (options.targetVersion) {
    safeStorage.setItem(
      APPLIED_VERSION_KEY,
      JSON.stringify({
        version: options.targetVersion,
        appliedAt: new Date().toISOString(),
      })
    );
  }
  clearSnoozedUpdate();

  let didReload = false;
  const triggerSingleReload = () => {
    if (didReload) return;
    didReload = true;
    if (options.reloadFn) {
      options.reloadFn();
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  if (!hasWaiting && options.allowBuildRefresh) {
    try {
      if (reg?.active?.scriptURL?.includes('dev-sw.js')) {
        await reg.unregister().catch(() => {});
      }
    } catch {
      // ignore dev-sw unregister failures
    }
    await clearStaticAssetCachesOnly();
    triggerSingleReload();
    return {
      applied: true,
      reason: 'build_refreshed',
      message: 'Pembaruan build aplikasi terbaru berhasil diterapkan.',
    };
  }

  const controllerWaiter = createControllerChangeWaiter(1500);

  try {
    // Pass reloadPage=false so vite-plugin-pwa activates SKIP_WAITING cleanly
    // while THIS function owns the single guarded reload (preventing double reloads).
    if (options.updateSW) {
      await Promise.race([
        options.updateSW(false),
        new Promise<void>((resolve) => setTimeout(resolve, 1500)),
      ]).catch(() => {});
    }
    if (waitingWorker && typeof waitingWorker.postMessage === 'function') {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    }
  } catch {
    // proceed to cache cleanup + single controlled reload
  }

  await controllerWaiter.promise;
  controllerWaiter.cancel();

  await clearStaticAssetCachesOnly();
  triggerSingleReload();

  return {
    applied: true,
    reason: 'sw_activated',
    message: 'Pembaruan Service Worker berhasil diaktifkan.',
  };
}
