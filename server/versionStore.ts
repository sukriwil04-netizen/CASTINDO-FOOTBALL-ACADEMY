import fs from 'node:fs';
import path from 'node:path';
import {
  AndroidApkReleaseInfo,
  AndroidUpdateManifestResponse,
  AppVersionManifest,
  DeployedBuildInfo,
  IosNativeReleaseInfo,
  compareSemver,
  isValidAndroidPackageName,
  isValidSemver,
  normalizeSemver,
  normalizeSha256Hex,
  versionToBuildNumber,
} from '../src/config/appVersion.ts';
import { computeSourceSnapshot } from './buildFingerprint.ts';

export interface VersionStoreOptions {
  filePath?: string;
  initialManifest?: AppVersionManifest;
}

export function readPackageJsonVersion(): string {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    if (fs.existsSync(pkgPath)) {
      const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      const v = typeof parsed?.version === 'string' ? parsed.version : '';
      if (isValidSemver(v) && v !== '0.0.0') {
        return normalizeSemver(v);
      }
    }
  } catch {
    // ignore and fallback
  }
  return '2.1.0';
}

export function getDeployedBuildMetadata(baseDir: string = process.cwd()): DeployedBuildInfo {
  const packageVersion = readPackageJsonVersion();
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(baseDir, 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const distVersionPath = path.join(distDir, 'version.json');
  const distSwPath = path.join(distDir, 'sw.js');
  const liveSnapshot = computeSourceSnapshot(baseDir);

  let distVersion: string | null = null;
  let distBuildTime: string | null = null;
  let distBuildFingerprint: string | null = null;

  try {
    if (fs.existsSync(distVersionPath)) {
      const parsed = JSON.parse(fs.readFileSync(distVersionPath, 'utf-8'));
      if (typeof parsed?.version === 'string' && isValidSemver(parsed.version)) {
        distVersion = normalizeSemver(parsed.version);
      }
      if (typeof parsed?.buildTime === 'string' && parsed.buildTime.trim()) {
        distBuildTime = parsed.buildTime.trim();
      }
      if (typeof parsed?.buildFingerprint === 'string' && parsed.buildFingerprint.trim()) {
        distBuildFingerprint = parsed.buildFingerprint.trim();
      }
    }
  } catch {
    // ignore corrupt dist/version.json
  }

  const hasDistBuild = fs.existsSync(distIndexPath) && fs.existsSync(distVersionPath);
  const hasServiceWorker = fs.existsSync(distSwPath);
  const effectiveVersion = isProd && distVersion ? distVersion : packageVersion;
  const distMatchesPackage = Boolean(distVersion && distVersion === packageVersion);
  const distMatchesSource = Boolean(
    hasDistBuild &&
      distMatchesPackage &&
      (!distBuildFingerprint || distBuildFingerprint === liveSnapshot.fingerprint)
  );

  let deploymentStatusReason: DeployedBuildInfo['deploymentStatusReason'] =
    'verified_production_dist';
  if (!isProd) {
    deploymentStatusReason = 'mode_development';
  } else if (!hasDistBuild) {
    deploymentStatusReason = 'dist_not_built';
  } else if (!hasServiceWorker) {
    deploymentStatusReason = 'service_worker_missing';
  } else if (!distMatchesPackage) {
    deploymentStatusReason = 'dist_stale_vs_package';
  }

  const deploymentVerified = deploymentStatusReason === 'verified_production_dist';
  const effectiveBuildFingerprint = isProd
    ? distBuildFingerprint || liveSnapshot.fingerprint
    : liveSnapshot.fingerprint;
  const effectiveBuildTime = isProd
    ? distBuildTime
    : distMatchesSource && distBuildTime
    ? distBuildTime
    : liveSnapshot.latestModifiedAt;

  return {
    version: effectiveVersion,
    packageVersion,
    buildNumber: versionToBuildNumber(effectiveVersion),
    buildTime: effectiveBuildTime,
    buildFingerprint: effectiveBuildFingerprint,
    hasDistBuild,
    hasServiceWorker,
    distMatchesPackage,
    distMatchesSource,
    environment: isProd ? 'production' : 'development',
    deploymentVerified,
    deploymentStatusReason,
    hostingAutoDeployIntegrated: false,
    serverTime: new Date().toISOString(),
  };
}

export function sanitizeSafeHttpUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/')) {
    return trimmed.slice(0, 500);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return undefined;
    }
    return parsed.toString().slice(0, 500);
  } catch {
    return undefined;
  }
}

