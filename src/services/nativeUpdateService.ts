import {
  AndroidUpdateManifestResponse,
  AppVersionManifest,
  isNewerVersion,
  isValidAndroidPackageName,
  isValidSha256,
  normalizeSha256Hex,
} from '../config/appVersion.ts';

export type AndroidHostRuntime = 'capacitor' | 'android_webview' | 'twa' | 'web_browser';

export type ApkSecurityRejectionReason =
  | 'NONE'
  | 'PACKAGE_NAME_MISMATCH'
  | 'SIGNATURE_MISMATCH'
  | 'TWA_USE_PWA_ONLY';

export interface InstalledApkIdentity {
  runtime: AndroidHostRuntime;
  appId?: string;
  versionName?: string;
  versionCode?: number;
  signerSha256?: string;
  canRequestPackageInstalls?: boolean;
  hasNativeInstallerBridge: boolean;
}

export interface AndroidApkUpdateEvaluation {
  updateAvailable: boolean;
  mandatory: boolean;
  currentVersionCode: number;
  latestVersionName: string;
  latestVersionCode: number;
  minSupportedVersionCode: number;
  distributionChannel: 'google_play' | 'signed_apk' | 'pwa_twa';
  apkUrl: string;
  sha256?: string;
  expectedSignerSha256?: string;
  fileSizeBytes?: number;
  changelog: string[];
  actionStrategy: 'play_in_app_update' | 'prompt_user_installer' | 'pwa_sw_update' | 'up_to_date';
  guidanceMessage: string;
  securityBlockedReason?: ApkSecurityRejectionReason;
  hostRuntime?: AndroidHostRuntime;
}

export interface IosNativeUpdateEvaluation {
  updateAvailable: boolean;
  currentVersion: string;
  latestVersion: string;
  distributionChannel: 'app_store' | 'pwa_safari';
  appStoreUrl: string;
  actionStrategy: 'open_app_store' | 'pwa_sw_update' | 'up_to_date';
  guidanceMessage: string;
}

export interface ApkDownloadProgress {
  phase: 'idle' | 'downloading' | 'verifying' | 'ready' | 'installing' | 'cancelled' | 'error';
  percent: number;
  loadedBytes: number;
  totalBytes: number;
  message: string;
}

export type ApkUpdateErrorCode =
  | 'OFFLINE'
  | 'INVALID_APK_URL'
  | 'MISSING_SHA256'
  | 'SHA256_MISMATCH'
  | 'PACKAGE_NAME_MISMATCH'
  | 'SIGNATURE_MISMATCH'
  | 'PERMISSION_REQUIRED'
  | 'USER_CANCELLED'
  | 'ABORTED'
  | 'NETWORK_ERROR'
  | 'BRIDGE_UNAVAILABLE'
  | 'INSTALL_FAILED';

export interface ApkDownloadAndVerifyResult {
  ok: boolean;
  errorCode?: ApkUpdateErrorCode;
  errorMessage?: string;
  sha256Hex?: string;
  bytes?: Uint8Array;
  fileSizeBytes?: number;
}

export interface NativeAndroidUpdaterBridge {
  getAppInfo?: () =>
    | Promise<{
        appId?: string;
        packageName?: string;
        versionName?: string;
        versionCode?: number | string;
        build?: string;
        signerSha256?: string;
        canRequestPackageInstalls?: boolean;
      }>
    | {
        appId?: string;
        packageName?: string;
        versionName?: string;
        versionCode?: number | string;
        signerSha256?: string;
        canRequestPackageInstalls?: boolean;
      };
  canRequestPackageInstalls?: () => Promise<boolean> | boolean;
  openInstallPermissionSettings?: () => Promise<void> | void;
  installVerifiedApk?: (payload: {
    apkUrl: string;
    expectedSha256: string;
    expectedPackageName: string;
    expectedSignerSha256?: string;
    versionCode: number;
    versionName: string;
    base64Apk?: string;
  }) => Promise<{ status: 'launched' | 'cancelled' | 'permission_required' | 'failed'; message?: string }>;
  startPlayInAppUpdate?: (options: { mandatory: boolean }) => Promise<{ status: string; message?: string }>;
}

