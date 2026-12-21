import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Globe,
  HardDrive,
  Laptop,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Smartphone,
  Tablet,
  Terminal,
} from 'lucide-react';
import {
  AndroidDistributionChannel,
  IosDistributionChannel,
  compareSemver,
  isValidAndroidPackageName,
  isValidSemver,
  isValidSha256,
  normalizeSemver,
  suggestNextMinorVersion,
  suggestNextPatchVersion,
  versionToBuildNumber,
} from '../../config/appVersion.ts';
import { APP_VERSION_PUBLISHED_EVENT, useAppUpdate } from '../../hooks/useAppUpdate.ts';
import { api } from '../../services/api.ts';
import { publishAppVersionToFirestore } from '../../services/firestoreDb.ts';
import { formatIndonesianDate } from '../../utils/formatters.ts';

interface AppUpdateManagementCardProps {
  isAdmin: boolean;
  onStatusMessage?: (msg: string) => void;
}

function formatBuildTimeDisplay(iso: string | null | undefined): string {
  if (!iso) return 'Belum tersedia (Mode Dev / Belum dibuild)';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })} ${d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
}

export const AppUpdateManagementCard: React.FC<AppUpdateManagementCardProps> = ({
  isAdmin,
  onStatusMessage,
}) => {
  const {
    currentVersion,
    latestVersion,
    buildTime,
    clientBuildTime,
    clientBuildFingerprint,
    deployedBuild,
    deployedBuildVersion,
    remoteManifest,
    firestoreManifest,
    hostRuntime,
    installedApkIdentity,
    swStatus,
    hasWaitingWorker,
    isUpdateAvailable,
    hasServerUpdate,
    hasSwUpdate,
    hasBuildRevisionUpdate,
    isMandatory,
    syncStatus,
    syncWarningMessage,
    changelog,
    releaseDate,
    firestoreSyncState,
    firestoreSyncError,
    lastFirestoreSyncAt,
    isSyncingFirestore,
    updateFeedback,
    isChecking,
    isUpdating,
    lastCheckedAt,
    checkError,
    checkForUpdates,
    applyUpdateNow,
    clearUpdateFeedback,
    setFirestorePublishStatus,
    syncManifestToFirestore,
  } = useAppUpdate();

  const previousManifestVersion = remoteManifest?.version || currentVersion;

  const [newVersion, setNewVersion] = useState(() => suggestNextPatchVersion(previousManifestVersion));
  const [newMinSupportedVersion, setNewMinSupportedVersion] = useState('');
  const [newReleaseDate, setNewReleaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newChangelogText, setNewChangelogText] = useState(
    'Perbaikan stabilitas & peningkatan kecepatan sinkronisasi Firebase\nOptimasi tampilan di perangkat Android, iOS, tablet, dan Windows'
  );
  const [newMandatory, setNewMandatory] = useState(false);

  const [showMobileNativeConfig, setShowMobileNativeConfig] = useState(false);
  const [showBuildDeployGuide, setShowBuildDeployGuide] = useState(false);
  const [androidChannel, setAndroidChannel] = useState<AndroidDistributionChannel>('pwa_twa');
  const [androidAppId, setAndroidAppId] = useState('');
  const [androidVersionCode, setAndroidVersionCode] = useState(() =>
    String(versionToBuildNumber(suggestNextPatchVersion(previousManifestVersion)))
  );
  const [androidMinVersionCode, setAndroidMinVersionCode] = useState(() =>
    String(versionToBuildNumber(currentVersion))
  );
  const [androidApkUrl, setAndroidApkUrl] = useState('');
  const [androidSha256, setAndroidSha256] = useState('');
  const [androidSignerSha256, setAndroidSignerSha256] = useState('');
  const [androidFileSizeBytes, setAndroidFileSizeBytes] = useState('');
  const [iosChannel, setIosChannel] = useState<IosDistributionChannel>('pwa_safari');
  const [iosAppStoreUrl, setIosAppStoreUrl] = useState('');

  const [isPublishing, setIsPublishing] = useState(false);
  const [publishFeedback, setPublishFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (remoteManifest) {
      setNewVersion((prev) => {
        if (!prev || prev === currentVersion || prev === remoteManifest.version) {
          return suggestNextPatchVersion(remoteManifest.version);
        }
        return prev;
      });
      if (remoteManifest.minimumSupportedVersion) {
        setNewMinSupportedVersion(remoteManifest.minimumSupportedVersion);
      }
      if (remoteManifest.androidApk) {
        setAndroidChannel(remoteManifest.androidApk.distributionChannel || 'pwa_twa');
        setAndroidAppId(remoteManifest.androidApk.appId || '');
        setAndroidVersionCode(
          String(
            remoteManifest.androidApk.latestVersionCode ||
              versionToBuildNumber(suggestNextPatchVersion(remoteManifest.version))
          )
        );
        setAndroidMinVersionCode(
          String(
            remoteManifest.androidApk.minSupportedVersionCode ||
              versionToBuildNumber(remoteManifest.version)
          )
        );
        setAndroidApkUrl(remoteManifest.androidApk.apkUrl || '');
        setAndroidSha256(remoteManifest.androidApk.sha256 || '');
        setAndroidSignerSha256(remoteManifest.androidApk.expectedSignerSha256 || '');
        setAndroidFileSizeBytes(
          remoteManifest.androidApk.fileSizeBytes
            ? String(remoteManifest.androidApk.fileSizeBytes)
            : ''
        );
      }
      if (remoteManifest.iosNative) {
        setIosChannel(remoteManifest.iosNative.distributionChannel || 'pwa_safari');
        setIosAppStoreUrl(remoteManifest.iosNative.appStoreUrl || '');
      }
    }
  }, [remoteManifest?.version, currentVersion]);

  const handleVersionPreset = (targetVer: string) => {
    setNewVersion(targetVer);
    setAndroidVersionCode(String(versionToBuildNumber(targetVer)));
  };

  const formVersionValid = isValidSemver(newVersion);
  const isDraftNotNewerThanPrevious =
    formVersionValid && compareSemver(normalizeSemver(newVersion), previousManifestVersion) <= 0;
  const isDraftLowerThanPrevious =
    formVersionValid && compareSemver(normalizeSemver(newVersion), previousManifestVersion) < 0;

  const isFirestoreVersionMismatch = Boolean(
    firestoreManifest?.version &&
      remoteManifest?.version &&
      firestoreManifest.version !== remoteManifest.version
  );

  const handleManualSyncFirestore = async () => {
    setPublishFeedback(null);
    const ok = await syncManifestToFirestore();
    if (ok) {
      const msg = `Dokumen Firestore appConfig/version berhasil disinkronkan ke v${remoteManifest?.version || currentVersion}. Semua pengguna kini menerima pembaruan real-time.`;
      setPublishFeedback({ type: 'success', text: msg });
      onStatusMessage?.(msg);
    } else {
      setPublishFeedback({
        type: 'error',
        text: 'Gagal menyinkronkan manifest ke Firestore. Pastikan Anda login sebagai Administrator yang terverifikasi.',
      });
    }
  };

  const isStaticProductionBuild = Boolean(
    deployedBuild &&
      deployedBuild.environment === 'production' &&
      !deployedBuild.deploymentStatusReason
  );
  const isBuildVerified = Boolean(deployedBuild?.deploymentVerified || isStaticProductionBuild);

  const deploymentLabel = !deployedBuild
    ? 'Memeriksa server...'
    : deployedBuild.deploymentVerified
    ? 'Terverifikasi (dist/ produksi)'
    : isStaticProductionBuild
    ? 'Build Produksi (Hosting Statis)'
    : deployedBuild.deploymentStatusReason === 'mode_development'
    ? 'Mode Development (Vite Dev)'
    : deployedBuild.deploymentStatusReason === 'dist_not_built'
    ? 'Folder dist/ belum dibangun'
    : deployedBuild.deploymentStatusReason === 'dist_stale_vs_package'
    ? 'dist/ belum sinkron dengan package.json'
    : 'Service Worker (sw.js) belum ditemukan';

  const swStatusLabel =
    swStatus === 'waiting'
      ? 'Menunggu Aktivasi (Paket Baru Siap)'
      : swStatus === 'activating'
      ? 'Mengaktifkan Service Worker...'
      : swStatus === 'registered'
      ? 'Aktif & Terdaftar'
      : swStatus === 'checking'
      ? 'Memeriksa pembaruan...'
      : swStatus === 'error'
      ? 'Gagal mendaftar Service Worker'
      : swStatus === 'unsupported'
      ? hostRuntime === 'capacitor'
        ? 'Mode Native APK (Tanpa SW)'
        : 'Tidak didukung di konteks ini'
      : 'Menginisialisasi...';

  const syncBadgeLabel =
    syncStatus === 'aligned'
      ? 'Sinkron (Build = Manifest)'
      : syncStatus === 'update_ready'
      ? 'Sinkron & Pembaruan Siap'
      : syncStatus === 'manifest_ahead_of_build'
      ? 'Manifest > Build Ter-deploy'
      : syncStatus === 'build_ahead_of_manifest'
      ? 'Build > Release Manifest'
      : 'Menunggu Sinkronisasi';

  const handlePublishNewVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishFeedback(null);

    if (!isValidSemver(newVersion)) {
      setPublishFeedback({
        type: 'error',
        text: 'Format nomor versi baru harus SemVer yang valid (contoh: 2.1.1 atau 2.2.0).',
      });
      return;
    }

    if (newMinSupportedVersion.trim() && !isValidSemver(newMinSupportedVersion)) {
      setPublishFeedback({
        type: 'error',
        text: 'Format minimumSupportedVersion harus SemVer yang valid (contoh: 2.0.0).',
      });
      return;
    }

    const normalizedNew = normalizeSemver(newVersion);
    if (compareSemver(normalizedNew, previousManifestVersion) < 0) {
      setPublishFeedback({
        type: 'error',
        text: `Nomor versi (${normalizedNew}) tidak boleh lebih rendah daripada manifest sebelumnya (${previousManifestVersion}).`,
      });
      return;
    }

    const lines = newChangelogText
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setPublishFeedback({
        type: 'error',
        text: 'Tuliskan minimal 1 poin deskripsi perubahan pada daftar changelog.',
      });
      return;
    }

    if (androidAppId.trim() && !isValidAndroidPackageName(androidAppId.trim())) {
      setPublishFeedback({
        type: 'error',
        text: 'Format Application ID Android tidak valid (contoh: id.castindofa.academy).',
      });
      return;
    }

    if (androidChannel === 'signed_apk') {
      if (!androidApkUrl.trim().startsWith('https://')) {
        setPublishFeedback({
          type: 'error',
          text: 'Untuk saluran Signed APK resmi, URL APK wajib diisi dengan protokol HTTPS.',
        });
        return;
      }
      if (androidSha256.trim() && !isValidSha256(androidSha256.trim())) {
        setPublishFeedback({
          type: 'error',
          text: 'Checksum SHA-256 APK harus berupa 64 karakter heksadesimal yang valid.',
        });
        return;
      }
    }

    const parsedCode = Number.parseInt(androidVersionCode, 10);
    const parsedMinCode = Number.parseInt(androidMinVersionCode, 10);
    const parsedFileSize = Number.parseInt(androidFileSizeBytes, 10);
    const nextBuildCode =
      Number.isFinite(parsedCode) && parsedCode > 0 ? parsedCode : versionToBuildNumber(normalizedNew);
    const minSupportedCode =
      Number.isFinite(parsedMinCode) && parsedMinCode > 0
        ? Math.min(parsedMinCode, nextBuildCode)
        : newMandatory
        ? nextBuildCode
        : versionToBuildNumber(currentVersion);

    setIsPublishing(true);
    try {
      const res = await api.publishAppVersion({
        version: normalizedNew,
        releaseDate: newReleaseDate,
        changelog: lines,
        mandatory: newMandatory,
        ...(newMinSupportedVersion.trim()
          ? { minimumSupportedVersion: normalizeSemver(newMinSupportedVersion) }
          : {}),
        androidApk: {
          ...(androidAppId.trim() ? { appId: androidAppId.trim() } : {}),
          latestVersionName: normalizedNew,
          latestVersionCode: nextBuildCode,
          minSupportedVersionCode: minSupportedCode,
          distributionChannel: androidChannel,
          apkUrl: androidApkUrl.trim(),
          sha256: androidSha256.trim() || undefined,
          ...(androidSignerSha256.trim()
            ? { expectedSignerSha256: androidSignerSha256.trim() }
            : {}),
          ...(Number.isFinite(parsedFileSize) && parsedFileSize > 0
            ? { fileSizeBytes: parsedFileSize }
            : {}),
        },
        iosNative: {
          latestVersion: normalizedNew,
          distributionChannel: iosChannel,
          appStoreUrl: iosAppStoreUrl.trim(),
        },
      });

      let firestoreOk = false;
      if (res?.manifest) {
        firestoreOk = await publishAppVersionToFirestore(res.manifest);
        setFirestorePublishStatus(
          firestoreOk,
          firestoreOk
            ? null
            : 'Manifest tersimpan di Server API, namun sinkronisasi ke Firestore gagal/offline.'
        );
        window.dispatchEvent(
          new CustomEvent(APP_VERSION_PUBLISHED_EVENT, { detail: res.manifest })
        );
      }

      const publishedVer = res.manifest?.version || normalizedNew;
      const isBuildAlreadyMatching =
        deployedBuildVersion && compareSemver(deployedBuildVersion, publishedVer) >= 0;

      if (!firestoreOk) {
        const warnText = `Release Manifest v${publishedVer} tersimpan di server API, tetapi sinkronisasi ke Firestore gagal/offline. Catatan: publikasi manifest tidak membangun atau men-deploy kode baru ke hosting.`;
        setPublishFeedback({ type: 'warning', text: warnText });
        onStatusMessage?.(warnText);
      } else if (!isBuildAlreadyMatching) {
        const warnText = `Release Manifest v${publishedVer} diterbitkan ke Server API & Firestore (bukan build & deploy hosting). Build hosting saat ini masih v${deployedBuildVersion || currentVersion}; jalankan build (npm run build) dan deploy aplikasi ke hosting agar pengguna menerima pembaruan kode via Service Worker.`;
        setPublishFeedback({ type: 'warning', text: warnText });
        onStatusMessage?.(warnText);
      } else {
        const successText = `Release Manifest v${publishedVer} tersinkron ke Server API & Firestore dan cocok dengan build hosting v${deployedBuildVersion}. Pengguna yang belum memperbarui akan menerima notifikasi pembaruan PWA otomatis.`;
        setPublishFeedback({ type: 'success', text: successText });
        onStatusMessage?.(successText);
      }
    } catch (err: any) {
      setPublishFeedback({
        type: 'error',
        text: err?.message || 'Gagal menerbitkan release manifest versi terbaru.',
      });
    } finally {
      setIsPublishing(false);
    }
  };

  const runtimeLabel =
    hostRuntime === 'capacitor'
      ? 'Android APK (Capacitor)'
      : hostRuntime === 'android_webview'
      ? 'Android WebView APK'
      : hostRuntime === 'twa'
      ? 'Android TWA (PWA)'
      : 'Web / PWA';

  return (
    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs space-y-4">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
        <div className="flex items-center space-x-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#EEF4FB] border border-[#C7D8EC] flex items-center justify-center shrink-0">
            <RefreshCw className="w-4 h-4 text-[#1D4E89]" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-gray-900">
              Pembaruan Aplikasi Otomatis (PWA) & Manajemen Rilis
            </h3>
            <p className="text-[11px] text-gray-500">
              Pembaruan kode PWA berjalan otomatis di URL yang sama via build hosting + Service Worker
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isChecking}
            onClick={() => checkForUpdates('manual')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold rounded-lg border border-gray-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#1D4E89] ${isChecking ? 'animate-spin' : ''}`} />
            <span>{isChecking ? 'Memeriksa...' : 'Cek Pembaruan'}</span>
          </button>

          {isUpdateAvailable && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={applyUpdateNow}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#1D4E89] hover:bg-[#0F2744] text-white text-xs font-bold rounded-lg shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>{isUpdating ? 'Memperbarui...' : 'Perbarui Sekarang'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Clear 3-State Website Version Status Indicator (Visible to Admin, Coach & Parent) */}
      <div
        role="status"
        aria-live="polite"
        className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
          isUpdating
            ? 'bg-sky-50 border-sky-300 text-sky-950'
            : isUpdateAvailable
            ? 'bg-amber-50 border-amber-300 text-amber-950'
            : 'bg-emerald-50 border-emerald-200 text-emerald-950'
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          {isUpdating ? (
            <RefreshCw className="w-4 h-4 text-sky-700 animate-spin shrink-0 mt-0.5" />
          ) : isUpdateAvailable ? (
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-extrabold leading-tight">
              {isUpdating
                ? 'Sedang memperbarui website...'
                : isUpdateAvailable
                ? 'Pembaruan website tersedia'
                : 'Website sudah menggunakan versi terbaru'}
            </p>
            <p className="text-[11px] opacity-90 leading-snug">
              Versi: <span className="font-mono font-bold">v{currentVersion}</span>
              {' • '}Build ID:{' '}
              <span className="font-mono font-bold">
                {(clientBuildFingerprint || deployedBuild?.buildFingerprint || 'dev').slice(0, 8)}
              </span>
              {' • '}Deploy terakhir: {formatBuildTimeDisplay(deployedBuild?.buildTime || buildTime)}
              {isUpdateAvailable && !isUpdating ? (
                <span className="block sm:inline sm:before:content-['•_'] font-semibold mt-0.5 sm:mt-0">
                  Versi lebih baru tersedia: v{latestVersion}
                </span>
              ) : null}
            </p>
          </div>
        </div>
        {isUpdateAvailable && !isUpdating && (
          <button
            type="button"
            onClick={applyUpdateNow}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4E89] hover:bg-[#0F2744] text-white text-[11px] font-bold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Perbarui Sekarang</span>
          </button>
        )}
      </div>

      {/* Primary Status Cards: Client vs Hosting Build vs Release Manifest */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block">
            1. Versi Berjalan di Klien
          </span>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="font-mono tabular-nums font-black text-base text-gray-900">
              v{installedApkIdentity?.versionName || currentVersion}
            </span>
            <span className="px-2 py-0.5 rounded bg-white border border-gray-200 text-[10px] font-semibold text-gray-600">
              {runtimeLabel}
            </span>
          </div>
          <p className="text-[10px] text-gray-500 mt-1 truncate">
            Build klien: {formatBuildTimeDisplay(clientBuildTime || buildTime)}
            {clientBuildFingerprint ? ` • #${clientBuildFingerprint.slice(0, 8)}` : ''}
          </p>
        </div>

        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block">
            2. Build Hosting (/version.json)
          </span>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="font-mono tabular-nums font-black text-base text-slate-900">
              v{deployedBuildVersion || currentVersion}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                isBuildVerified
                  ? 'bg-[#EEF4FB] border-[#C7D8EC] text-[#0F2744]'
                  : deployedBuild?.hasDistBuild && deployedBuild?.distMatchesSource
                  ? 'bg-sky-50 border-sky-200 text-sky-800'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              {deployedBuild?.deploymentVerified
                ? 'Prod Verified'
                : isStaticProductionBuild
                ? 'Prod (Statis)'
                : deployedBuild?.hasDistBuild && deployedBuild?.distMatchesSource
                ? 'Dev • dist/ Siap'
                : deployedBuild?.hasDistBuild
                ? 'Dev • Rebuild Perlu'
                : 'Belum Prod / Dev'}
            </span>
          </div>
          <p className="text-[10px] text-gray-500 mt-1 truncate">
            {formatBuildTimeDisplay(deployedBuild?.buildTime || buildTime)}
            {deployedBuild?.buildFingerprint ? ` • #${deployedBuild.buildFingerprint.slice(0, 8)}` : ''}
          </p>
        </div>

        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block">
            3. Release Manifest (API & Firestore)
          </span>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="font-mono tabular-nums font-black text-base text-[#0F2744]">
              v{remoteManifest?.version || latestVersion}
            </span>
            <span className="text-[10px] text-gray-500">
              {releaseDate ? formatIndonesianDate(releaseDate, 'short') : '-'}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="text-[10px] text-gray-500 truncate">
              Firestore:{' '}
              {firestoreManifest?.version
                ? `v${firestoreManifest.version}`
                : firestoreSyncState === 'uninitialized'
                ? 'Belum dibuat'
                : 'Belum terbaca'}{' '}
              •{' '}
              {firestoreSyncState === 'synced'
                ? 'Tersinkron'
                : firestoreSyncState === 'uninitialized'
                ? 'Siap disinkronkan'
                : firestoreSyncState === 'failed'
                ? 'Gagal sinkron'
                : firestoreSyncState === 'offline'
                ? 'Offline'
                : 'Menghubungkan...'}
            </p>
            {isAdmin &&
              (firestoreSyncState === 'uninitialized' ||
                firestoreSyncState === 'failed' ||
                isFirestoreVersionMismatch) && (
                <button
                  type="button"
                  disabled={isSyncingFirestore}
                  onClick={handleManualSyncFirestore}
                  className="shrink-0 px-2 py-0.5 rounded bg-[#1D4E89] hover:bg-[#0F2744] text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSyncingFirestore ? 'Menyinkron...' : 'Sinkronkan'}
                </button>
              )}
          </div>
        </div>
      </div>

      {/* Diagnostic Telemetry Row: SW Status, Deployment Honesty, Sync Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
        <div
          className={`p-3 rounded-xl border ${
            hasWaitingWorker
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : swStatus === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-white border-gray-200 text-gray-800'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block">
            Status Service Worker
          </span>
          <p className="font-bold mt-1 flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5 shrink-0 text-[#1D4E89]" />
            <span>{swStatusLabel}</span>
          </p>
          {lastCheckedAt && (
            <p className="text-[10px] text-gray-500 mt-1 tabular-nums">
              Cek terakhir:{' '}
              {lastCheckedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
            </p>
          )}
        </div>

        <div
          className={`p-3 rounded-xl border ${
            isBuildVerified
              ? 'bg-[#EEF4FB]/70 border-[#C7D8EC] text-[#0F2744]'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider opacity-75 block">
            Status Deployment Hosting
          </span>
          <p className="font-bold mt-1 flex items-center gap-1.5">
            {isBuildVerified ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#1D4E89]" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
            )}
            <span>{deploymentLabel}</span>
          </p>
          <p className="text-[10px] opacity-80 mt-1">
            {isStaticProductionBuild
              ? 'Sinkronisasi pembaruan: /version.json + Firestore + SW (Hosting Statis).'
              : 'Push notifikasi konsumen: Aktif (Real-time SSE + Firestore + SW) • Auto-deploy browser: via CLI/CI.'}
          </p>
        </div>

        <div
          className={`p-3 rounded-xl border ${
            syncStatus === 'aligned' || syncStatus === 'update_ready'
              ? 'bg-[#EEF4FB]/70 border-[#C7D8EC] text-[#0F2744]'
              : syncStatus === 'unknown'
              ? 'bg-white border-gray-200 text-gray-800'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider opacity-75 block">
            Status Sinkronisasi Manifest
          </span>
          <p className="font-bold mt-1 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 shrink-0 text-[#1D4E89]" />
            <span>{syncBadgeLabel}</span>
          </p>
          <p className="text-[10px] opacity-80 mt-1">
            {isUpdateAvailable
              ? hasWaitingWorker
                ? isMandatory
                  ? 'Pembaruan wajib & SW siap diterapkan'
                  : 'Paket SW baru siap diterapkan'
                : hasBuildRevisionUpdate
                ? 'Perbaikan build terbaru terdeteksi di server'
                : 'Versi baru tersedia di server'
              : 'Klien sesuai dengan build ter-deploy'}
          </p>
        </div>
      </div>

      {/* Explicit Warnings Section */}
      {(syncWarningMessage ||
        (deployedBuild && !isBuildVerified) ||
        isFirestoreVersionMismatch ||
        firestoreSyncState === 'uninitialized' ||
        firestoreSyncState === 'failed' ||
        firestoreSyncState === 'offline') && (
        <div className="space-y-2">
          {syncStatus === 'manifest_ahead_of_build' && syncWarningMessage && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-950 text-[11px] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold">
                  Peringatan: Release Manifest Lebih Tinggi dari Build Ter-deploy
                </p>
                <p className="leading-relaxed">{syncWarningMessage}</p>
              </div>
            </div>
          )}

          {syncStatus === 'build_ahead_of_manifest' && syncWarningMessage && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold">
                  Sinkronisasi Diperlukan: Build Hosting Lebih Baru dari Release Manifest
                </p>
                <p className="leading-relaxed">{syncWarningMessage}</p>
              </div>
            </div>
          )}

          {deployedBuild && !isBuildVerified && (
            <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-300 text-amber-950 text-[11px] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold">
                  Status Build / Deployment ({deploymentLabel})
                </p>
                <p className="leading-relaxed">
                  {deployedBuild.deploymentStatusReason === 'mode_development'
                    ? deployedBuild.hasDistBuild && deployedBuild.distMatchesSource
                      ? 'Server berjalan pada mode development dengan notifikasi live SSE & Firestore aktif. Bundel produksi dist/ dan dist/sw.js sudah siap dan sinkron dengan kode terbaru.'
                      : 'Server berjalan pada mode development. Konsumen yang membuka link atau aplikasi tetap otomatis menerima notifikasi pembaruan via SSE & Firestore; jalankan npm run build untuk memperbarui bundel statis dist/ dan dist/sw.js.'
                    : deployedBuild.deploymentStatusReason === 'dist_stale_vs_package'
                    ? `Versi di package.json (v${deployedBuild.packageVersion}) berbeda dengan dist/version.json (v${deployedBuild.version}). Jalankan npm run build ulang dan deploy hasil dist/.`
                    : 'Artefak produksi (dist/ dan dist/sw.js) belum lengkap atau belum ter-deploy. Pastikan npm run build selesai tanpa galat sebelum publikasi.'}
                </p>
              </div>
            </div>
          )}

          {(isFirestoreVersionMismatch ||
            firestoreSyncState === 'uninitialized' ||
            firestoreSyncState === 'failed' ||
            firestoreSyncState === 'offline') && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-bold">
                    {firestoreSyncState === 'uninitialized'
                      ? 'Dokumen Release Manifest Firestore Belum Diinisialisasi'
                      : 'Peringatan Sinkronisasi Manifest API & Firestore'}
                  </p>
                  <p className="leading-relaxed">
                    {firestoreSyncError ||
                      (firestoreSyncState === 'uninitialized'
                        ? `Dokumen appConfig/version di Firestore belum dibuat. Klik "Sinkronkan ke Firestore" agar konsumen yang membuka aplikasi maupun link publik selalu menerima push pembaruan real-time.`
                        : `Versi manifest API Server (v${remoteManifest?.version || '-'}) berbeda dengan dokumen Firestore appConfig/version (v${firestoreManifest?.version || '-'}). Terbitkan ulang atau sinkronkan saat online untuk menyamakan keduanya.`)}
                  </p>
                </div>
              </div>
              {isAdmin && firestoreSyncState !== 'offline' && (
                <button
                  type="button"
                  disabled={isSyncingFirestore}
                  onClick={handleManualSyncFirestore}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSyncingFirestore ? 'Menyinkron...' : 'Sinkronkan ke Firestore'}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {updateFeedback && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{updateFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={clearUpdateFeedback}
            className="text-[11px] font-bold text-amber-900 underline cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {checkError && (
        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium">
          {checkError}
        </div>
      )}

      {/* Changelog List */}
      {changelog.length > 0 && (
        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-gray-800 text-xs">
              Catatan Rilis Versi v{remoteManifest?.version || latestVersion}
            </span>
            {remoteManifest?.updatedBy && (
              <span className="text-[10px] text-gray-500">
                Diterbitkan oleh: {remoteManifest.updatedBy}
                {lastFirestoreSyncAt
                  ? ` • Sync ${lastFirestoreSyncAt.toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })} WIB`
                  : ''}
              </span>
            )}
          </div>
          <ul className="list-disc pl-4 space-y-1 text-[11px] text-gray-700 leading-relaxed">
            {changelog.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Cross-Platform Compatibility Matrix */}
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div className="flex items-center gap-1.5 font-bold text-slate-800 text-xs">
          <ShieldCheck className="w-4 h-4 text-[#1D4E89]" />
          <span>Kompatibilitas Pembaruan Lintas Perangkat & Perlindungan Data</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
          <div className="p-2.5 rounded-lg bg-white border border-gray-200 space-y-1">
            <p className="font-bold text-gray-900 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#1D4E89]" />
              <span>Android (PWA / APK)</span>
            </p>
            <p className="text-gray-600 leading-relaxed">
              PWA/TWA memperbarui otomatis via Service Worker. Wrapper Capacitor/WebView memverifikasi package, signing key & SHA-256 sebelum installer OS.
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-white border border-gray-200 space-y-1">
            <p className="font-bold text-gray-900 flex items-center gap-1.5">
              <Tablet className="w-3.5 h-3.5 text-blue-700" />
              <span>iOS & iPadOS (Safari)</span>
            </p>
            <p className="text-gray-600 leading-relaxed">
              Pemeriksaan otomatis dipicu ulang setiap aplikasi kembali ke layar utama. Aplikasi iOS Native mengikuti distribusi resmi Apple App Store.
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-white border border-gray-200 space-y-1">
            <p className="font-bold text-gray-900 flex items-center gap-1.5">
              <Laptop className="w-3.5 h-3.5 text-slate-700" />
              <span>Windows & Browser PC</span>
            </p>
            <p className="text-gray-600 leading-relaxed">
              Chrome, Edge, maupun aplikasi desktop PWA memuat ulang berkas HTML/JS bebas cache lama tanpa mengubah URL atau bookmark.
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-white border border-gray-200 space-y-1">
            <p className="font-bold text-gray-900 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#1D4E89]" />
              <span>Keamanan Sesi & Data</span>
            </p>
            <p className="text-gray-600 leading-relaxed">
              Pembaruan menunggu transaksi Firestore selesai. Sesi login Google/Firebase Auth & seluruh data Firestore tetap utuh tersimpan.
            </p>
          </div>
        </div>
      </div>

      {/* Admin Process A Guide + Process B Release Manifest Form */}
      {isAdmin && (
        <div className="space-y-3">
          {/* Honest Process A vs Process B Operational Panel */}
          <div className="p-3.5 rounded-xl bg-slate-900 text-slate-100 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#93C5FD] shrink-0" />
                <span className="font-bold text-xs">
                  Alur Rilis Resmi: Proses A (Build & Deploy Kode) vs Proses B (Release Manifest)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowBuildDeployGuide((prev) => !prev)}
                className="text-[11px] font-semibold text-[#BFDBFE] hover:text-[#DCE8F8] cursor-pointer shrink-0"
              >
                {showBuildDeployGuide ? 'Sembunyikan Panduan' : 'Lihat Langkah Deploy'}
              </button>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Formulir di bawah ini <strong>hanya menjalankan Proses B</strong> (menerbitkan metadata Release Manifest ke Server API & Firestore). Panel Admin browser <strong>tidak membangun atau men-deploy file aplikasi</strong>; Service Worker baru hanya muncul setelah Proses A selesai di server/hosting yang sama.
            </p>
            {showBuildDeployGuide && (
              <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-300 space-y-1.5">
                <p className="font-bold text-[#93C5FD]">
                  Urutan Langkah Resmi agar Pengguna Menerima Update Otomatis:
                </p>
                <ol className="list-decimal pl-4 space-y-1 leading-relaxed">
                  <li>
                    Naikkan field <code className="text-[#BFDBFE]">version</code> pada{' '}
                    <code className="text-[#BFDBFE]">package.json</code> (misalnya{' '}
                    <code className="text-[#BFDBFE]">2.1.0</code> ke{' '}
                    <code className="text-[#BFDBFE]">2.1.1</code>).
                  </li>
                  <li>
                    Jalankan verifikasi & build produksi:{' '}
                    <code className="text-[#BFDBFE]">npm run lint && npm run build</code> hingga
                    menghasilkan <code className="text-[#BFDBFE]">dist/sw.js</code> dan{' '}
                    <code className="text-[#BFDBFE]">dist/version.json</code>.
                  </li>
                  <li>
                    Deploy hasil build (<code className="text-[#BFDBFE]">dist/</code> +{' '}
                    <code className="text-[#BFDBFE]">server.ts</code>) ke hosting/Cloud Run pada URL
                    aplikasi yang sama (tanpa mengganti domain).
                  </li>
                  <li>
                    Setelah build ter-deploy terverifikasi pada kartu #2 di atas, terbitkan Release
                    Manifest versi yang sama melalui formulir Proses B di bawah agar changelog & status
                    wajib sinkron ke API + Firestore.
                  </li>
                </ol>
              </div>
            )}
          </div>

          <form
            onSubmit={handlePublishNewVersion}
            className="p-4 rounded-xl bg-[#EEF4FB]/50 border border-[#C7D8EC] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-xs sm:text-sm text-[#0F2744]">
                  Proses B — Terbitkan Release Manifest Versi (Admin)
                </h4>
                <p className="text-[11px] text-[#0F2744]">
                  Menyimpan nomor versi, catatan perubahan, dan status wajib ke Server API (AppVersionStore) dan Firestore (<code className="font-mono">appConfig/version</code>).
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleVersionPreset(suggestNextPatchVersion(previousManifestVersion))}
                  className="px-2 py-1 rounded-md bg-white hover:bg-[#EEF4FB] text-[#0F2744] border border-[#C7D8EC] font-mono text-[10px] font-bold cursor-pointer"
                >
                  +Patch ({suggestNextPatchVersion(previousManifestVersion)})
                </button>
                <button
                  type="button"
                  onClick={() => handleVersionPreset(suggestNextMinorVersion(previousManifestVersion))}
                  className="px-2 py-1 rounded-md bg-white hover:bg-[#EEF4FB] text-[#0F2744] border border-[#C7D8EC] font-mono text-[10px] font-bold cursor-pointer"
                >
                  +Minor ({suggestNextMinorVersion(previousManifestVersion)})
                </button>
              </div>
            </div>

            {isDraftNotNewerThanPrevious && (
              <div
                className={`p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
                  isDraftLowerThanPrevious
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {isDraftLowerThanPrevious
                    ? `Nomor versi baru (${newVersion}) lebih rendah daripada manifest sebelumnya (v${previousManifestVersion}). Gunakan nomor versi lebih tinggi.`
                    : `Nomor versi (${newVersion}) sama dengan manifest aktif saat ini (v${previousManifestVersion}). Naikkan ke versi lebih tinggi (mis. v${suggestNextPatchVersion(previousManifestVersion)}) agar rilis terdeteksi sebagai versi baru.`}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                  Nomor Versi Baru (SemVer)
                </label>
                <input
                  type="text"
                  value={newVersion}
                  onChange={(e) => setNewVersion(e.target.value)}
                  placeholder="Contoh: 2.1.1"
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white font-mono text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#1D4E89]"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                  Tanggal Pembaruan
                </label>
                <input
                  type="date"
                  value={newReleaseDate}
                  onChange={(e) => setNewReleaseDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#1D4E89]"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                  Min. Supported Version
                </label>
                <input
                  type="text"
                  value={newMinSupportedVersion}
                  onChange={(e) => setNewMinSupportedVersion(e.target.value)}
                  placeholder="Opsional, mis. 2.0.0"
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white font-mono text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#1D4E89]"
                />
              </div>

              <div className="flex items-end pb-1.5">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none text-xs font-semibold text-gray-800">
                  <input
                    type="checkbox"
                    checked={newMandatory}
                    onChange={(e) => setNewMandatory(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-300 text-[#1D4E89] focus:ring-[#1D4E89]"
                  />
                  <span>Pembaruan Wajib</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Deskripsi Perubahan / Changelog (satu poin per baris)
              </label>
              <textarea
                rows={3}
                value={newChangelogText}
                onChange={(e) => setNewChangelogText(e.target.value)}
                placeholder="Contoh:&#10;Perbaikan form presensi pemain&#10;Peningkatan kecepatan sinkronisasi rapor orang tua"
                className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#1D4E89]"
                required
              />
            </div>

            {/* Collapsible Native Android APK & iOS App Store Config */}
            <div className="border-t border-[#C7D8EC]/80 pt-2">
              <button
                type="button"
                onClick={() => setShowMobileNativeConfig((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0F2744] hover:text-[#1D4E89] cursor-pointer"
              >
                {showMobileNativeConfig ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span>Konfigurasi Rilis Android APK & iOS App Store (Opsional)</span>
              </button>

              {showMobileNativeConfig && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-lg bg-white border border-[#C7D8EC]">
                  <div className="space-y-2">
                    <p className="font-bold text-[11px] text-gray-900">
                      Distribusi Android (PWA / Play Store / Signed APK)
                    </p>
                    <select
                      value={androidChannel}
                      onChange={(e) =>
                        setAndroidChannel(e.target.value as AndroidDistributionChannel)
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white text-xs"
                    >
                      <option value="pwa_twa">PWA / Chrome / TWA (Otomatis Web)</option>
                      <option value="google_play">Google Play Store (In-App Updates)</option>
                      <option value="signed_apk">Signed APK Resmi HTTPS (Verifikasi SHA-256)</option>
                    </select>
                    <input
                      type="text"
                      value={androidAppId}
                      onChange={(e) => setAndroidAppId(e.target.value)}
                      placeholder="Application ID asli APK (mis. id.castindofa.academy)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 font-mono text-[11px]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min={1}
                        value={androidVersionCode}
                        onChange={(e) => setAndroidVersionCode(e.target.value)}
                        placeholder="versionCode Baru"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 font-mono text-[11px]"
                      />
                      <input
                        type="number"
                        min={1}
                        value={androidMinVersionCode}
                        onChange={(e) => setAndroidMinVersionCode(e.target.value)}
                        placeholder="minSupportedCode"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 font-mono text-[11px]"
                      />
                    </div>
                    <input
                      type="url"
                      value={androidApkUrl}
                      onChange={(e) => setAndroidApkUrl(e.target.value)}
                      placeholder="https://... (Tautan stabil APK resmi atau Play Store)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs"
                    />
                    <input
                      type="text"
                      value={androidSha256}
                      onChange={(e) => setAndroidSha256(e.target.value)}
                      placeholder="Checksum SHA-256 File APK (64 hex)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 font-mono text-[11px]"
                    />
                    <input
                      type="text"
                      value={androidSignerSha256}
                      onChange={(e) => setAndroidSignerSha256(e.target.value)}
                      placeholder="Fingerprint SHA-256 Keystore Signing (opsional)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 font-mono text-[11px]"
                    />
                    <input
                      type="number"
                      min={1}
                      value={androidFileSizeBytes}
                      onChange={(e) => setAndroidFileSizeBytes(e.target.value)}
                      placeholder="Ukuran file APK dalam Bytes (opsional untuk progress)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 font-mono text-[11px]"
                    />
                  </div>

                  <div className="space-y-2">
                    <p className="font-bold text-[11px] text-gray-900">
                      Distribusi iOS (Safari PWA / Apple App Store)
                    </p>
                    <select
                      value={iosChannel}
                      onChange={(e) => setIosChannel(e.target.value as IosDistributionChannel)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white text-xs"
                    >
                      <option value="pwa_safari">Safari PWA (Add to Home Screen)</option>
                      <option value="app_store">Apple App Store (iOS Native)</option>
                    </select>
                    <input
                      type="url"
                      value={iosAppStoreUrl}
                      onChange={(e) => setIosAppStoreUrl(e.target.value)}
                      placeholder="https://apps.apple.com/... (Tautan resmi App Store jika memakai iOS Native)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs"
                    />
                    <p className="text-[10px] text-gray-500 leading-relaxed">
                      Pembaruan iOS Native selalu diarahkan ke Apple App Store resmi sesuai kebijakan iOS; mode PWA memperbarui berkas melalui Service Worker saat aplikasi dibuka kembali. Untuk TWA Android, pembaruan tetap otomatis lewat PWA tanpa installer APK.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {publishFeedback && (
              <div
                className={`p-2.5 rounded-lg text-[11px] font-semibold border ${
                  publishFeedback.type === 'success'
                    ? 'bg-[#EEF4FB] border-[#C7D8EC] text-[#0F2744]'
                    : publishFeedback.type === 'warning'
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {publishFeedback.text}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isPublishing || isDraftLowerThanPrevious}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4E89] hover:bg-[#0F2744] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <Rocket className="w-3.5 h-3.5" />
                <span>{isPublishing ? 'Menerbitkan...' : 'Terbitkan Release Manifest'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
