import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { registerSW } from 'virtual:pwa-register';
import {
  AndroidUpdateManifestResponse,
  AppVersionManifest,
  CLIENT_APP_VERSION,
  DeployedBuildInfo,
  getClientBuildIdentity,
  isNewerVersion,
  versionToBuildNumber,
} from '../config/appVersion.ts';
import { api } from '../services/api.ts';
import {
  publishAppVersionToFirestore,
  subscribeToAppVersionFirestore,
} from '../services/firestoreDb.ts';
import {
  APP_VERSION_PUBLISHED_EVENT,
  EvaluatedUpdateState,
  UPDATE_CHECK_INTERVAL_MS,
  UPDATE_MIN_THROTTLE_MS,
  applySafeAppUpdate,
  clearSnoozedUpdate,
  clearStaticAssetCachesOnly,
  consumeAppliedUpdateConfirmation,
  evaluateAppUpdateState,
  getSnoozedUpdate,
  isFirestoreSaveInProgress,
  saveSnoozedUpdate,
} from '../utils/appUpdateEvaluator.ts';
import {
  AndroidApkUpdateEvaluation,
  AndroidHostRuntime,
  ApkDownloadProgress,
  InstalledApkIdentity,
  detectAndroidHostRuntime,
  downloadAndVerifyApkUpdate,
  evaluateAndroidApkUpdate,
  getInstalledAndroidApkIdentity,
  getNativeAndroidBridge,
  installVerifiedApkWithBridge,
  isValidExternalHttpsUrl,
} from '../services/nativeUpdateService.ts';

export type SwLifecycleStatus =
  | 'idle'
  | 'checking'
  | 'registered'
  | 'waiting'
  | 'activating'
  | 'unsupported'
  | 'error';

export type FirestoreSyncState = 'unknown' | 'uninitialized' | 'synced' | 'failed' | 'offline';

export interface UpdateFeedbackBanner {
  type: 'info' | 'warning' | 'error' | 'success';
  text: string;
}

export type AppUpdateCheckReason =
  | 'startup'
  | 'interval'
  | 'visibility'
  | 'online'
  | 'server_push'
  | 'manual';

export interface AppUpdateContextValue extends EvaluatedUpdateState {
  buildTime: string;
  clientBuildTime: string;
  clientBuildFingerprint: string;
  deployedBuild: DeployedBuildInfo | null;
  remoteManifest: AppVersionManifest | null;
  firestoreManifest: AppVersionManifest | null;
  androidManifest: AndroidUpdateManifestResponse | null;
  hostRuntime: AndroidHostRuntime;
  installedApkIdentity: InstalledApkIdentity | null;
  androidEvaluation: AndroidApkUpdateEvaluation;
  swStatus: SwLifecycleStatus;
  hasWaitingWorker: boolean;
  isOnline: boolean;
  apkProgress: ApkDownloadProgress | null;
  apkUpdateError: string | null;
  apkNeedsPermission: boolean;
  apkInfoMessage: string | null;
  updateFeedback: UpdateFeedbackBanner | null;
  firestoreSyncState: FirestoreSyncState;
  firestoreSyncError: string | null;
  lastFirestoreSyncAt: Date | null;
  isSyncingFirestore: boolean;
  isChecking: boolean;
  isUpdating: boolean;
  isWaitingForSave: boolean;
  lastCheckedAt: Date | null;
  checkError: string | null;
  checkForUpdates: (reason?: AppUpdateCheckReason) => Promise<AppVersionManifest | null>;
  dismissForLater: () => void;
  applyUpdateNow: () => Promise<void>;
  cancelApkUpdate: () => void;
  openApkInstallSettings: () => Promise<void>;
  clearUpdateFeedback: () => void;
  setFirestorePublishStatus: (synced: boolean, errorMessage?: string | null) => void;
  syncManifestToFirestore: () => Promise<boolean>;
}

const AppUpdateContext = createContext<AppUpdateContextValue | null>(null);