export function isValidExternalHttpsUrl(raw: string | undefined | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function detectAndroidHostRuntime(win?: any): AndroidHostRuntime {
  const targetWindow = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!targetWindow) return 'web_browser';

  if (targetWindow.Capacitor?.isNativePlatform?.()) {
    const platform = targetWindow.Capacitor?.getPlatform?.();
    if (!platform || platform === 'android') {
      return 'capacitor';
    }
  }

  if (targetWindow.CastindoAndroidUpdater || targetWindow.AndroidUpdater) {
    return 'android_webview';
  }

  try {
    const referrer = typeof targetWindow.document?.referrer === 'string'
      ? targetWindow.document.referrer
      : '';
    const ua = typeof targetWindow.navigator?.userAgent === 'string'
      ? targetWindow.navigator.userAgent
      : '';
    const isAndroid = /Android/i.test(ua);
    const isTwaReferrer = referrer.startsWith('android-app://');
    const isStandalone = Boolean(
      targetWindow.matchMedia?.('(display-mode: standalone)')?.matches ||
        targetWindow.matchMedia?.('(display-mode: minimal-ui)')?.matches
    );
    if (isTwaReferrer || (isAndroid && isStandalone && !/; wv\)/i.test(ua))) {
      return 'twa';
    }
    if (isAndroid && /; wv\)/i.test(ua)) {
      return 'android_webview';
    }
  } catch {
    // ignore environment detection failures
  }

  return 'web_browser';
}

export function getNativeAndroidBridge(win?: any): NativeAndroidUpdaterBridge | null {
  const targetWindow = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!targetWindow) return null;

  const customBridge: NativeAndroidUpdaterBridge | undefined =
    targetWindow.CastindoAndroidUpdater ||
    targetWindow.AndroidUpdater ||
    targetWindow.Capacitor?.Plugins?.CastindoApkUpdater;

  const capacitorAppPlugin = targetWindow.Capacitor?.Plugins?.App;

  if (!customBridge && !capacitorAppPlugin) {
    return null;
  }

  return {
    getAppInfo: async () => {
      if (customBridge?.getAppInfo) {
        return await customBridge.getAppInfo();
      }
      if (capacitorAppPlugin?.getInfo) {
        const info = await capacitorAppPlugin.getInfo();
        return {
          appId: info?.id,
          versionName: info?.version,
          versionCode: info?.build ? Number(info.build) : undefined,
        };
      }
      return {};
    },
    canRequestPackageInstalls: customBridge?.canRequestPackageInstalls
      ? () => customBridge.canRequestPackageInstalls!()
      : undefined,
    openInstallPermissionSettings: customBridge?.openInstallPermissionSettings
      ? () => customBridge.openInstallPermissionSettings!()
      : undefined,
    installVerifiedApk: customBridge?.installVerifiedApk
      ? (payload) => customBridge.installVerifiedApk!(payload)
      : undefined,
    startPlayInAppUpdate: customBridge?.startPlayInAppUpdate
      ? (opts) => customBridge.startPlayInAppUpdate!(opts)
      : undefined,
  };
}

export async function getInstalledAndroidApkIdentity(
  win?: any
): Promise<InstalledApkIdentity> {
  const runtime = detectAndroidHostRuntime(win);
  const bridge = getNativeAndroidBridge(win);

  if (!bridge || !bridge.getAppInfo) {
    return {
      runtime,
      hasNativeInstallerBridge: Boolean(bridge?.installVerifiedApk || bridge?.startPlayInAppUpdate),
    };
  }

  try {
    const info = await bridge.getAppInfo();
    const rawCode = info?.versionCode ?? (info as any)?.build;
    const parsedCode = typeof rawCode === 'number' ? rawCode : Number.parseInt(String(rawCode || ''), 10);
    const appId = (info?.appId || info?.packageName || '').trim();
    const signerSha256 = normalizeSha256Hex(info?.signerSha256);
    const canInstall =
      typeof info?.canRequestPackageInstalls === 'boolean'
        ? info.canRequestPackageInstalls
        : bridge.canRequestPackageInstalls
        ? Boolean(await bridge.canRequestPackageInstalls())
        : undefined;

    return {
      runtime,
      ...(isValidAndroidPackageName(appId) ? { appId } : {}),
      ...(info?.versionName ? { versionName: String(info.versionName).trim() } : {}),
      ...(Number.isFinite(parsedCode) && parsedCode > 0 ? { versionCode: parsedCode } : {}),
      ...(signerSha256 ? { signerSha256 } : {}),
      canRequestPackageInstalls: canInstall,
      hasNativeInstallerBridge: Boolean(bridge.installVerifiedApk || bridge.startPlayInAppUpdate),
    };
  } catch {
    return {
      runtime,
      hasNativeInstallerBridge: Boolean(bridge.installVerifiedApk || bridge.startPlayInAppUpdate),
    };
  }
}

