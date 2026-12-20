export type AndroidDistributionChannel = 'google_play' | 'signed_apk' | 'pwa_twa';
export type IosDistributionChannel = 'app_store' | 'pwa_safari';

export interface AndroidApkReleaseInfo {
  appId?: string;
  latestVersionName: string;
  latestVersionCode: number;
  minSupportedVersionCode: number;
  apkUrl: string;
  distributionChannel: AndroidDistributionChannel;
  sha256?: string;
  expectedSignerSha256?: string;
  fileSizeBytes?: number;
  releaseNotes?: string;
}

export interface IosNativeReleaseInfo {
  latestVersion: string;
  appStoreUrl: string;
  distributionChannel: IosDistributionChannel;
  releaseNotes?: string;
}

export interface AppVersionManifest {
  version: string;
  buildNumber: number;
  releaseDate: string;
  changelog: string[];
  mandatory: boolean;
  minimumSupportedVersion?: string;
  releaseNotesUrl?: string;
  androidApk?: AndroidApkReleaseInfo;
  iosNative?: IosNativeReleaseInfo;
  updatedBy: string;
  updatedAt: string;
}

export interface DeployedBuildInfo {
  version: string;
  packageVersion: string;
  buildNumber: number;
  buildTime: string | null;
  buildFingerprint?: string | null;
  hasDistBuild: boolean;
  hasServiceWorker: boolean;
  distMatchesPackage: boolean;
  distMatchesSource?: boolean;
  environment: 'production' | 'development';
  deploymentVerified: boolean;
  deploymentStatusReason:
    | 'verified_production_dist'
    | 'mode_development'
    | 'dist_not_built'
    | 'dist_stale_vs_package'
    | 'service_worker_missing';
  hostingAutoDeployIntegrated: boolean;
  serverTime: string;
}

export interface AppVersionResponse extends AppVersionManifest {
  serverTime: string;
  deployedBuild?: DeployedBuildInfo;
}

export interface AndroidUpdateManifestResponse {
  appId: string;
  appName: string;
  wrapperConfigured?: boolean;
  latestVersionName: string;
  latestVersionCode: number;
  minSupportedVersionCode: number;
  mandatory: boolean;
  distributionChannel: AndroidDistributionChannel;
  apkUrl: string;
  sha256?: string;
  expectedSignerSha256?: string;
  fileSizeBytes?: number;
  releaseDate: string;
  changelog: string[];
  securityNotice: string;
}

declare global {
  const __APP_VERSION__: string | undefined;
  const __APP_BUILD_TIME__: string | undefined;
  const __APP_BUILD_FINGERPRINT__: string | undefined;
}

export const FALLBACK_APP_VERSION = '2.1.0';

export const CLIENT_APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__
    ? __APP_VERSION__
    : FALLBACK_APP_VERSION;

export const CLIENT_BUILD_TIME: string =
  typeof document !== 'undefined'
    ? document.querySelector('meta[name="cfa-build-time"]')?.getAttribute('content')?.trim() ||
      (typeof __APP_BUILD_TIME__ !== 'undefined' && __APP_BUILD_TIME__ ? __APP_BUILD_TIME__ : '')
    : typeof __APP_BUILD_TIME__ !== 'undefined' && __APP_BUILD_TIME__
    ? __APP_BUILD_TIME__
    : '';

export const CLIENT_BUILD_FINGERPRINT: string =
  typeof document !== 'undefined'
    ? document
        .querySelector('meta[name="cfa-build-fingerprint"]')
        ?.getAttribute('content')
        ?.trim() ||
      (typeof __APP_BUILD_FINGERPRINT__ !== 'undefined' && __APP_BUILD_FINGERPRINT__
        ? __APP_BUILD_FINGERPRINT__
        : '')
    : typeof __APP_BUILD_FINGERPRINT__ !== 'undefined' && __APP_BUILD_FINGERPRINT__
    ? __APP_BUILD_FINGERPRINT__
    : '';

