import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Activity,
  Clock,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Save,
  UserCheck,
  Smile,
  Lock,
  ArrowLeft,
  Send,
  History,
  MessageCircle,
  User,
} from 'lucide-react';
import {
  AttendanceRecord,
  Player,
  TrainingLoadRecord,
  TrainingSession,
} from '../../types/database.ts';
import {
  clampSessionMinutes,
  formatIndonesianDate,
  formatIndonesianDateTime,
  RPE_DESCRIPTIONS,
} from '../../utils/formatters.ts';
import { isSessionEligibleForParentRpe } from '../../utils/academyAnalytics.ts';
import { formatUserErrorMessage } from '../../utils/errorFormatter.ts';
import { useData } from '../../context/DataContext.tsx';

const RPE_SCALE_0_TO_10 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

const QUICK_RESPONSE_CHIPS = [
  'Segar & semangat',
  'Sedikit lelah',
  'Kaki pegal setelah latihan',
  'Nafas cukup berat',
  'Minum & istirahat cukup',
];

interface ParentRpeModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: TrainingSession | null;
  player: Player | null;
  existingLoad?: TrainingLoadRecord | null;
  attendance?: AttendanceRecord | null;
  isToday?: boolean;
  onSaved?: (record: TrainingLoadRecord) => void;
}