/**
 * Evaluates Android APK / Google Play / TWA update requirements without claiming
 * unauthorized silent background APK sideloading and enforcing package + signer integrity.
 */
export function evaluateAndroidApkUpdate(
  manifest: AndroidUpdateManifestResponse | AppVersionManifest['androidApk'] | undefined,
  currentVersionCode: number,
  fallbackChangelog: string[] = [],
  installedIdentity?: Partial<InstalledApkIdentity>
): AndroidApkUpdateEvaluation {
  const hostRuntime = installedIdentity?.runtime || 'web_browser';

  if (!manifest) {
    return {
      updateAvailable: false,
      mandatory: false,
      currentVersionCode,
      latestVersionName: '2.1.0',
      latestVersionCode: currentVersionCode,
      minSupportedVersionCode: currentVersionCode,
      distributionChannel: 'pwa_twa',
      apkUrl: '',
      changelog: [],
      actionStrategy: 'pwa_sw_update',
      hostRuntime,
      guidanceMessage:
        'Mode Web/PWA aktif. Pembaruan diterapkan otomatis melalui Service Worker di Chrome Android.',
    };
  }

  const latestVersionCode = Number(manifest.latestVersionCode || 0);
  const minSupportedVersionCode = Number(manifest.minSupportedVersionCode || 0);
  const latestVersionName = manifest.latestVersionName || '2.1.0';
  const channel = manifest.distributionChannel || 'pwa_twa';
  const apkUrl = isValidExternalHttpsUrl(manifest.apkUrl) ? manifest.apkUrl.trim() : '';
  const changelog =
    'changelog' in manifest && Array.isArray(manifest.changelog)
      ? manifest.changelog
      : fallbackChangelog;
  const expectedSignerSha256 = normalizeSha256Hex(manifest.expectedSignerSha256) || undefined;
  const manifestAppId = 'appId' in manifest && manifest.appId ? manifest.appId.trim() : '';

  // Never trigger incompatible .apk sideload installer inside TWA (Chrome Custom Tab)
  if (hostRuntime === 'twa' && channel === 'signed_apk') {
    return {
      updateAvailable: false,
      mandatory: false,
      currentVersionCode,
      latestVersionName,
      latestVersionCode,
      minSupportedVersionCode,
      distributionChannel: 'pwa_twa',
      apkUrl: '',
      sha256: manifest.sha256,
      expectedSignerSha256,
      fileSizeBytes: manifest.fileSizeBytes,
      changelog,
      actionStrategy: 'pwa_sw_update',
      securityBlockedReason: 'TWA_USE_PWA_ONLY',
      hostRuntime,
      guidanceMessage:
        'Aplikasi berjalan dalam mode TWA (Trusted Web Activity). Pembaruan konten dilakukan otomatis melalui PWA Service Worker tanpa installer APK.',
    };
  }

  // Enforce Package Name match when both installed appId and server manifest appId are present
  if (
    installedIdentity?.appId &&
    manifestAppId &&
    installedIdentity.appId.trim() !== manifestAppId
  ) {
    return {
      updateAvailable: false,
      mandatory: false,
      currentVersionCode,
      latestVersionName,
      latestVersionCode,
      minSupportedVersionCode,
      distributionChannel: channel,
      apkUrl: '',
      sha256: manifest.sha256,
      expectedSignerSha256,
      fileSizeBytes: manifest.fileSizeBytes,
      changelog,
      actionStrategy: 'up_to_date',
      securityBlockedReason: 'PACKAGE_NAME_MISMATCH',
      hostRuntime,
      guidanceMessage: `Pembaruan APK dibatalkan demi keamanan: Application ID server (${manifestAppId}) tidak cocok dengan aplikasi terpasang (${installedIdentity.appId}).`,
    };
  }

  // Enforce Signing Certificate SHA-256 match when both installed and expected signer digests are available
  const installedSigner = normalizeSha256Hex(installedIdentity?.signerSha256);
  if (installedSigner && expectedSignerSha256 && installedSigner !== expectedSignerSha256) {
    return {
      updateAvailable: false,
      mandatory: false,
      currentVersionCode,
      latestVersionName,
      latestVersionCode,
      minSupportedVersionCode,
      distributionChannel: channel,
      apkUrl: '',
      sha256: manifest.sha256,
      expectedSignerSha256,
      fileSizeBytes: manifest.fileSizeBytes,
      changelog,
      actionStrategy: 'up_to_date',
      securityBlockedReason: 'SIGNATURE_MISMATCH',
      hostRuntime,
      guidanceMessage:
        'Pembaruan APK dibatalkan demi keamanan: Sertifikat penandatanganan (signing key) rilis baru tidak cocok dengan APK yang terinstal.',
    };
  }

  const effectiveInstalledCode =
    installedIdentity?.versionCode && installedIdentity.versionCode > 0
      ? installedIdentity.versionCode
      : currentVersionCode;

  const hasNewer = latestVersionCode > effectiveInstalledCode;
  const isBelowMin =
    effectiveInstalledCode > 0 &&
    minSupportedVersionCode > 0 &&
    effectiveInstalledCode < minSupportedVersionCode;
  const isMandatory =
    ('mandatory' in manifest ? Boolean(manifest.mandatory) : false) || isBelowMin;

  if (!hasNewer && !isBelowMin) {
    return {
      updateAvailable: false,
      mandatory: false,
      currentVersionCode: effectiveInstalledCode,
      latestVersionName,
      latestVersionCode,
      minSupportedVersionCode,
      distributionChannel: channel,
      apkUrl,
      sha256: manifest.sha256,
      expectedSignerSha256,
      fileSizeBytes: manifest.fileSizeBytes,
      changelog,
      actionStrategy: 'up_to_date',
      securityBlockedReason: 'NONE',
      hostRuntime,
      guidanceMessage: 'Versi Android Anda sudah menggunakan rilis terbaru.',
    };
  }

  if (channel === 'google_play') {
    return {
      updateAvailable: true,
      mandatory: isMandatory,
      currentVersionCode: effectiveInstalledCode,
      latestVersionName,
      latestVersionCode,
      minSupportedVersionCode,
      distributionChannel: channel,
      apkUrl,
      sha256: manifest.sha256,
      expectedSignerSha256,
      fileSizeBytes: manifest.fileSizeBytes,
      changelog,
      actionStrategy: 'play_in_app_update',
      securityBlockedReason: 'NONE',
      hostRuntime,
      guidanceMessage:
        'Pembaruan resmi tersedia melalui Google Play In-App Updates / halaman Google Play Store.',
    };
  }

  if (channel === 'signed_apk') {
    return {
      updateAvailable: true,
      mandatory: isMandatory,
      currentVersionCode: effectiveInstalledCode,
      latestVersionName,
      latestVersionCode,
      minSupportedVersionCode,
      distributionChannel: channel,
      apkUrl,
      sha256: manifest.sha256,
      expectedSignerSha256,
      fileSizeBytes: manifest.fileSizeBytes,
      changelog,
      actionStrategy: 'prompt_user_installer',
      securityBlockedReason: 'NONE',
      hostRuntime,
      guidanceMessage:
        'Unduh APK bertanda tangan resmi via HTTPS, verifikasi checksum SHA-256, lalu konfirmasi instalasi melalui dialog sistem Android.',
    };
  }

  return {
    updateAvailable: true,
    mandatory: isMandatory,
    currentVersionCode: effectiveInstalledCode,
    latestVersionName,
    latestVersionCode,
    minSupportedVersionCode,
    distributionChannel: 'pwa_twa',
    apkUrl,
    sha256: manifest.sha256,
    expectedSignerSha256,
    fileSizeBytes: manifest.fileSizeBytes,
    changelog,
    actionStrategy: 'pwa_sw_update',
    securityBlockedReason: 'NONE',
    hostRuntime,
    guidanceMessage:
      'Aplikasi Android berjalan berbasis PWA/TWA; pembaruan konten dimuat otomatis dari server melalui Service Worker.',
  };
}