export function getClientBuildIdentity(): {
  version: string;
  buildTime: string;
  buildFingerprint: string;
} {
  const metaTime =
    typeof document !== 'undefined'
      ? document.querySelector('meta[name="cfa-build-time"]')?.getAttribute('content')?.trim()
      : '';
  const metaFp =
    typeof document !== 'undefined'
      ? document
          .querySelector('meta[name="cfa-build-fingerprint"]')
          ?.getAttribute('content')
          ?.trim()
      : '';

  return {
    version: CLIENT_APP_VERSION,
    buildTime: metaTime || CLIENT_BUILD_TIME,
    buildFingerprint: metaFp || CLIENT_BUILD_FINGERPRINT,
  };
}

export const SEMVER_REGEX = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

export function parseSemver(version: string | undefined | null): {
  major: number;
  minor: number;
  patch: number;
  prerelease: string;
} | null {
  if (!version || typeof version !== 'string') return null;
  const match = version.trim().match(SEMVER_REGEX);
  if (!match) return null;
  return {
    major: Number.parseInt(match[1], 10),
    minor: Number.parseInt(match[2], 10),
    patch: Number.parseInt(match[3], 10),
    prerelease: match[4] || '',
  };
}

export function isValidSemver(version: string | undefined | null): boolean {
  return parseSemver(version) !== null;
}

export function normalizeSemver(version: string | undefined | null): string {
  const parsed = parseSemver(version);
  if (!parsed) return '';
  return `${parsed.major}.${parsed.minor}.${parsed.patch}${parsed.prerelease ? `-${parsed.prerelease}` : ''}`;
}

/**
 * Returns > 0 when `a` is newer than `b`, < 0 when `a` is older than `b`, 0 when equal.
 */
export function compareSemver(a: string | undefined | null, b: string | undefined | null): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa && !pb) return 0;
  if (!pa) return -1;
  if (!pb) return 1;

  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;

  if (!pa.prerelease && pb.prerelease) return 1;
  if (pa.prerelease && !pb.prerelease) return -1;
  return pa.prerelease.localeCompare(pb.prerelease);
}

export function isNewerVersion(
  latestVersion: string | undefined | null,
  currentVersion: string | undefined | null = CLIENT_APP_VERSION
): boolean {
  return compareSemver(latestVersion, currentVersion) > 0;
}

export function isVersionBelowMinimum(
  currentVersion: string | undefined | null,
  minimumVersion: string | undefined | null
): boolean {
  if (!minimumVersion || !isValidSemver(minimumVersion)) return false;
  return compareSemver(currentVersion, minimumVersion) < 0;
}

export function suggestNextPatchVersion(version: string | undefined | null): string {
  const parsed = parseSemver(version);
  if (!parsed) return '2.1.1';
  return `${parsed.major}.${parsed.minor}.${parsed.patch + 1}`;
}

export function suggestNextMinorVersion(version: string | undefined | null): string {
  const parsed = parseSemver(version);
  if (!parsed) return '2.2.0';
  return `${parsed.major}.${parsed.minor + 1}.0`;
}

export function versionToBuildNumber(version: string | undefined | null): number {
  const parsed = parseSemver(version);
  if (!parsed) return 210;
  return parsed.major * 10000 + parsed.minor * 100 + parsed.patch;
}

export const ANDROID_PACKAGE_NAME_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

export function isValidAndroidPackageName(packageName: string | undefined | null): boolean {
  if (!packageName || typeof packageName !== 'string') return false;
  const trimmed = packageName.trim();
  return trimmed.length >= 3 && trimmed.length <= 150 && ANDROID_PACKAGE_NAME_REGEX.test(trimmed);
}

export function normalizeSha256Hex(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.replace(/[:\s-]/g, '').trim().toLowerCase();
}

export function isValidSha256(raw: string | undefined | null): boolean {
  const normalized = normalizeSha256Hex(raw);
  return /^[a-f0-9]{64}$/.test(normalized);
}