export function createDefaultAppVersionManifest(): AppVersionManifest {
  const pkgVersion = readPackageJsonVersion();
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const buildNum = versionToBuildNumber(pkgVersion);

  return {
    version: pkgVersion,
    buildNumber: buildNum,
    releaseDate: today,
    changelog: [
      'Sistem pembaruan aplikasi otomatis (PWA & Service Worker) agar pengguna selalu mendapat versi terbaru tanpa mengganti link.',
      'Notifikasi pembaruan di dalam aplikasi lengkap dengan catatan perubahan serta pilihan Perbarui Sekarang atau Nanti.',
      'Perlindungan sesi login Firebase Auth dan data Firestore saat proses pembaruan berlangsung.',
    ],
    mandatory: false,
    androidApk: {
      latestVersionName: pkgVersion,
      latestVersionCode: buildNum,
      minSupportedVersionCode: buildNum,
      apkUrl: '',
      distributionChannel: 'pwa_twa',
      releaseNotes:
        'Disarankan menggunakan instalasi PWA melalui Google Chrome atau Google Play Store / Trusted Web Activity.',
    },
    iosNative: {
      latestVersion: pkgVersion,
      appStoreUrl: '',
      distributionChannel: 'pwa_safari',
      releaseNotes:
        'Pengguna iPhone/iPad disarankan menggunakan Safari Add to Home Screen atau pembaruan resmi melalui App Store jika memakai aplikasi native.',
    },
    updatedBy: 'System Init',
    updatedAt: nowIso,
  };
}

export function sanitizeChangelog(raw: unknown): string[] {
  let items: string[] = [];
  if (Array.isArray(raw)) {
    items = raw.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean);
  } else if (typeof raw === 'string') {
    items = raw
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(Boolean);
  }

  return items.slice(0, 20).map((line) => line.slice(0, 300));
}

export class AppVersionStore {
  private static instance: AppVersionStore | null = null;
  private filePath: string;
  private manifest: AppVersionManifest;

  public constructor(options: VersionStoreOptions = {}) {
    this.filePath =
      options.filePath || path.resolve(process.cwd(), 'data', 'app_version.json');
    if (options.initialManifest) {
      this.manifest = options.initialManifest;
    } else {
      this.manifest = this.loadFromDisk();
    }
  }

  public static getInstance(): AppVersionStore {
    if (!AppVersionStore.instance) {
      AppVersionStore.instance = new AppVersionStore();
    }
    return AppVersionStore.instance;
  }