export async function computeArrayBufferSha256(buffer: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle) {
    throw new Error('Web Crypto SubtleCrypto API tidak tersedia untuk verifikasi SHA-256.');
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await cryptoApi.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function downloadAndVerifyApkUpdate(params: {
  apkUrl: string;
  expectedSha256?: string;
  expectedFileSizeBytes?: number;
  expectedAppId?: string;
  installedAppId?: string;
  expectedSignerSha256?: string;
  installedSignerSha256?: string;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
  onProgress?: (progress: ApkDownloadProgress) => void;
}): Promise<ApkDownloadAndVerifyResult> {
  const emit = (progress: ApkDownloadProgress) => {
    params.onProgress?.(progress);
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const msg = 'Koneksi internet terputus. Periksa jaringan Anda lalu coba unduh kembali.';
    emit({ phase: 'error', percent: 0, loadedBytes: 0, totalBytes: 0, message: msg });
    return { ok: false, errorCode: 'OFFLINE', errorMessage: msg };
  }

  if (
    params.installedAppId &&
    params.expectedAppId &&
    params.installedAppId.trim() !== params.expectedAppId.trim()
  ) {
    const msg = `Package name tidak cocok (${params.installedAppId} != ${params.expectedAppId}). Pembaruan dibatalkan demi keamanan.`;
    emit({ phase: 'error', percent: 0, loadedBytes: 0, totalBytes: 0, message: msg });
    return { ok: false, errorCode: 'PACKAGE_NAME_MISMATCH', errorMessage: msg };
  }

  const normalizedExpectedSigner = normalizeSha256Hex(params.expectedSignerSha256);
  const normalizedInstalledSigner = normalizeSha256Hex(params.installedSignerSha256);
  if (
    normalizedExpectedSigner &&
    normalizedInstalledSigner &&
    normalizedExpectedSigner !== normalizedInstalledSigner
  ) {
    const msg =
      'Signature APK baru tidak cocok dengan aplikasi terinstal. Pembaruan dibatalkan untuk mencegah kerusakan data.';
    emit({ phase: 'error', percent: 0, loadedBytes: 0, totalBytes: 0, message: msg });
    return { ok: false, errorCode: 'SIGNATURE_MISMATCH', errorMessage: msg };
  }

  if (!isValidExternalHttpsUrl(params.apkUrl)) {
    const msg = 'Alamat APK tidak valid atau tidak menggunakan protokol HTTPS yang aman.';
    emit({ phase: 'error', percent: 0, loadedBytes: 0, totalBytes: 0, message: msg });
    return { ok: false, errorCode: 'INVALID_APK_URL', errorMessage: msg };
  }

  const normalizedExpectedSha = normalizeSha256Hex(params.expectedSha256);
  if (!isValidSha256(normalizedExpectedSha)) {
    const msg =
      'Checksum SHA-256 APK resmi belum tersedia atau tidak valid (harus 64 karakter hex). Pembaruan ditolak.';
    emit({ phase: 'error', percent: 0, loadedBytes: 0, totalBytes: 0, message: msg });
    return { ok: false, errorCode: 'MISSING_SHA256', errorMessage: msg };
  }

  const fetchImpl = params.fetchFn || fetch;
  try {
    emit({
      phase: 'downloading',
      percent: 0,
      loadedBytes: 0,
      totalBytes: params.expectedFileSizeBytes || 0,
      message: 'Menghubungkan ke server distribusi APK resmi...',
    });

    const response = await fetchImpl(params.apkUrl.trim(), {
      method: 'GET',
      cache: 'no-store',
      signal: params.signal,
    });

    if (!response.ok) {
      const msg = `Server mengembalikan status HTTP ${response.status} saat mengunduh paket APK.`;
      emit({ phase: 'error', percent: 0, loadedBytes: 0, totalBytes: 0, message: msg });
      return { ok: false, errorCode: 'NETWORK_ERROR', errorMessage: msg };
    }

    const headerLen = Number(response.headers?.get('content-length') || '0');
    const totalBytes =
      Number.isFinite(headerLen) && headerLen > 0
        ? headerLen
        : params.expectedFileSizeBytes || 0;

    let fullBytes: Uint8Array;
    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let loadedBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loadedBytes += value.byteLength;
          const percent = totalBytes > 0 ? Math.min(99, Math.round((loadedBytes / totalBytes) * 100)) : 50;
          emit({
            phase: 'downloading',
            percent,
            loadedBytes,
            totalBytes: Math.max(totalBytes, loadedBytes),
            message: `Mengunduh paket pembaruan (${percent}%)...`,
          });
        }
      }

      fullBytes = new Uint8Array(loadedBytes);
      let offset = 0;
      for (const chunk of chunks) {
        fullBytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
    } else {
      const buf = await response.arrayBuffer();
      fullBytes = new Uint8Array(buf);
      emit({
        phase: 'downloading',
        percent: 95,
        loadedBytes: fullBytes.byteLength,
        totalBytes: fullBytes.byteLength,
        message: 'Paket APK selesai diunduh...',
      });
    }

    if (params.signal?.aborted) {
      const msg = 'Unduhan pembaruan APK dibatalkan oleh pengguna.';
      emit({ phase: 'cancelled', percent: 0, loadedBytes: 0, totalBytes, message: msg });
      return { ok: false, errorCode: 'ABORTED', errorMessage: msg };
    }

    emit({
      phase: 'verifying',
      percent: 100,
      loadedBytes: fullBytes.byteLength,
      totalBytes: fullBytes.byteLength,
      message: 'Memverifikasi integritas SHA-256 file APK...',
    });

    const actualSha256 = await computeArrayBufferSha256(fullBytes);
    if (actualSha256 !== normalizedExpectedSha) {
      const msg =
        'Verifikasi SHA-256 APK gagal! File terunduh tidak cocok dengan checksum resmi dan telah ditolak.';
      emit({
        phase: 'error',
        percent: 0,
        loadedBytes: fullBytes.byteLength,
        totalBytes: fullBytes.byteLength,
        message: msg,
      });
      return {
        ok: false,
        errorCode: 'SHA256_MISMATCH',
        errorMessage: msg,
        sha256Hex: actualSha256,
      };
    }

    emit({
      phase: 'ready',
      percent: 100,
      loadedBytes: fullBytes.byteLength,
      totalBytes: fullBytes.byteLength,
      message: 'APK terverifikasi aman. Menunggu konfirmasi instalasi sistem Android...',
    });

    return {
      ok: true,
      sha256Hex: actualSha256,
      bytes: fullBytes,
      fileSizeBytes: fullBytes.byteLength,
    };
  } catch (err: any) {
    if (err?.name === 'AbortError' || params.signal?.aborted) {
      const msg = 'Unduhan pembaruan APK dibatalkan oleh pengguna.';
      emit({ phase: 'cancelled', percent: 0, loadedBytes: 0, totalBytes: 0, message: msg });
      return { ok: false, errorCode: 'ABORTED', errorMessage: msg };
    }
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const msg = offline
      ? 'Koneksi internet terputus saat mengunduh APK.'
      : err?.message || 'Gagal mengunduh paket pembaruan APK.';
    emit({ phase: 'error', percent: 0, loadedBytes: 0, totalBytes: 0, message: msg });
    return {
      ok: false,
      errorCode: offline ? 'OFFLINE' : 'NETWORK_ERROR',
      errorMessage: msg,
    };
  }
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
}

