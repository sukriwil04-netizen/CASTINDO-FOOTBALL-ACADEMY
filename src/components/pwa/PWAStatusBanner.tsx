import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Info,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { useAppUpdate } from '../../hooks/useAppUpdate.ts';
import { formatIndonesianDate } from '../../utils/formatters.ts';

function formatBytesMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface PWAStatusBannerProps {
  allowUpdatePrompt?: boolean;
}

export const PWAStatusBanner: React.FC<PWAStatusBannerProps> = ({
  allowUpdatePrompt = true,
}) => {
  const {
    currentVersion,
    latestVersion,
    hasBuildRevisionUpdate,
    deployedBuild,
    isMandatory,
    shouldShowNotification,
    changelog,
    releaseDate,
    isUpdating,
    isWaitingForSave,
    isOnline,
    hostRuntime,
    androidEvaluation,
    apkProgress,
    apkUpdateError,
    apkNeedsPermission,
    apkInfoMessage,
    updateFeedback,
    applyUpdateNow,
    cancelApkUpdate,
    openApkInstallSettings,
    dismissForLater,
    clearUpdateFeedback,
  } = useAppUpdate();

  const [isDialogExpanded, setIsDialogExpanded] = React.useState(false);

  const visibleChanges = changelog.slice(0, 4);
  const canDisplayPrompt = Boolean(allowUpdatePrompt && shouldShowNotification);
  const showFullUpdateDialog = Boolean(canDisplayPrompt && (isMandatory || isDialogExpanded));
  const showCompactTrigger = Boolean(canDisplayPrompt && !isMandatory && !isDialogExpanded);
  const isSameVersionBuildPatch =
    hasBuildRevisionUpdate && latestVersion === currentVersion;
  const isApkDownloadFlow =
    (hostRuntime === 'capacitor' || hostRuntime === 'android_webview') &&
    androidEvaluation.actionStrategy === 'prompt_user_installer';

  const isDownloadingOrVerifying =
    apkProgress?.phase === 'downloading' || apkProgress?.phase === 'verifying';

  React.useEffect(() => {
    if (!canDisplayPrompt) {
      setIsDialogExpanded(false);
    }
  }, [canDisplayPrompt]);

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-4 left-4 right-4 sm:right-auto z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-xl border border-amber-400 print:hidden"
        >
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>Mode Offline — Data Firestore terakhir tetap tampil. Sinkronisasi berjalan saat online.</span>
        </div>
      )}

      {allowUpdatePrompt && updateFeedback && !canDisplayPrompt && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 left-4 sm:left-auto z-50 sm:max-w-md w-auto rounded-xl px-4 py-3 shadow-2xl border flex items-start gap-2.5 text-xs print:hidden ${
            updateFeedback.type === 'success'
              ? 'bg-[#0F2744] text-emerald-50 border-emerald-400/70'
              : 'bg-[#0F2744] text-slate-100 border-amber-400/70'
          }`}
        >
          {updateFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 leading-relaxed">{updateFeedback.text}</div>
          <button
            type="button"
            onClick={clearUpdateFeedback}
            aria-label="Tutup pesan pembaruan"
            className="text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {showCompactTrigger && (
        <div
          role="dialog"
          aria-live="polite"
          aria-label="Pembaruan website tersedia"
          className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 sm:max-w-sm rounded-2xl bg-[#0F2744]/95 text-slate-50 px-3.5 py-3 shadow-2xl border border-[#F47721]/55 backdrop-blur-md print:hidden space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setIsDialogExpanded(true)}
              className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer group"
            >
              <div className="w-7 h-7 rounded-lg bg-[#F47721]/20 border border-[#F47721]/50 flex items-center justify-center shrink-0 mt-0.5">
                {isUpdating ? (
                  <RefreshCw className="w-3.5 h-3.5 text-[#FDBA74] animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-[#FDBA74]" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white leading-tight">
                  {isUpdating ? 'Sedang memperbarui website...' : 'Pembaruan website tersedia'}
                </p>
                <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                  {isUpdating
                    ? 'Mohon tunggu, versi terbaru sedang diaktifkan.'
                    : `Tersedia versi website lebih baru (v${latestVersion}${
                        isSameVersionBuildPatch && deployedBuild?.buildFingerprint
                          ? ` • #${deployedBuild.buildFingerprint.slice(0, 6)}`
                          : ''
                      }).`}
                </p>
              </div>
            </button>
            {!isUpdating && (
              <button
                type="button"
                onClick={() => {
                  setIsDialogExpanded(false);
                  dismissForLater();
                }}
                aria-label="Tutup sementara notifikasi pembaruan"
                className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => {
                setIsDialogExpanded(false);
                dismissForLater();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              Nanti
            </button>
            <button
              type="button"
              disabled={isUpdating}
              onClick={applyUpdateNow}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4E89] hover:bg-[#163C6B] text-white text-[11px] font-extrabold transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3 h-3 ${isUpdating ? 'animate-spin' : ''}`} />
              <span>{isUpdating ? 'Sedang memperbarui...' : 'Perbarui Sekarang'}</span>
            </button>
          </div>
        </div>
      )}

      {showFullUpdateDialog && (
        <div
          role="dialog"
          aria-live="polite"
          aria-label="Notifikasi Pembaruan Website"
          className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 sm:max-w-md w-auto rounded-2xl bg-[#0F2744] text-slate-50 p-4 shadow-2xl border border-[#1D4E89]/80 space-y-3 print:hidden"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#F47721]/20 border border-[#F47721]/50 flex items-center justify-center shrink-0 mt-0.5">
                {isUpdating ? (
                  <RefreshCw className="w-4 h-4 text-[#FDBA74] animate-spin" />
                ) : isApkDownloadFlow ? (
                  <Download className="w-4 h-4 text-[#FDBA74]" />
                ) : (
                  <Sparkles className="w-4 h-4 text-[#FDBA74]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs sm:text-sm font-extrabold text-white">
                    {isUpdating
                      ? 'Sedang memperbarui website...'
                      : isMandatory
                      ? 'Pembaruan website penting tersedia'
                      : 'Pembaruan website tersedia'}
                  </p>
                  <span className="px-2 py-0.5 rounded-md bg-[#1D4E89]/30 border border-[#3B74B5]/50 text-[#BFDBFE] font-mono tabular-nums text-[11px] font-bold">
                    v{latestVersion}
                    {isSameVersionBuildPatch && deployedBuild?.buildFingerprint
                      ? ` (#${deployedBuild.buildFingerprint.slice(0, 6)})`
                      : ''}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Terdapat versi website yang lebih baru. Versi Anda saat ini:{' '}
                  <span className="font-mono tabular-nums text-slate-200">v{currentVersion}</span>
                  {releaseDate ? (
                    <span> • Rilis {formatIndonesianDate(releaseDate, 'short')}</span>
                  ) : null}
                  {isApkDownloadFlow && androidEvaluation.fileSizeBytes ? (
                    <span> • {formatBytesMb(androidEvaluation.fileSizeBytes)}</span>
                  ) : null}
                </p>
              </div>
            </div>
          </div>

          {visibleChanges.length > 0 && (
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 px-3 py-2.5 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#93C5FD]">
                Daftar Perubahan
              </p>
              <ul className="space-y-1 text-[11px] text-slate-200 list-disc pl-4 leading-relaxed">
                {visibleChanges.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {androidEvaluation.securityBlockedReason &&
            androidEvaluation.securityBlockedReason !== 'NONE' &&
            androidEvaluation.securityBlockedReason !== 'TWA_USE_PWA_ONLY' && (
              <div className="rounded-xl bg-rose-950/70 border border-rose-700/70 px-3 py-2 text-[11px] text-rose-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{androidEvaluation.guidanceMessage}</span>
              </div>
            )}

          {apkProgress &&
            (apkProgress.phase === 'downloading' ||
              apkProgress.phase === 'verifying' ||
              apkProgress.phase === 'installing') && (
              <div className="rounded-xl bg-slate-950 border border-[#1C3D63]/60 px-3 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#BFDBFE]">
                  <span>{apkProgress.message}</span>
                  <span className="font-mono tabular-nums">{apkProgress.percent}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#1D4E89] transition-all duration-200"
                    style={{ width: `${apkProgress.percent}%` }}
                  />
                </div>
                {apkProgress.totalBytes > 0 && (
                  <p className="text-[10px] text-slate-400 font-mono tabular-nums">
                    {formatBytesMb(apkProgress.loadedBytes)} / {formatBytesMb(apkProgress.totalBytes)} •
                    Verifikasi SHA-256 otomatis
                  </p>
                )}
              </div>
            )}

          {isWaitingForSave && (
            <div className="rounded-xl bg-amber-950/60 border border-amber-700/60 px-3 py-2 text-[11px] text-amber-200 flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0 text-amber-400" />
              <span>Menunggu penyimpanan data Firestore selesai agar tidak ada data hilang...</span>
            </div>
          )}

          {updateFeedback && (
            <div className="rounded-xl bg-amber-950/70 border border-amber-600/70 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span className="flex-1">{updateFeedback.text}</span>
              <button
                type="button"
                onClick={clearUpdateFeedback}
                aria-label="Tutup informasi"
                className="text-amber-300 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {apkUpdateError && (
            <div className="rounded-xl bg-rose-950/70 border border-rose-700/70 px-3 py-2 text-[11px] text-rose-200 space-y-1.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{apkUpdateError}</span>
              </div>
              {apkNeedsPermission && (
                <button
                  type="button"
                  onClick={openApkInstallSettings}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] transition-colors cursor-pointer"
                >
                  Buka Pengaturan Izin Pemasangan
                </button>
              )}
            </div>
          )}

          {apkInfoMessage && !apkUpdateError && (
            <div className="rounded-xl bg-[#0F2744]/60 border border-[#1D4E89]/70 px-3 py-2 text-[11px] text-[#DCE8F8] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#93C5FD] shrink-0 mt-0.5" />
              <span>{apkInfoMessage}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <p className="text-[10px] text-slate-400 leading-snug">
              Akun & data Firebase Anda tetap aman tersimpan.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              {isDownloadingOrVerifying ? (
                <button
                  type="button"
                  onClick={cancelApkUpdate}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-900/70 hover:bg-rose-800 text-rose-100 border border-rose-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Batalkan</span>
                </button>
              ) : (
                <>
                  {!isMandatory && (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => {
                        setIsDialogExpanded(false);
                        dismissForLater();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Nanti
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={applyUpdateNow}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
                    <span>{isUpdating ? 'Sedang memperbarui website...' : 'Perbarui Sekarang'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