  private loadFromDisk(): AppVersionManifest {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && isValidSemver(parsed.version)) {
          return {
            ...createDefaultAppVersionManifest(),
            ...parsed,
            version: normalizeSemver(parsed.version),
            buildNumber:
              typeof parsed.buildNumber === 'number' && parsed.buildNumber > 0
                ? parsed.buildNumber
                : versionToBuildNumber(parsed.version),
            changelog: sanitizeChangelog(parsed.changelog),
            mandatory: Boolean(parsed.mandatory),
          };
        }
      }
    } catch (err) {
      console.warn('[AppVersionStore] Failed reading app_version.json, using default:', err);
    }

    const fallback = createDefaultAppVersionManifest();
    this.saveToDisk(fallback);
    return fallback;
  }

  private saveToDisk(data: AppVersionManifest): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[AppVersionStore] Could not write app_version.json:', err);
    }
  }

  public getManifest(): AppVersionManifest {
    return {
      ...this.manifest,
      changelog: [...(this.manifest.changelog || [])],
      androidApk: this.manifest.androidApk ? { ...this.manifest.androidApk } : undefined,
      iosNative: this.manifest.iosNative ? { ...this.manifest.iosNative } : undefined,
    };
  }

  public getAndroidUpdateManifest(): AndroidUpdateManifestResponse {
    const m = this.manifest;
    const apk = m.androidApk;
    const configuredAppId =
      (apk?.appId && isValidAndroidPackageName(apk.appId) ? apk.appId.trim() : '') ||
      (process.env.ANDROID_APP_ID && isValidAndroidPackageName(process.env.ANDROID_APP_ID)
        ? process.env.ANDROID_APP_ID.trim()
        : '');

    return {
      appId: configuredAppId || 'id.castindofa.academy',
      appName: 'Castindo Football Academy',
      wrapperConfigured: Boolean(configuredAppId),
      latestVersionName: apk?.latestVersionName || m.version,
      latestVersionCode: apk?.latestVersionCode || m.buildNumber,
      minSupportedVersionCode: apk?.minSupportedVersionCode || m.buildNumber,
      mandatory: Boolean(m.mandatory),
      distributionChannel: apk?.distributionChannel || 'pwa_twa',
      apkUrl: apk?.apkUrl || '',
      sha256: apk?.sha256,
      expectedSignerSha256: apk?.expectedSignerSha256,
      fileSizeBytes: apk?.fileSizeBytes,
      releaseDate: m.releaseDate,
      changelog: m.changelog || [],
      securityNotice:
        'Pembaruan APK Android harus melalui Google Play In-App Updates atau paket APK bertanda tangan digital resmi via HTTPS + verifikasi SHA-256 dengan konfirmasi pengguna (ACTION_INSTALL_PACKAGE). Tidak ada pemasangan APK diam-diam tanpa otorisasi OS.',
    };
  }

  public publishVersion(
    input: {
      version?: unknown;
      releaseDate?: unknown;
      changelog?: unknown;
      mandatory?: unknown;
      minimumSupportedVersion?: unknown;
      androidApk?: Partial<AndroidApkReleaseInfo>;
      iosNative?: Partial<IosNativeReleaseInfo>;
    },
    actorName: string
  ): AppVersionManifest {
    const rawVersion = typeof input.version === 'string' ? input.version.trim() : '';
    if (!isValidSemver(rawVersion)) {
      throw new Error(
        'Format nomor versi tidak valid. Gunakan format SemVer seperti 2.1.0 atau 2.2.0.'
      );
    }

    const normalizedVersion = normalizeSemver(rawVersion);
    if (compareSemver(normalizedVersion, this.manifest.version) < 0) {
      throw new Error(
        `Versi manifest (${normalizedVersion}) tidak boleh lebih rendah dari versi sebelumnya (${this.manifest.version}).`
      );
    }
    const changelog = sanitizeChangelog(input.changelog);
    if (changelog.length === 0) {
      throw new Error('Deskripsi perubahan (changelog) minimal harus berisi 1 poin.');
    }

    const releaseDateRaw =
      typeof input.releaseDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(input.releaseDate.trim())
        ? input.releaseDate.trim().slice(0, 10)
        : new Date().toISOString().slice(0, 10);

    const minSupportedRaw =
      typeof input.minimumSupportedVersion === 'string' &&
      isValidSemver(input.minimumSupportedVersion)
        ? normalizeSemver(input.minimumSupportedVersion)
        : this.manifest.minimumSupportedVersion;

    const prevApk = this.manifest.androidApk;
    const nextBuildNumber = versionToBuildNumber(normalizedVersion);

    let androidApk: AndroidApkReleaseInfo | undefined = prevApk;
    if (input.androidApk && typeof input.androidApk === 'object') {
      const apkVer =
        typeof input.androidApk.latestVersionName === 'string' &&
        isValidSemver(input.androidApk.latestVersionName)
          ? normalizeSemver(input.androidApk.latestVersionName)
          : normalizedVersion;
      const channel =
        input.androidApk.distributionChannel === 'google_play' ||
        input.androidApk.distributionChannel === 'signed_apk' ||
        input.androidApk.distributionChannel === 'pwa_twa'
          ? input.androidApk.distributionChannel
          : prevApk?.distributionChannel || 'pwa_twa';

      const rawAppId =
        typeof input.androidApk.appId === 'string' ? input.androidApk.appId.trim() : '';
      if (rawAppId && !isValidAndroidPackageName(rawAppId)) {
        throw new Error(
          'Application ID / package name Android tidak valid (contoh format: id.castindofa.academy).'
        );
      }
      const resolvedAppId = rawAppId || prevApk?.appId || undefined;

      const rawApkUrlInput =
        typeof input.androidApk.apkUrl === 'string' ? input.androidApk.apkUrl.trim() : '';
      const safeApkUrl = sanitizeSafeHttpUrl(rawApkUrlInput) || '';
      if (rawApkUrlInput && channel === 'signed_apk' && !safeApkUrl.startsWith('https://')) {
        throw new Error('Alamat unduhan APK resmi wajib menggunakan protokol HTTPS yang aman.');
      }

      const rawSha =
        typeof input.androidApk.sha256 === 'string'
          ? normalizeSha256Hex(input.androidApk.sha256).slice(0, 128)
          : prevApk?.sha256;
      const rawSignerSha =
        typeof input.androidApk.expectedSignerSha256 === 'string'
          ? normalizeSha256Hex(input.androidApk.expectedSignerSha256).slice(0, 128)
          : prevApk?.expectedSignerSha256;

      const versionCode = Number(input.androidApk.latestVersionCode);
      const resolvedVersionCode =
        Number.isFinite(versionCode) && versionCode > 0 ? Math.round(versionCode) : nextBuildNumber;

      if (
        (channel === 'signed_apk' || channel === 'google_play') &&
        prevApk?.latestVersionCode &&
        resolvedVersionCode < prevApk.latestVersionCode
      ) {
        throw new Error(
          `versionCode APK (${resolvedVersionCode}) tidak boleh lebih rendah dari versi sebelumnya (${prevApk.latestVersionCode}).`
        );
      }

      const minCode = Number(input.androidApk.minSupportedVersionCode);
      const resolvedMinCode =
        Number.isFinite(minCode) && minCode > 0 ? Math.round(minCode) : resolvedVersionCode;

      const rawFileSize = Number(input.androidApk.fileSizeBytes);
      const resolvedFileSize =
        Number.isFinite(rawFileSize) && rawFileSize > 0
          ? Math.round(rawFileSize)
          : prevApk?.fileSizeBytes;

      androidApk = {
        ...(resolvedAppId ? { appId: resolvedAppId } : {}),
        latestVersionName: apkVer,
        latestVersionCode: resolvedVersionCode,
        minSupportedVersionCode: Math.min(resolvedMinCode, resolvedVersionCode),
        apkUrl: safeApkUrl,
        distributionChannel: channel,
        sha256: rawSha || undefined,
        ...(rawSignerSha ? { expectedSignerSha256: rawSignerSha } : {}),
        ...(resolvedFileSize ? { fileSizeBytes: resolvedFileSize } : {}),
        releaseNotes:
          typeof input.androidApk.releaseNotes === 'string'
            ? input.androidApk.releaseNotes.trim().slice(0, 400)
            : prevApk?.releaseNotes,
      };
    }

    const prevIos = this.manifest.iosNative;
    let iosNative: IosNativeReleaseInfo | undefined = prevIos;
    if (input.iosNative && typeof input.iosNative === 'object') {
      const iosVer =
        typeof input.iosNative.latestVersion === 'string' &&
        isValidSemver(input.iosNative.latestVersion)
          ? normalizeSemver(input.iosNative.latestVersion)
          : normalizedVersion;
      const iosChannel =
        input.iosNative.distributionChannel === 'app_store' ||
        input.iosNative.distributionChannel === 'pwa_safari'
          ? input.iosNative.distributionChannel
          : prevIos?.distributionChannel || 'pwa_safari';
      iosNative = {
        latestVersion: iosVer,
        appStoreUrl: sanitizeSafeHttpUrl(input.iosNative.appStoreUrl) || '',
        distributionChannel: iosChannel,
        releaseNotes:
          typeof input.iosNative.releaseNotes === 'string'
            ? input.iosNative.releaseNotes.trim().slice(0, 400)
            : prevIos?.releaseNotes,
      };
    }

    const nextManifest: AppVersionManifest = {
      version: normalizedVersion,
      buildNumber: nextBuildNumber,
      releaseDate: releaseDateRaw,
      changelog,
      mandatory: Boolean(input.mandatory),
      minimumSupportedVersion: minSupportedRaw,
      androidApk,
      iosNative,
      updatedBy: (actorName || 'Administrator').trim().slice(0, 120),
      updatedAt: new Date().toISOString(),
    };

    this.manifest = nextManifest;
    this.saveToDisk(nextManifest);
    return this.getManifest();
  }
}