export async function installVerifiedApkWithBridge(params: {
  bridge: NativeAndroidUpdaterBridge | null;
  apkUrl: string;
  sha256Hex: string;
  expectedAppId: string;
  expectedSignerSha256?: string;
  versionCode: number;
  versionName: string;
  bytes?: Uint8Array;
}): Promise<{ ok: boolean; status: 'launched' | 'cancelled' | 'permission_required' | 'failed'; errorCode?: ApkUpdateErrorCode; message: string }> {
  const { bridge } = params;
  if (!bridge) {
    return {
      ok: false,
      status: 'failed',
      errorCode: 'BRIDGE_UNAVAILABLE',
      message:
        'Bridge native Android belum terpasang pada pembungkus APK ini. Buka halaman unduhan resmi HTTPS secara manual.',
    };
  }

  if (bridge.canRequestPackageInstalls) {
    const hasPermission = Boolean(await bridge.canRequestPackageInstalls());
    if (!hasPermission) {
      return {
        ok: false,
        status: 'permission_required',
        errorCode: 'PERMISSION_REQUIRED',
        message:
          'Izin "Pasang aplikasi yang tidak dikenal" diperlukan oleh Android sebelum dialog instalasi dapat dibuka.',
      };
    }
  }

  if (!bridge.installVerifiedApk) {
    return {
      ok: false,
      status: 'failed',
      errorCode: 'BRIDGE_UNAVAILABLE',
      message: 'Metode installer APK native belum tersedia pada wrapper ini.',
    };
  }

  const res = await bridge.installVerifiedApk({
    apkUrl: params.apkUrl,
    expectedSha256: params.sha256Hex,
    expectedPackageName: params.expectedAppId,
    expectedSignerSha256: params.expectedSignerSha256,
    versionCode: params.versionCode,
    versionName: params.versionName,
    base64Apk: params.bytes ? uint8ArrayToBase64(params.bytes) : undefined,
  });

  if (res.status === 'cancelled') {
    return {
      ok: false,
      status: 'cancelled',
      errorCode: 'USER_CANCELLED',
      message: res.message || 'Pemasangan pembaruan dibatalkan di dialog sistem Android.',
    };
  }
  if (res.status === 'permission_required') {
    return {
      ok: false,
      status: 'permission_required',
      errorCode: 'PERMISSION_REQUIRED',
      message:
        res.message ||
        'Aktifkan izin pemasangan aplikasi pada pengaturan Android lalu tekan Perbarui Sekarang kembali.',
    };
  }
  if (res.status !== 'launched') {
    return {
      ok: false,
      status: 'failed',
      errorCode: 'INSTALL_FAILED',
      message: res.message || 'Gagal membuka installer paket Android.',
    };
  }

  return {
    ok: true,
    status: 'launched',
    message:
      res.message ||
      'Dialog instalasi resmi Android dibuka. Silakan konfirmasi pemasangan untuk memperbarui ke versi terbaru.',
  };
}