export const AppUpdateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [deployedBuild, setDeployedBuild] = useState<DeployedBuildInfo | null>(null);
  const [remoteManifest, setRemoteManifest] = useState<AppVersionManifest | null>(null);
  const [firestoreManifest, setFirestoreManifest] = useState<AppVersionManifest | null>(null);
  const [androidManifest, setAndroidManifest] = useState<AndroidUpdateManifestResponse | null>(null);
  const [hostRuntime, setHostRuntime] = useState<AndroidHostRuntime>(() =>
    typeof window !== 'undefined' ? detectAndroidHostRuntime(window) : 'web_browser'
  );
  const [installedApkIdentity, setInstalledApkIdentity] = useState<InstalledApkIdentity | null>(
    null
  );

  const [swStatus, setSwStatus] = useState<SwLifecycleStatus>('idle');
  const [hasSwUpdate, setHasSwUpdate] = useState(false);
  const [hasWaitingWorker, setHasWaitingWorker] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [clientBuildIdentity] = useState(() => getClientBuildIdentity());

  const [isChecking, setIsChecking] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isWaitingForSave, setIsWaitingForSave] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  const [apkProgress, setApkProgress] = useState<ApkDownloadProgress | null>(null);
  const [apkUpdateError, setApkUpdateError] = useState<string | null>(null);
  const [apkNeedsPermission, setApkNeedsPermission] = useState(false);
  const [apkInfoMessage, setApkInfoMessage] = useState<string | null>(null);
  const [updateFeedback, setUpdateFeedback] = useState<UpdateFeedbackBanner | null>(null);

  const [firestoreSyncState, setFirestoreSyncState] = useState<FirestoreSyncState>('unknown');
  const [firestoreSyncError, setFirestoreSyncError] = useState<string | null>(null);
  const [lastFirestoreSyncAt, setLastFirestoreSyncAt] = useState<Date | null>(null);
  const [isSyncingFirestore, setIsSyncingFirestore] = useState(false);

  const [snoozedVersion, setSnoozedVersion] = useState<string | null>(() => {
    return getSnoozedUpdate()?.version || null;
  });

  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const lastCheckTimestampRef = useRef<number>(0);
  const apkAbortControllerRef = useRef<AbortController | null>(null);

  const clearUpdateFeedback = useCallback(() => {
    setUpdateFeedback(null);
  }, []);

  const setFirestorePublishStatus = useCallback((synced: boolean, errorMessage?: string | null) => {
    if (synced) {
      setFirestoreSyncState('synced');
      setFirestoreSyncError(null);
      setLastFirestoreSyncAt(new Date());
    } else {
      const onlineNow = typeof navigator === 'undefined' || navigator.onLine;
      setFirestoreSyncState(onlineNow ? 'failed' : 'offline');
      setFirestoreSyncError(
        errorMessage ||
          (onlineNow
            ? 'Sinkronisasi manifest ke Firestore gagal atau ditolak aturan akses.'
            : 'Perangkat sedang offline sehingga manifest belum tersinkron ke Firestore.')
      );
    }
  }, []);

  const syncWaitingWorkerState = useCallback((reg: ServiceWorkerRegistration | null) => {
    if (!reg) return;
    swRegRef.current = reg;
    if (reg.waiting) {
      setHasWaitingWorker(true);
      setHasSwUpdate(true);
      setSwStatus('waiting');
    } else {
      setHasWaitingWorker(false);
      setSwStatus((prev) => (prev === 'activating' ? prev : 'registered'));
    }
  }, []);

  const checkForUpdates = useCallback(
    async (reason: AppUpdateCheckReason = 'manual') => {
      const now = Date.now();
      const bypassThrottle = reason === 'manual' || reason === 'server_push';
      if (!bypassThrottle && now - lastCheckTimestampRef.current < UPDATE_MIN_THROTTLE_MS) {
        return null;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false);
        return null;
      }

      lastCheckTimestampRef.current = now;
      setIsChecking(true);
      setCheckError(null);

      try {
        const runtime = detectAndroidHostRuntime();
        setHostRuntime(runtime);

        const identity = await getInstalledAndroidApkIdentity();
        setInstalledApkIdentity(identity);

        // Keep Service Worker check active on Web/PWA and TWA; skip inside Capacitor local container
        if (runtime !== 'capacitor' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          try {
            const reg = swRegRef.current || (await navigator.serviceWorker.getRegistration()) || null;
            if (reg) {
              swRegRef.current = reg;
              setSwStatus((prev) => (prev === 'waiting' ? prev : 'checking'));
              await reg.update().catch(() => {});
              syncWaitingWorkerState(reg);
            }
          } catch {
            // ignore SW inspection error in unsupported contexts
          }
        }

        const [latest, buildInfo, androidRes] = await Promise.all([
          api.getAppVersion().catch(() => null),
          api.getDeployedBuildInfo().catch(() => null),
          api.getAndroidUpdateManifest().catch(() => null),
        ]);

        const resolvedBuild = buildInfo || latest?.deployedBuild || null;
        if (resolvedBuild) {
          setDeployedBuild(resolvedBuild);
        }

        const effectiveManifest: AppVersionManifest | null =
          latest ||
          (resolvedBuild
            ? {
                version: resolvedBuild.version,
                buildNumber: resolvedBuild.buildNumber || versionToBuildNumber(resolvedBuild.version),
                releaseDate: (resolvedBuild.buildTime || new Date().toISOString()).slice(0, 10),
                changelog: [],
                mandatory: false,
                updatedBy: 'Hosting Build',
                updatedAt: resolvedBuild.buildTime || new Date().toISOString(),
              }
            : null);

        if (latest) {
          setRemoteManifest(latest);
        } else if (effectiveManifest) {
          setRemoteManifest((prev) => {
            if (!prev || isNewerVersion(effectiveManifest.version, prev.version)) {
              return effectiveManifest;
            }
            return prev;
          });
        }

        if (androidRes) {
          setAndroidManifest(androidRes);
        }

        if (latest || resolvedBuild || androidRes) {
          setLastCheckedAt(new Date());
        } else if (reason === 'manual') {
          setCheckError('Tidak dapat memeriksa informasi versi dari server maupun /version.json.');
        }

        const previewEval = evaluateAppUpdateState({
          currentVersion: CLIENT_APP_VERSION,
          remoteManifest: latest || effectiveManifest,
          deployedBuildInfo: resolvedBuild,
          deployedBuildVersion: resolvedBuild?.version ?? null,
          clientBuildTime: clientBuildIdentity.buildTime,
          clientBuildFingerprint: clientBuildIdentity.buildFingerprint,
          hasSwUpdate: Boolean(swRegRef.current?.waiting),
          snoozedVersion: null,
        });

        if (previewEval.isUpdateAvailable) {
          const snoozed = getSnoozedUpdate();
          setSnoozedVersion(snoozed?.version || null);
        } else {
          clearSnoozedUpdate();
          setSnoozedVersion(null);
        }

        return latest || effectiveManifest;
      } catch (err: any) {
        if (reason === 'manual') {
          setCheckError(err?.message || 'Tidak dapat memeriksa pembaruan server.');
        }
        return null;
      } finally {
        setIsChecking(false);
      }
    },
    [syncWaitingWorkerState, clientBuildIdentity.buildTime, clientBuildIdentity.buildFingerprint]
  );

  // Single App-Level Service Worker registration + automatic lifecycle listeners
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let intervalId: number | undefined;
    const cleanupFns: Array<() => void> = [];
    const runtime = detectAndroidHostRuntime(window);
    setHostRuntime(runtime);

    // Capacitor wraps local static assets; SW update applies to Web/PWA & TWA in production
    if (runtime === 'capacitor' || !('serviceWorker' in navigator)) {
      setSwStatus('unsupported');
    } else if (!import.meta.env.PROD) {
      setSwStatus('registered');
      navigator.serviceWorker
        .getRegistrations()
        .then(async (regs) => {
          const hadController = Boolean(navigator.serviceWorker.controller);
          const results = await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
          if (results.some(Boolean)) {
            await clearStaticAssetCachesOnly();
            if (hadController) {
              try {
                const key = 'cfa_dev_sw_cleanup_reload_v1';
                if (!window.sessionStorage.getItem(key)) {
                  window.sessionStorage.setItem(key, '1');
                  window.location.reload();
                }
              } catch {
                // ignore sessionStorage errors
              }
            }
          }
        })
        .catch(() => {});
    } else {
      try {
        const attachRegistrationListeners = (reg: ServiceWorkerRegistration) => {
          syncWaitingWorkerState(reg);

          const watchInstalling = (worker: ServiceWorker | null) => {
            if (!worker) return;
            const onStateChange = () => {
              if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                setHasWaitingWorker(true);
                setHasSwUpdate(true);
                setSwStatus('waiting');
              } else if (worker.state === 'activated' && !reg.waiting) {
                setHasWaitingWorker(false);
                setSwStatus('registered');
              }
            };
            worker.addEventListener('statechange', onStateChange);
            cleanupFns.push(() => worker.removeEventListener('statechange', onStateChange));
          };

          if (reg.installing) {
            watchInstalling(reg.installing);
          }

          const onUpdateFound = () => {
            watchInstalling(reg.installing);
          };
          reg.addEventListener('updatefound', onUpdateFound);
          cleanupFns.push(() => reg.removeEventListener('updatefound', onUpdateFound));
        };

        const updateSW = registerSW({
          immediate: true,
          onNeedRefresh() {
            setHasSwUpdate(true);
            setHasWaitingWorker(true);
            setSwStatus('waiting');
          },
          onRegisteredSW(_swUrl, registration) {
            if (!registration) return;
            attachRegistrationListeners(registration);
          },
          onRegisterError() {
            setSwStatus('error');
          },
        });
        updateSWRef.current = updateSW;

        const onControllerChange = () => {
          setHasWaitingWorker(false);
          setHasSwUpdate(false);
          setSwStatus('registered');
        };
        navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
        cleanupFns.push(() =>
          navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
        );
      } catch {
        setSwStatus('error');
      }
    }

    checkForUpdates('startup');

    intervalId = window.setInterval(() => {
      checkForUpdates('interval');
    }, UPDATE_CHECK_INTERVAL_MS);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdates('visibility');
      }
    };
    const handleOnline = () => {
      setIsOnline(true);
      checkForUpdates('online');
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handlePublishedEvent = (ev: Event) => {
      const customEv = ev as CustomEvent<AppVersionManifest>;
      if (customEv?.detail?.version) {
        setRemoteManifest(customEv.detail);
        setLastCheckedAt(new Date());
        clearSnoozedUpdate();
        setSnoozedVersion(null);
      }
      // Always re-inspect /version.json & SW waiting state after a publish event
      checkForUpdates('manual');
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(APP_VERSION_PUBLISHED_EVENT, handlePublishedEvent);

    // Surface one-time confirmation banner after a user-triggered update reload completes
    const appliedConfirm = consumeAppliedUpdateConfirmation(
      CLIENT_APP_VERSION,
      clientBuildIdentity.buildFingerprint
    );
    if (appliedConfirm) {
      setUpdateFeedback({
        type: 'success',
        text: `Website berhasil diperbarui ke versi terbaru (v${appliedConfirm.version}).`,
      });
    }

    // Real-time SSE listener so connected browsers/PWAs receive update alerts immediately
    // whenever source files, builds, or release manifests change on the Express server.
    // On static hosts (e.g. Vercel) where SSE is unavailable, close gracefully after error
    // and rely on /version.json polling + visibility checks + Firestore appConfig/version.
    let eventSource: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      try {
        eventSource = new EventSource('/api/app-version/events');
        eventSource.addEventListener('version_update', () => {
          void checkForUpdates('server_push');
        });
        eventSource.onerror = () => {
          if (eventSource && eventSource.readyState === EventSource.CLOSED) {
            eventSource = null;
          } else if (eventSource && !window.location.hostname.includes('run.app') && !window.location.hostname.includes('localhost')) {
            // Static host (e.g. Vercel) returns non-SSE/404; stop retrying repeatedly
            try {
              eventSource.close();
            } catch {
              // ignore close errors
            }
            eventSource = null;
          }
        };
      } catch {
        // Fallback polling & focus listeners remain active if EventSource fails
      }
    }

    return () => {
      if (intervalId) window.clearInterval(intervalId);
      if (eventSource) {
        try {
          eventSource.close();
        } catch {
          // ignore close errors
        }
      }
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(APP_VERSION_PUBLISHED_EVENT, handlePublishedEvent);
      cleanupFns.forEach((fn) => fn());
    };
  }, [checkForUpdates, syncWaitingWorkerState]);

  // Real-time Firestore appConfig/version listener for all consumers (before & after login)
  useEffect(() => {
    const unsubscribe = subscribeToAppVersionFirestore(
      (fsData) => {
        const mapped: AppVersionManifest = {
          version: fsData.version,
          buildNumber: fsData.buildNumber || versionToBuildNumber(fsData.version),
          releaseDate: fsData.releaseDate || new Date().toISOString().slice(0, 10),
          changelog: Array.isArray(fsData.changelog) ? fsData.changelog : [],
          mandatory: Boolean(fsData.mandatory),
          minimumSupportedVersion: fsData.minimumSupportedVersion,
          androidApk: fsData.androidApk,
          iosNative: fsData.iosNative,
          updatedBy: fsData.updatedBy || 'Administrator',
          updatedAt: fsData.updatedAt || new Date().toISOString(),
        };

        setFirestoreManifest(mapped);
        setFirestoreSyncState('synced');
        setFirestoreSyncError(null);
        setLastFirestoreSyncAt(new Date());

        setRemoteManifest((prev) => {
          if (
            !prev ||
            isNewerVersion(mapped.version, prev.version) ||
            (mapped.version === prev.version && mapped.updatedAt > prev.updatedAt)
          ) {
            return mapped;
          }
          return prev;
        });
      },
      {
        onMissing: () => {
          setFirestoreManifest(null);
          setFirestoreSyncState('uninitialized');
          setFirestoreSyncError(null);
        },
        onError: (err) => {
          const onlineNow = typeof navigator === 'undefined' || navigator.onLine;
          setFirestoreSyncState(onlineNow ? 'failed' : 'offline');
          setFirestoreSyncError(
            onlineNow
              ? err.message || 'Gagal membaca dokumen Firestore appConfig/version.'
              : 'Perangkat offline — menunggu koneksi untuk sinkronisasi Firestore.'
          );
        },
      }
    );

    return () => {
      unsubscribe();
    };
  }, []);

  const syncManifestToFirestore = useCallback(async (): Promise<boolean> => {
    const source = remoteManifest || firestoreManifest;
    if (!source) return false;
    setIsSyncingFirestore(true);
    try {
      const ok = await publishAppVersionToFirestore(source);
      setFirestorePublishStatus(
        ok,
        ok ? null : 'Sinkronisasi manifest ke Firestore gagal. Pastikan Anda login sebagai Administrator.'
      );
      return ok;
    } finally {
      setIsSyncingFirestore(false);
    }
  }, [remoteManifest, firestoreManifest, setFirestorePublishStatus]);

  const evaluated = useMemo(
    () =>
      evaluateAppUpdateState({
        currentVersion: CLIENT_APP_VERSION,
        remoteManifest,
        deployedBuildInfo: deployedBuild,
        deployedBuildVersion: deployedBuild?.version ?? null,
        clientBuildTime: clientBuildIdentity.buildTime,
        clientBuildFingerprint: clientBuildIdentity.buildFingerprint,
        hasSwUpdate: hasSwUpdate || hasWaitingWorker,
        snoozedVersion,
      }),
    [
      remoteManifest,
      deployedBuild,
      clientBuildIdentity.buildTime,
      clientBuildIdentity.buildFingerprint,
      hasSwUpdate,
      hasWaitingWorker,
      snoozedVersion,
    ]
  );

  const androidEvaluation: AndroidApkUpdateEvaluation = useMemo(() => {
    const manifestSource = androidManifest || remoteManifest?.androidApk;
    const currentCode =
      installedApkIdentity?.versionCode || versionToBuildNumber(CLIENT_APP_VERSION);
    return evaluateAndroidApkUpdate(
      manifestSource,
      currentCode,
      remoteManifest?.changelog || [],
      installedApkIdentity || { runtime: hostRuntime }
    );
  }, [androidManifest, remoteManifest, installedApkIdentity, hostRuntime]);

  const dismissForLater = useCallback(() => {
    const marker = evaluated.updateMarker || evaluated.latestVersion;
    saveSnoozedUpdate(marker);
    setSnoozedVersion(marker);
    setApkUpdateError(null);
    setApkInfoMessage(null);
    setUpdateFeedback(null);
  }, [evaluated.updateMarker, evaluated.latestVersion]);

  const cancelApkUpdate = useCallback(() => {
    if (apkAbortControllerRef.current) {
      apkAbortControllerRef.current.abort();
      apkAbortControllerRef.current = null;
    }
    setIsUpdating(false);
    setApkProgress({
      phase: 'cancelled',
      percent: 0,
      loadedBytes: 0,
      totalBytes: 0,
      message: 'Pembaruan APK dibatalkan. Aplikasi tetap aman digunakan.',
    });
  }, []);

  const openApkInstallSettings = useCallback(async () => {
    const bridge = getNativeAndroidBridge();
    if (bridge?.openInstallPermissionSettings) {
      await bridge.openInstallPermissionSettings();
      setApkNeedsPermission(false);
      setApkInfoMessage(
        'Setelah mengaktifkan izin pemasangan aplikasi, tekan Perbarui Sekarang kembali.'
      );
    }
  }, []);

  const applyUpdateNow = useCallback(async () => {
    if (isUpdating) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setUpdateFeedback({
        type: 'warning',
        text: 'Perangkat sedang offline. Sambungkan ke internet sebelum memperbarui aplikasi.',
      });
      return;
    }

    setIsUpdating(true);
    setApkUpdateError(null);
    setApkInfoMessage(null);
    setApkNeedsPermission(false);
    setUpdateFeedback(null);

    try {
      const isNativeAndroidContainer =
        hostRuntime === 'capacitor' || hostRuntime === 'android_webview';

      // Google Play Store In-App Update path
      if (
        isNativeAndroidContainer &&
        androidEvaluation.updateAvailable &&
        androidEvaluation.actionStrategy === 'play_in_app_update'
      ) {
        const bridge = getNativeAndroidBridge();
        if (bridge?.startPlayInAppUpdate) {
          const playRes = await bridge.startPlayInAppUpdate({
            mandatory: androidEvaluation.mandatory,
          });
          setApkInfoMessage(
            playRes?.message || 'Pembaruan Google Play sedang diproses oleh sistem Android.'
          );
          return;
        }
        if (androidEvaluation.apkUrl && isValidExternalHttpsUrl(androidEvaluation.apkUrl)) {
          if (typeof document !== 'undefined') {
            const link = document.createElement('a');
            link.href = androidEvaluation.apkUrl;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            document.body.appendChild(link);
            link.click();
            link.remove();
          }
          setApkInfoMessage(
            'Halaman resmi Google Play dibuka. Selesaikan pembaruan lalu muat ulang aplikasi.'
          );
          return;
        }
      }

      // Signed HTTPS APK Download + SHA-256 Verification + OS Installer Handoff path
      if (
        isNativeAndroidContainer &&
        androidEvaluation.updateAvailable &&
        androidEvaluation.actionStrategy === 'prompt_user_installer'
      ) {
        const bridge = getNativeAndroidBridge();
        const controller = new AbortController();
        apkAbortControllerRef.current = controller;

        const downloadRes = await downloadAndVerifyApkUpdate({
          apkUrl: androidEvaluation.apkUrl,
          expectedSha256: androidEvaluation.sha256,
          expectedFileSizeBytes: androidEvaluation.fileSizeBytes,
          expectedAppId: androidManifest?.appId || remoteManifest?.androidApk?.appId,
          installedAppId: installedApkIdentity?.appId,
          expectedSignerSha256: androidEvaluation.expectedSignerSha256,
          installedSignerSha256: installedApkIdentity?.signerSha256,
          signal: controller.signal,
          onProgress: (p) => setApkProgress(p),
        });

        apkAbortControllerRef.current = null;

        if (!downloadRes.ok) {
          if (downloadRes.errorCode !== 'ABORTED') {
            setApkUpdateError(downloadRes.errorMessage || 'Gagal memverifikasi paket APK.');
          }
          return;
        }

        setApkProgress({
          phase: 'installing',
          percent: 100,
          loadedBytes: downloadRes.fileSizeBytes || 0,
          totalBytes: downloadRes.fileSizeBytes || 0,
          message: 'Membuka dialog konfirmasi instalasi sistem Android...',
        });

        const installRes = await installVerifiedApkWithBridge({
          bridge,
          apkUrl: androidEvaluation.apkUrl,
          sha256Hex: downloadRes.sha256Hex!,
          expectedAppId:
            androidManifest?.appId ||
            remoteManifest?.androidApk?.appId ||
            installedApkIdentity?.appId ||
            '',
          expectedSignerSha256: androidEvaluation.expectedSignerSha256,
          versionCode: androidEvaluation.latestVersionCode,
          versionName: androidEvaluation.latestVersionName,
          bytes: downloadRes.bytes,
        });

        if (installRes.status === 'permission_required') {
          setApkNeedsPermission(true);
          setApkUpdateError(installRes.message);
          return;
        }
        if (!installRes.ok) {
          setApkUpdateError(installRes.message);
          return;
        }

        setApkInfoMessage(installRes.message);
        return;
      }

      // Standard Web/PWA and TWA Service Worker Update path
      if (isFirestoreSaveInProgress()) {
        setIsWaitingForSave(true);
      }
      setSwStatus('activating');

      const result = await applySafeAppUpdate({
        swRegistration: swRegRef.current,
        updateSW: updateSWRef.current,
        hasWaitingWorker,
        allowBuildRefresh: evaluated.hasDeployedBuildUpdate,
        targetVersion: evaluated.updateMarker || evaluated.latestVersion,
      });

      if (!result.applied) {
        setSwStatus(hasWaitingWorker ? 'waiting' : 'registered');
        setUpdateFeedback({
          type: result.reason === 'reload_loop_prevented' ? 'info' : 'warning',
          text: result.message,
        });
        await checkForUpdates('manual');
      }
    } finally {
      setIsWaitingForSave(false);
      setIsUpdating(false);
      apkAbortControllerRef.current = null;
    }
  }, [
    isUpdating,
    hostRuntime,
    androidEvaluation,
    androidManifest,
    remoteManifest,
    installedApkIdentity,
    hasWaitingWorker,
    evaluated.hasDeployedBuildUpdate,
    evaluated.updateMarker,
    evaluated.latestVersion,
    checkForUpdates,
  ]);

  const shouldShowNotification =
    evaluated.shouldShowNotification ||
    (androidEvaluation.updateAvailable &&
      (hostRuntime === 'capacitor' || hostRuntime === 'android_webview') &&
      (androidEvaluation.mandatory || snoozedVersion !== evaluated.latestVersion));

  const value = useMemo<AppUpdateContextValue>(
    () => ({
      buildTime: deployedBuild?.buildTime || clientBuildIdentity.buildTime,
      clientBuildTime: clientBuildIdentity.buildTime,
      clientBuildFingerprint: clientBuildIdentity.buildFingerprint,
      deployedBuild,
      remoteManifest,
      firestoreManifest,
      androidManifest,
      hostRuntime,
      installedApkIdentity,
      androidEvaluation,
      swStatus,
      hasWaitingWorker,
      isOnline,
      apkProgress,
      apkUpdateError,
      apkNeedsPermission,
      apkInfoMessage,
      updateFeedback,
      firestoreSyncState,
      firestoreSyncError,
      lastFirestoreSyncAt,
      isSyncingFirestore,
      isChecking,
      isUpdating,
      isWaitingForSave,
      lastCheckedAt,
      checkError,
      ...evaluated,
      shouldShowNotification,
      checkForUpdates,
      dismissForLater,
      applyUpdateNow,
      cancelApkUpdate,
      openApkInstallSettings,
      clearUpdateFeedback,
      setFirestorePublishStatus,
      syncManifestToFirestore,
    }),
    [
      deployedBuild,
      clientBuildIdentity.buildTime,
      clientBuildIdentity.buildFingerprint,
      remoteManifest,
      firestoreManifest,
      androidManifest,
      hostRuntime,
      installedApkIdentity,
      androidEvaluation,
      swStatus,
      hasWaitingWorker,
      isOnline,
      apkProgress,
      apkUpdateError,
      apkNeedsPermission,
      apkInfoMessage,
      updateFeedback,
      firestoreSyncState,
      firestoreSyncError,
      lastFirestoreSyncAt,
      isSyncingFirestore,
      isChecking,
      isUpdating,
      isWaitingForSave,
      lastCheckedAt,
      checkError,
      evaluated,
      shouldShowNotification,
      checkForUpdates,
      dismissForLater,
      applyUpdateNow,
      cancelApkUpdate,
      openApkInstallSettings,
      clearUpdateFeedback,
      setFirestorePublishStatus,
      syncManifestToFirestore,
    ]
  );

  return <AppUpdateContext.Provider value={value}>{children}</AppUpdateContext.Provider>;
};

export function useAppUpdateContext(): AppUpdateContextValue {
  const ctx = useContext(AppUpdateContext);
  if (!ctx) {
    throw new Error('useAppUpdateContext harus digunakan di dalam <AppUpdateProvider>.');
  }
  return ctx;
}