export const ParentRpeModal: React.FC<ParentRpeModalProps> = ({
  isOpen,
  onClose,
  session,
  player,
  existingLoad,
  attendance,
  isToday = false,
  onSaved,
}) => {
  const { saveParentTrainingRpe } = useData();

  const resolveLockedDuration = () => {
    if (existingLoad && typeof existingLoad.actualDurationMinutes === 'number' && existingLoad.actualDurationMinutes > 0) {
      return clampSessionMinutes(existingLoad.actualDurationMinutes, 75);
    }
    if (attendance && (attendance.status === 'present' || attendance.status === 'late') && attendance.actualMinutes > 0) {
      return clampSessionMinutes(attendance.actualMinutes, 75);
    }
    if (session?.actualDurationMinutes && session.actualDurationMinutes > 0) {
      return clampSessionMinutes(session.actualDurationMinutes, 75);
    }
    if (session?.plannedDurationMinutes && session.plannedDurationMinutes > 0) {
      return clampSessionMinutes(session.plannedDurationMinutes, 75);
    }
    return 75;
  };

  const resolveDurationSource = () => {
    if (existingLoad && typeof existingLoad.actualDurationMinutes === 'number' && existingLoad.actualDurationMinutes > 0) {
      return 'Data durasi sesi tercatat';
    }
    if (attendance && (attendance.status === 'present' || attendance.status === 'late') && attendance.actualMinutes > 0) {
      return 'Otomatis dari presensi aktual';
    }
    if (session?.actualDurationMinutes && session.actualDurationMinutes > 0) {
      return 'Otomatis dari durasi aktual sesi';
    }
    if (session?.plannedDurationMinutes && session.plannedDurationMinutes > 0) {
      return 'Otomatis dari jadwal sesi';
    }
    return 'Standar sesi latihan';
  };

  const [step, setStep] = useState<'input' | 'confirm'>('input');
  const [selectedRpe, setSelectedRpe] = useState<number | null>(null);
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const submittingLockRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isOpen || !session || !player) return;
    setStep('input');
    setSelectedRpe(
      existingLoad && typeof existingLoad.rpe === 'number' && existingLoad.rpe >= 0 && existingLoad.rpe <= 10
        ? existingLoad.rpe
        : null
    );
    setNotes(existingLoad?.playerResponseNotes || '');
    setErrorMsg(null);
    setIsSuccess(false);
    submittingLockRef.current = false;
  }, [isOpen, session?.id, player?.id, existingLoad?.id, existingLoad?.rpe]);

  if (!isOpen || !session || !player) return null;

  const isAlreadySubmitted =
    existingLoad !== null &&
    existingLoad !== undefined &&
    typeof existingLoad.rpe === 'number' &&
    existingLoad.rpe >= 0 &&
    existingLoad.rpe <= 10;

  const eligibility = isSessionEligibleForParentRpe(session);
  const lockedDuration = resolveLockedDuration();
  const durationSource = resolveDurationSource();
  const selectedDesc = selectedRpe !== null ? RPE_DESCRIPTIONS[selectedRpe] : null;
  const estimatedAu = selectedRpe !== null ? lockedDuration * selectedRpe : null;

  const existingDesc = isAlreadySubmitted ? RPE_DESCRIPTIONS[existingLoad!.rpe!] : null;
  const existingAu = isAlreadySubmitted
    ? existingLoad!.trainingLoad ?? existingLoad!.actualDurationMinutes * existingLoad!.rpe!
    : null;
  const wasRevisedByCoach = Boolean(
    isAlreadySubmitted &&
      (existingLoad!.revisedAt ||
        (Array.isArray(existingLoad!.revisionHistory) && existingLoad!.revisionHistory.length > 0))
  );

  const handleAppendChip = (chip: string) => {
    setNotes((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chip;
      if (trimmed.toLowerCase().includes(chip.toLowerCase())) return trimmed;
      const combined = `${trimmed}, ${chip}`;
      return combined.length <= 400 ? combined : combined.slice(0, 400);
    });
  };

  const handleProceedToConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (isAlreadySubmitted) {
      setErrorMsg('RPE untuk sesi ini sudah dikirim sebelumnya.');
      return;
    }
    if (!eligibility.eligible) {
      setErrorMsg(eligibility.reason || 'RPE hanya dapat diisi setelah sesi latihan selesai.');
      return;
    }
    if (selectedRpe === null) {
      setErrorMsg('Silakan pilih skala RPE (0–10) berdasarkan jawaban anak.');
      return;
    }
    if (lockedDuration < 1) {
      setErrorMsg('Durasi latihan belum tersedia untuk sesi ini.');
      return;
    }
    setErrorMsg(null);
    setStep('confirm');
  };

  const handleConfirmSubmit = async () => {
    if (submittingLockRef.current || isSubmitting || isSuccess || isAlreadySubmitted) return;
    if (selectedRpe === null) {
      setErrorMsg('Silakan pilih skala RPE (0–10) terlebih dahulu.');
      setStep('input');
      return;
    }
    if (!eligibility.eligible) {
      setErrorMsg(eligibility.reason || 'Sesi latihan belum selesai.');
      setStep('input');
      return;
    }

    submittingLockRef.current = true;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const saved = await saveParentTrainingRpe({
        sessionId: session.id,
        playerId: player.id,
        actualDurationMinutes: lockedDuration,
        rpe: selectedRpe,
        playerResponseNotes: notes.trim(),
      });
      setIsSuccess(true);
      onSaved?.(saved);
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (err) {
      setErrorMsg(formatUserErrorMessage(err, 'Gagal mengirim nilai RPE latihan. Silakan coba lagi.'));
      submittingLockRef.current = false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#0F2744]/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="parent-rpe-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white border border-[#DCE4EE] shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-[#0F2744] text-white px-5 sm:px-6 py-4 flex items-start justify-between gap-3 border-b border-[#1C3D63]">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.14em]">
              <span className="text-[#F47721] inline-flex items-center gap-1">
                <Activity className="w-3.5 h-3.5" />
                <span>
                  {isAlreadySubmitted
                    ? 'Detail RPE Terkirim'
                    : step === 'confirm'
                    ? 'Konfirmasi Pengiriman RPE'
                    : isToday
                    ? 'RPE Sesi Hari Ini'
                    : 'Formulir RPE Orang Tua'}
                </span>
              </span>
              <span className="text-white/30">·</span>
              <span className="text-[#C7DCF2]">{formatIndonesianDate(session.date, 'full')}</span>
            </div>
            <h2
              id="parent-rpe-modal-title"
              className="font-display text-lg sm:text-xl font-extrabold text-white leading-tight truncate"
            >
              {player.fullName}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#DCE4EE]">
              <span className="font-semibold text-white/90">{session.focus}</span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Clock className="w-3 h-3 text-[#F47721]" />
                {session.time || '-'}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#93C5FD]" />
                {session.location || 'Lapangan Utama'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Tutup jendela RPE"
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Read-only Auto-filled Athlete & Session Information */}
          <div className="p-4 rounded-2xl bg-[#F5F7FA] border border-[#DCE4EE] flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {player.photoUrl ? (
                <img
                  src={player.photoUrl}
                  alt={player.fullName}
                  className="w-12 h-12 rounded-2xl object-cover border border-[#C7D8EC] shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-[#0F2744] text-white flex items-center justify-center shrink-0">
                  <User className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0 space-y-0.5 text-xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98]">
                  Informasi Latihan (Otomatis)
                </div>
                <div className="font-display font-extrabold text-[#0F2744] truncate">
                  {player.fullName}
                </div>
                <div className="text-[11px] text-[#475D78] truncate">
                  {formatIndonesianDate(session.date, 'full')} · {session.focus}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 px-3.5 py-2.5 rounded-xl bg-white border border-[#DCE4EE] shrink-0">
              <div className="space-y-0.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98] flex items-center gap-1">
                  <Lock className="w-3 h-3 text-[#1D4E89]" />
                  <span>Durasi Sesi</span>
                </div>
                <div className="text-[10px] text-[#627D98]">{durationSource}</div>
              </div>
              <div className="font-mono font-extrabold text-lg text-[#0F2744] cfa-tabular pl-2">
                {lockedDuration} <span className="text-xs font-sans font-bold text-[#475D78]">menit</span>
              </div>
            </div>
          </div>

          {/* ===================================================== */}
          {/* READ-ONLY VIEW WHEN ALREADY SUBMITTED                 */}
          {/* ===================================================== */}
          {isAlreadySubmitted && existingLoad ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Submitted</span>
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-900">
                    {formatIndonesianDateTime(existingLoad.submittedAt || existingLoad.recordedAt)}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center cfa-tabular">
                  <div className="p-3 rounded-xl bg-white border border-emerald-200">
                    <div className="text-[10px] font-bold uppercase text-[#627D98]">RPE Final</div>
                    <div className="font-display text-2xl font-extrabold text-[#0F2744]">
                      {existingLoad.rpe}/10
                    </div>
                    <div className="text-[10px] font-bold text-[#1D4E89] truncate">
                      {existingDesc?.label || '-'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-emerald-200">
                    <div className="text-[10px] font-bold uppercase text-[#627D98]">Durasi</div>
                    <div className="font-display text-2xl font-extrabold text-[#0F2744]">
                      {existingLoad.actualDurationMinutes}
                    </div>
                    <div className="text-[10px] font-bold text-[#475D78]">menit</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0F2744] text-white">
                    <div className="text-[10px] font-bold uppercase text-[#C7DCF2]">Training Load</div>
                    <div className="font-display text-2xl font-extrabold">
                      {existingAu}
                    </div>
                    <div className="text-[10px] font-bold text-[#F47721]">AU</div>
                  </div>
                </div>

                <div className="text-xs text-[#334E68] flex flex-wrap items-center gap-x-2 gap-y-1">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>
                    {existingLoad.rpeSubmittedByRole === 'parent'
                      ? `Diisi oleh Wali (${existingLoad.rpeSubmittedByName || 'Orang Tua'})`
                      : `Dicatat oleh Pelatih (${existingLoad.rpeSubmittedByName || 'Staf'})`}
                  </span>
                </div>

                {existingLoad.playerResponseNotes && (
                  <div className="p-3 rounded-xl bg-white border border-emerald-100 text-xs text-[#0F2744]">
                    <span className="font-bold text-[#475D78] block text-[10px] uppercase mb-0.5">
                      Catatan Kondisi Anak
                    </span>
                    “{existingLoad.playerResponseNotes}”
                  </div>
                )}
              </div>

              {wasRevisedByCoach && (
                <div className="p-4 rounded-2xl bg-[#EEF4FB] border border-[#C7D8EC] space-y-2.5 text-xs">
                  <div className="flex items-center gap-2 font-extrabold text-[#0F2744]">
                    <History className="w-4 h-4 text-[#1D4E89]" />
                    <span>Riwayat Revisi Pelatih</span>
                  </div>
                  {existingLoad.originalRpe !== undefined && existingLoad.originalRpe !== null && (
                    <div className="p-2.5 rounded-xl bg-white border border-[#DCE4EE] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[#475D78]">
                        Data Asli ({existingLoad.originalSubmittedByRole === 'parent' ? 'Wali' : 'Pelatih'}
                        {existingLoad.originalSubmittedByName ? `: ${existingLoad.originalSubmittedByName}` : ''})
                      </span>
                      <span className="font-mono font-bold text-[#0F2744] cfa-tabular">
                        RPE {existingLoad.originalRpe}/10 ·{' '}
                        {(existingLoad.originalDurationMinutes ?? existingLoad.actualDurationMinutes) *
                          existingLoad.originalRpe}{' '}
                        AU
                      </span>
                    </div>
                  )}
                  {Array.isArray(existingLoad.revisionHistory) &&
                    existingLoad.revisionHistory.map((rev, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-white border border-[#DCE4EE] space-y-0.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1 font-semibold text-[#0F2744]">
                          <span>
                            Revisi oleh {rev.revisedByName}: RPE {rev.previousRpe ?? '-'} → {rev.newRpe} (
                            {rev.newDurationMinutes}m)
                          </span>
                          <span className="text-[10px] text-[#627D98] font-mono">
                            {formatIndonesianDateTime(rev.revisedAt)}
                          </span>
                        </div>
                        {rev.reason && (
                          <p className="text-[11px] text-[#475D78] italic">Alasan: {rev.reason}</p>
                        )}
                      </div>
                    ))}
                </div>
              )}

              <div className="p-3 rounded-2xl bg-[#F5F7FA] border border-[#DCE4EE] text-[11px] text-[#475D78] flex items-start gap-2">
                <Lock className="w-3.5 h-3.5 text-[#1D4E89] shrink-0 mt-0.5" />
                <span>
                  Pengiriman RPE sudah dikunci untuk mencegah duplikasi data. Jika terdapat kekeliruan nilai, silakan sampaikan ke pelatih agar diperbaiki melalui fitur revisi.
                </span>
              </div>

              <div className="pt-2 border-t border-[#DCE4EE] flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 rounded-full bg-[#0F2744] hover:bg-[#1D4E89] text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : step === 'confirm' && selectedRpe !== null ? (
            /* ===================================================== */
            /* STEP 2: REVIEW & CONFIRMATION BEFORE SUBMITTING       */
            /* ===================================================== */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#FFF7F1] border border-[#F47721]/50 space-y-3">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#C2540A] uppercase tracking-wider">
                  <AlertCircle className="w-4 h-4" />
                  <span>Periksa Kembali Jawaban Sebelum Dikirim</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center cfa-tabular">
                  <div className="p-3 rounded-xl bg-white border border-[#F8D7BF]">
                    <div className="text-[10px] font-bold uppercase text-[#627D98]">Skala RPE</div>
                    <div className="font-display text-2xl font-extrabold text-[#0F2744]">
                      {selectedDesc?.emoji} {selectedRpe}/10
                    </div>
                    <div className="text-[11px] font-bold text-[#C2540A]">{selectedDesc?.label}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#F8D7BF]">
                    <div className="text-[10px] font-bold uppercase text-[#627D98]">Durasi Terkunci</div>
                    <div className="font-display text-2xl font-extrabold text-[#0F2744]">
                      {lockedDuration}
                    </div>
                    <div className="text-[11px] font-bold text-[#475D78]">menit</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0F2744] text-white">
                    <div className="text-[10px] font-bold uppercase text-[#C7DCF2]">Training Load</div>
                    <div className="font-display text-2xl font-extrabold">{estimatedAu}</div>
                    <div className="text-[11px] font-bold text-[#F47721]">AU (RPE × Durasi)</div>
                  </div>
                </div>

                {notes.trim() && (
                  <div className="p-3 rounded-xl bg-white border border-[#F8D7BF] text-xs text-[#0F2744]">
                    <span className="text-[10px] font-bold uppercase text-[#627D98] block mb-0.5">
                      Catatan Kondisi Anak
                    </span>
                    “{notes.trim()}”
                  </div>
                )}

                <p className="text-[11px] text-[#475D78] leading-relaxed flex items-start gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#1D4E89] shrink-0 mt-0.5" />
                  <span>
                    Setelah dikonfirmasi, data langsung terhubung ke <strong>Training Load Monitoring</strong> dan dashboard pelatih serta terkunci dari perubahan ulang oleh orang tua. Koreksi selanjutnya hanya dapat dilakukan melalui mekanisme revisi pelatih.
                  </span>
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {isSuccess && (
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>RPE berhasil dikirim dan langsung tersinkron ke Training Load pelatih!</span>
                </div>
              )}

              <div className="pt-3 border-t border-[#DCE4EE] flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setStep('input');
                  }}
                  disabled={isSubmitting || isSuccess}
                  className="px-4 py-2.5 rounded-full bg-[#F5F7FA] hover:bg-[#EEF4FB] border border-[#DCE4EE] text-[#0F2744] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Ubah Jawaban</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSubmit}
                  disabled={isSubmitting || isSuccess}
                  className="px-6 py-2.5 rounded-full bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Mengirim...' : 'Konfirmasi Pengiriman'}</span>
                </button>
              </div>
            </div>
          ) : (
            /* ===================================================== */
            /* STEP 1: INPUT RPE 0-10                                */
            /* ===================================================== */
            <form onSubmit={handleProceedToConfirm} className="space-y-5">
              {/* Parent Guidance Banner */}
              <div className="p-3.5 rounded-2xl bg-[#EEF4FB] border border-[#C7D8EC] flex items-start gap-2.5 text-xs text-[#0F2744]">
                <MessageCircle className="w-4 h-4 text-[#1D4E89] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Panduan Orang Tua:</strong> Tanyakan langsung kepada anak mengenai tingkat kelelahan yang dirasakan selama latihan hari ini, lalu pilih nilai RPE sesuai jawaban anak (bukan perkiraan pribadi).
                </p>
              </div>

              {!eligibility.eligible && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-start gap-2">
                  <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{eligibility.reason || 'RPE hanya dapat diisi setelah sesi latihan berlangsung.'}</span>
                </div>
              )}

              {/* RPE Prompt & Scale 0-10 */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-1.5">
                    <Smile className="w-4 h-4 text-[#F47721]" />
                    <span>Seberapa berat latihan yang dirasakan anak hari ini?</span>
                  </label>
                  <span className="text-[11px] font-semibold text-[#475D78]">
                    Skala 0 (Istirahat) – 10 (Maksimal)
                  </span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                  {RPE_SCALE_0_TO_10.map((score) => {
                    const desc = RPE_DESCRIPTIONS[score];
                    const isSelected = selectedRpe === score;
                    return (
                      <button
                        key={score}
                        type="button"
                        onClick={() => {
                          setSelectedRpe(score);
                          setErrorMsg(null);
                        }}
                        className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between min-h-[76px] ${
                          isSelected
                            ? 'bg-[#0F2744] border-[#0F2744] text-white ring-2 ring-[#F47721] scale-[1.02] shadow-md'
                            : `${desc.color} hover:brightness-95`
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="text-lg leading-none">{desc.emoji}</span>
                          <span
                            className={`font-mono text-xs font-black px-1.5 py-0.5 rounded-md cfa-tabular ${
                              isSelected ? 'bg-[#F47721] text-white' : 'bg-white/85 text-[#0F2744]'
                            }`}
                          >
                            {score}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-extrabold leading-tight mt-1.5 block ${
                            isSelected ? 'text-white' : ''
                          }`}
                        >
                          {desc.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Selected RPE feedback box */}
                {selectedDesc && selectedRpe !== null && (
                  <div className="p-3.5 rounded-2xl bg-[#FFF7F1] border border-[#F47721]/45 flex items-start gap-3 text-xs">
                    <span className="text-2xl leading-none shrink-0">{selectedDesc.emoji}</span>
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-extrabold text-[#0F2744]">
                          Skala {selectedRpe}/10 · {selectedDesc.label}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#C2540A]">
                          {selectedDesc.zone}
                        </span>
                      </div>
                      <p className="text-[#475D78] leading-relaxed">{selectedDesc.childDesc}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Calculated Training Load Preview */}
              <div className="p-4 rounded-2xl bg-[#0F2744] text-white flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#C7DCF2] block">
                    Otomatisasi Training Load
                  </span>
                  <p className="text-xs text-[#DCE4EE] cfa-tabular">
                    {selectedRpe !== null
                      ? `Training Load = RPE ${selectedRpe} × ${lockedDuration} menit`
                      : 'Pilih skala RPE 0–10 untuk melihat hasil Training Load.'}
                  </p>
                </div>
                <div className="flex items-baseline gap-1.5 cfa-tabular">
                  <span className="font-display text-3xl font-extrabold text-white font-mono">
                    {estimatedAu !== null ? estimatedAu : '-'}
                  </span>
                  <span className="text-xs font-extrabold text-[#F47721]">AU</span>
                </div>
              </div>

              {/* Optional Response Notes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="parent-rpe-notes"
                    className="text-xs font-extrabold text-[#0F2744]"
                  >
                    Catatan Kondisi Anak (Opsional)
                  </label>
                  <span className="text-[10px] font-mono text-[#627D98] cfa-tabular">
                    {notes.length}/400
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_RESPONSE_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleAppendChip(chip)}
                      className="px-2.5 py-1 rounded-full bg-[#F5F7FA] hover:bg-[#EEF4FB] border border-[#DCE4EE] text-[11px] font-semibold text-[#334E68] transition-colors cursor-pointer"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>

                <textarea
                  id="parent-rpe-notes"
                  rows={2}
                  maxLength={400}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Anak tetap ceria, kaki sedikit pegal di akhir sesi, sudah minum air dan istirahat."
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F5F7FA] focus:bg-white border border-[#DCE4EE] text-xs text-[#0F2744] placeholder:text-[#627D98] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89]"
                />
              </div>

              {errorMsg && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Actions */}
              <div className="pt-3 border-t border-[#DCE4EE] flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-full bg-[#F5F7FA] hover:bg-[#EEF4FB] border border-[#DCE4EE] text-[#0F2744] text-xs font-bold transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={!eligibility.eligible || selectedRpe === null}
                  className="px-6 py-2.5 rounded-full bg-[#F47721] hover:bg-[#D96312] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Simpan RPE</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