/**
 * Evaluates iOS Native App Store updates alongside iOS Safari PWA updates.
 */
export function evaluateIosNativeUpdate(
  manifest: AppVersionManifest | undefined,
  currentIosVersion: string
): IosNativeUpdateEvaluation {
  const ios = manifest?.iosNative;
  if (!ios || ios.distributionChannel === 'pwa_safari') {
    return {
      updateAvailable: isNewerVersion(manifest?.version, currentIosVersion),
      currentVersion: currentIosVersion,
      latestVersion: manifest?.version || currentIosVersion,
      distributionChannel: 'pwa_safari',
      appStoreUrl: '',
      actionStrategy: 'pwa_sw_update',
      guidanceMessage:
        'Pada iPhone/iPad (Safari PWA), pembaruan diperiksa otomatis saat aplikasi dibuka kembali ke latar depan.',
    };
  }

  const latestVersion = ios.latestVersion || manifest?.version || currentIosVersion;
  const hasNewer = isNewerVersion(latestVersion, currentIosVersion);
  const safeStoreUrl = isValidExternalHttpsUrl(ios.appStoreUrl) ? ios.appStoreUrl.trim() : '';

  return {
    updateAvailable: hasNewer,
    currentVersion: currentIosVersion,
    latestVersion,
    distributionChannel: 'app_store',
    appStoreUrl: safeStoreUrl,
    actionStrategy: hasNewer ? 'open_app_store' : 'up_to_date',
    guidanceMessage: hasNewer
      ? 'Versi terbaru aplikasi iOS tersedia di Apple App Store.'
      : 'Aplikasi iOS Anda sudah menggunakan versi App Store terbaru.',
  };
}
