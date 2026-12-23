import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Save,
  Send,
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Presentation,
  ExternalLink,
  Calendar,
  Users,
  Activity,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react';
import type {
  AttendanceRecord,
  CoachBoard,
  CoachLogbook,
  CoachLogbookActivityType,
  Team,
  TrainingLoadRecord,
  TrainingSession,
} from '../../types/database.ts';
import {
  buildPlannedSummaryReference,
  COACH_LOGBOOK_ACTIVITY_TYPES,
  computeSessionMetricsForLogbook,
  getLogbookStatusTone,
  validateLogbookForSubmission,
} from '../../utils/coachLogbook.ts';
import {
  formatSessionOptionLabel,
  getBoardsForSessionId,
  resolveTeamLabel,
} from '../../utils/coachBoardSessionLink.ts';

interface CoachLogbookFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingLogbook: CoachLogbook | null;
  initialSessionId?: string | null;
  sessions: TrainingSession[];
  boards: CoachBoard[];
  teams: Team[];
  attendanceRecords: AttendanceRecord[];
  trainingLoads: TrainingLoadRecord[];
  currentUserId: string;
  currentUserName: string;
  isAdmin: boolean;
  onSave: (payload: Partial<CoachLogbook>, id?: string) => Promise<CoachLogbook>;
  onReview?: (params: {
    id: string;
    status: 'Lengkap' | 'Perlu revisi';
    adminFeedback: string;
  }) => Promise<CoachLogbook>;
  onOpenCoachBoard?: (sessionId?: string | null) => void;
  onOpenSessionDetail?: (session: TrainingSession) => void;
}

export const CoachLogbookFormModal: React.FC<CoachLogbookFormModalProps> = ({
  isOpen,
  onClose,
  existingLogbook,
  initialSessionId,
  sessions,
  boards,
  teams,
  attendanceRecords,
  trainingLoads,
  currentUserId,
  currentUserName,
  isAdmin,
  onSave,
  onReview,
  onOpenCoachBoard,
  onOpenSessionDetail,
}) => {
  const [sessionId, setSessionId] = useState('');
  const [coachBoardIds, setCoachBoardIds] = useState<string[]>([]);
  const [teamId, setTeamId] = useState('all');
  const [date, setDate] = useState('');
  const [activityType, setActivityType] = useState<CoachLogbookActivityType>('Sesi Latihan');
  const [trainingTopic, setTrainingTopic] = useState('');
  const [trainingObjective, setTrainingObjective] = useState('');
  const [plannedDurationMinutes, setPlannedDurationMinutes] = useState(75);
  const [actualDurationMinutes, setActualDurationMinutes] = useState(75);
  const [realizationSummary, setRealizationSummary] = useState('');
  const [realizationConfirmed, setRealizationConfirmed] = useState(false);
  const [evaluationNotes, setEvaluationNotes] = useState('');
  const [playerHighlights, setPlayerHighlights] = useState('');
  const [challengesAndObstacles, setChallengesAndObstacles] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [adminFeedbackDraft, setAdminFeedbackDraft] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const isEditingOtherCoach =
    Boolean(existingLogbook) && existingLogbook?.coachId !== currentUserId;
  const canEditContent = !existingLogbook || existingLogbook.coachId === currentUserId || isAdmin;

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setValidationErrors([]);

    if (existingLogbook) {
      setSessionId(existingLogbook.sessionId || '');
      setCoachBoardIds(existingLogbook.coachBoardIds || []);
      setTeamId(existingLogbook.teamId || 'all');
      setDate(existingLogbook.date || new Date().toISOString().slice(0, 10));
      setActivityType(existingLogbook.activityType || 'Sesi Latihan');
      setTrainingTopic(existingLogbook.trainingTopic || '');
      setTrainingObjective(existingLogbook.trainingObjective || '');
      setPlannedDurationMinutes(existingLogbook.plannedDurationMinutes ?? 75);
      setActualDurationMinutes(existingLogbook.actualDurationMinutes ?? 75);
      // Never auto-copy plannedSummary into realizationSummary
      setRealizationSummary(existingLogbook.realizationSummary || '');
      setRealizationConfirmed(Boolean(existingLogbook.realizationConfirmed));
      setEvaluationNotes(existingLogbook.evaluationNotes || '');
      setPlayerHighlights(existingLogbook.playerHighlights || '');
      setChallengesAndObstacles(existingLogbook.challengesAndObstacles || '');
      setRecommendations(existingLogbook.recommendations || '');
      setAdminFeedbackDraft(existingLogbook.adminFeedback || '');
      return;
    }

    const prefillSession = initialSessionId
      ? sessions.find((s) => s.id === initialSessionId) || null
      : null;

    setSessionId(prefillSession?.id || '');
    setCoachBoardIds(
      prefillSession ? getBoardsForSessionId(boards, prefillSession.id).map((b) => b.id) : []
    );
    setTeamId(prefillSession?.teamId || teams[0]?.id || 'all');
    setDate(prefillSession?.date || new Date().toISOString().slice(0, 10));
    setActivityType('Sesi Latihan');
    setTrainingTopic(prefillSession ? prefillSession.focus : '');
    setTrainingObjective(prefillSession ? prefillSession.objective || '' : '');
    setPlannedDurationMinutes(prefillSession?.plannedDurationMinutes ?? 75);
    setActualDurationMinutes(
      prefillSession?.actualDurationMinutes || prefillSession?.plannedDurationMinutes || 75
    );
    // Explicitly keep realization empty until coach fills & confirms manually
    setRealizationSummary('');
    setRealizationConfirmed(false);
    setEvaluationNotes('');
    setPlayerHighlights('');
    setChallengesAndObstacles('');
    setRecommendations('');
    setAdminFeedbackDraft('');
  }, [isOpen, existingLogbook, initialSessionId, sessions, boards, teams]);

  const selectedSession = useMemo(
    () => (sessionId ? sessions.find((s) => s.id === sessionId) || null : null),
    [sessionId, sessions]
  );

  const selectedBoards = useMemo(
    () => boards.filter((b) => coachBoardIds.includes(b.id)),
    [boards, coachBoardIds]
  );

  const plannedSummaryRef = useMemo(
    () => buildPlannedSummaryReference(selectedSession, selectedBoards),
    [selectedSession, selectedBoards]
  );

  const liveMetrics = useMemo(
    () => computeSessionMetricsForLogbook(sessionId, attendanceRecords, trainingLoads),
    [sessionId, attendanceRecords, trainingLoads]
  );

  const handleSessionChange = (newSid: string) => {
    setSessionId(newSid);
    const matched = sessions.find((s) => s.id === newSid);
    if (!matched) return;
    setTeamId(matched.teamId);
    setDate(matched.date);
    if (!trainingTopic.trim()) setTrainingTopic(matched.focus);
    if (!trainingObjective.trim()) setTrainingObjective(matched.objective || '');
    setPlannedDurationMinutes(matched.plannedDurationMinutes || 75);
    if (!existingLogbook) {
      setActualDurationMinutes(matched.actualDurationMinutes || matched.plannedDurationMinutes || 75);
      const linkedBoardIds = getBoardsForSessionId(boards, matched.id).map((b) => b.id);
      if (linkedBoardIds.length > 0) {
        setCoachBoardIds((prev) => Array.from(new Set([...prev, ...linkedBoardIds])));
      }
    }
  };

  const toggleBoardSelection = (boardId: string) => {
    setCoachBoardIds((prev) =>
      prev.includes(boardId) ? prev.filter((id) => id !== boardId) : [...prev, boardId]
    );
  };

  const buildPayload = (targetStatus: CoachLogbook['status']): Partial<CoachLogbook> => ({
    sessionId: sessionId.trim(),
    coachBoardIds,
    teamId,
    coachId: existingLogbook?.coachId || currentUserId,
    coachName: existingLogbook?.coachName || currentUserName,
    date,
    activityType,
    trainingTopic: trainingTopic.trim() || 'Sesi Latihan CFA',
    trainingObjective: trainingObjective.trim(),
    plannedDurationMinutes: Number(plannedDurationMinutes) || 0,
    actualDurationMinutes: Number(actualDurationMinutes) || 0,
    plannedSummary: plannedSummaryRef,
    realizationSummary: realizationSummary.trim(),
    realizationConfirmed,
    attendancePresentCount: liveMetrics.presentCount + liveMetrics.lateCount,
    attendanceTotalCount: liveMetrics.totalCount,
    evaluationNotes: evaluationNotes.trim(),
    playerHighlights: playerHighlights.trim(),
    challengesAndObstacles: challengesAndObstacles.trim(),
    recommendations: recommendations.trim(),
    status: targetStatus,
  });

  const handleSave = async (targetStatus: 'Draft' | 'Menunggu evaluasi') => {
    setErrorMsg(null);
    setValidationErrors([]);

    const payload = buildPayload(targetStatus);
    if (targetStatus === 'Menunggu evaluasi') {
      const check = validateLogbookForSubmission(payload);
      if (!check.valid) {
        setValidationErrors(check.errors);
        return;
      }
    }

    setSubmitting(true);
    try {
      await onSave(payload, existingLogbook?.id);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan Coach Logbook.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminDecision = async (decision: 'Lengkap' | 'Perlu revisi') => {
    if (!existingLogbook || !onReview) return;
    setErrorMsg(null);
    if (decision === 'Perlu revisi' && !adminFeedbackDraft.trim()) {
      setErrorMsg('Tuliskan catatan revisi agar pelatih mengetahui bagian yang perlu diperbaiki.');
      return;
    }
    setSubmitting(true);
    try {
      await onReview({
        id: existingLogbook.id,
        status: decision,
        adminFeedback: adminFeedbackDraft.trim(),
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan keputusan evaluasi admin.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const statusTone = existingLogbook ? getLogbookStatusTone(existingLogbook.status) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1B30]/70 backdrop-blur-xs p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[92dvh] bg-white rounded-3xl border border-[#DCE4EE] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#0F2744] text-white flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <ClipboardCheck className="w-5 h-5 text-[#FDBA74] shrink-0" />
              <h2 className="font-display font-extrabold text-base sm:text-lg tracking-tight">
                {existingLogbook ? 'Detail & Form Coach Logbook' : 'Buat Coach Logbook Baru'}
              </h2>
              {existingLogbook && statusTone && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusTone.bg} ${statusTone.text} ${statusTone.border}`}
                >
                  {existingLogbook.status}
                </span>
              )}
            </div>
            <p className="text-xs text-[#C7DCF2] mt-1">
              Dokumentasi pelaksanaan lapangan, referensi Coach Board, evaluasi sesi, dan tindak lanjut.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[#C7DCF2] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Tutup modal logbook"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {validationErrors.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Lengkapi bagian berikut sebelum mengirim untuk evaluasi:
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {validationErrors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
          )}

          {existingLogbook?.adminFeedback && (
            <div
              className={`p-4 rounded-2xl border text-xs space-y-1 ${
                existingLogbook.status === 'Perlu revisi'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Catatan Evaluasi Admin ({existingLogbook.reviewedByName || 'Administrator'})
              </div>
              <p className="whitespace-pre-wrap">{existingLogbook.adminFeedback}</p>
            </div>
          )}

          {/* Section 1: Identity & Session Link */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-[#0F2744] mb-1.5">
                Hubungkan ke Sesi Latihan (Opsional)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={sessionId}
                  onChange={(e) => handleSessionChange(e.target.value)}
                  disabled={!canEditContent || isEditingOtherCoach}
                  className="flex-1 px-3 py-2 text-xs bg-[#F8FAFC] border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-70"
                >
                  <option value="">Mandiri (tidak terhubung ke jadwal sesi)</option>
                  {sessions
                    .slice()
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {formatSessionOptionLabel(s, teams)}
                      </option>
                    ))}
                </select>
                {selectedSession && onOpenSessionDetail && (
                  <button
                    type="button"
                    onClick={() => onOpenSessionDetail(selectedSession)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#EEF4FB] hover:bg-[#DCE9F8] text-[#0F2744] text-xs font-bold border border-[#C7D8EC] cursor-pointer whitespace-nowrap"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    Detail Sesi
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F2744] mb-1.5">Tanggal Pelaksanaan</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={!canEditContent || isEditingOtherCoach}
                className="w-full px-3 py-2 text-xs bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F2744] mb-1.5">Tim / Kelompok Usia</label>
              <select
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                disabled={!canEditContent || isEditingOtherCoach}
                className="w-full px-3 py-2 text-xs bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-70"
              >
                <option value="all">Semua Tim Akademi</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F2744] mb-1.5">Jenis Aktivitas</label>
              <select
                value={activityType}
                onChange={(e) => setActivityType(e.target.value as CoachLogbookActivityType)}
                disabled={!canEditContent || isEditingOtherCoach}
                className="w-full px-3 py-2 text-xs bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-70"
              >
                {COACH_LOGBOOK_ACTIVITY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-[#0F2744] mb-1.5">Durasi Rencana (mnt)</label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={plannedDurationMinutes}
                  onChange={(e) => setPlannedDurationMinutes(Number(e.target.value))}
                  disabled={!canEditContent || isEditingOtherCoach}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0F2744] mb-1.5">Durasi Aktual (mnt)</label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={actualDurationMinutes}
                  onChange={(e) => setActualDurationMinutes(Number(e.target.value))}
                  disabled={!canEditContent || isEditingOtherCoach}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-70"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-[#0F2744] mb-1.5">
                Topik / Materi Utama
              </label>
              <input
                type="text"
                maxLength={160}
                placeholder="Contoh: Dribbling & Transisi 1v1 menuju Finishing"
                value={trainingTopic}
                onChange={(e) => setTrainingTopic(e.target.value)}
                disabled={!canEditContent || isEditingOtherCoach}
                className="w-full px-3 py-2 text-xs bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-70"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-[#0F2744] mb-1.5">Tujuan Latihan</label>
              <textarea
                rows={2}
                maxLength={1000}
                placeholder="Jelaskan target teknis, taktis, atau fisik dari sesi ini..."
                value={trainingObjective}
                onChange={(e) => setTrainingObjective(e.target.value)}
                disabled={!canEditContent || isEditingOtherCoach}
                className="w-full px-3 py-2 text-xs bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-70"
              />
            </div>
          </div>

          {/* Section 2: Live Metrics from Attendance & RPE */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#F8FAFC] border border-[#DCE4EE]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#EEF4FB] text-[#1D4E89] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98]">
                  Kehadiran (Presensi)
                </div>
                <div className="text-sm font-extrabold text-[#0F2744] cfa-tabular">
                  {sessionId
                    ? `${liveMetrics.presentCount + liveMetrics.lateCount}/${liveMetrics.totalCount} atlet`
                    : 'Sesi mandiri'}
                </div>
                {sessionId && liveMetrics.totalCount > 0 && (
                  <div className="text-[10px] text-[#64748B]">
                    Izin {liveMetrics.excusedCount} · Sakit {liveMetrics.sickCount} · Absen {liveMetrics.absentCount}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#EEF4FB] text-[#1D4E89] flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98]">
                  Rata-rata RPE & Load
                </div>
                <div className="text-sm font-extrabold text-[#0F2744] cfa-tabular">
                  {liveMetrics.avgRpe !== null
                    ? `${liveMetrics.avgRpe}/10 · ${liveMetrics.avgLoad} AU`
                    : 'Belum ada data RPE'}
                </div>
                <div className="text-[10px] text-[#64748B]">
                  {liveMetrics.rpeCount > 0
                    ? `${liveMetrics.rpeCount} input RPE terhubung`
                    : 'Otomatis tersinkron via sessionId'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#EEF4FB] text-[#1D4E89] flex items-center justify-center shrink-0">
                <Presentation className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98]">
                  Coach Board Terkait
                </div>
                <div className="text-sm font-extrabold text-[#0F2744] cfa-tabular">
                  {coachBoardIds.length} papan taktik
                </div>
                {onOpenCoachBoard && (
                  <button
                    type="button"
                    onClick={() => onOpenCoachBoard(sessionId || null)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1D4E89] hover:underline cursor-pointer"
                  >
                    Buka Coach Board
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Section 3: Linked Coach Boards */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#0F2744]">
                Pilih Referensi Coach Board (Opsional, bisa lebih dari satu)
              </label>
              <span className="text-[11px] text-[#64748B]">{coachBoardIds.length} dipilih</span>
            </div>
            {boards.length === 0 ? (
              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-dashed border-[#C7D8EC] text-xs text-[#64748B]">
                Belum ada Coach Board tersimpan. Anda tetap bisa mengisi logbook tanpa papan taktik.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                {boards.map((board) => {
                  const checked = coachBoardIds.includes(board.id);
                  const matchesSession = Boolean(sessionId) && board.sessionId === sessionId;
                  return (
                    <label
                      key={board.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#EEF4FB] border-[#1D4E89]/50 text-[#0F2744]'
                          : 'bg-white border-[#DCE4EE] text-[#334E68] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!canEditContent || isEditingOtherCoach}
                        onChange={() => toggleBoardSelection(board.id)}
                        className="mt-0.5 rounded border-[#94A3B8] text-[#1D4E89] focus:ring-[#1D4E89]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold truncate">{board.title}</div>
                        <div className="text-[10px] text-[#64748B] flex items-center gap-1.5 flex-wrap">
                          <span>{board.category}</span>
                          <span>·</span>
                          <span>{resolveTeamLabel(board.teamId, teams)}</span>
                          {matchesSession && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                              Sesi ini
                            </span>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 4: Plan Reference (Read-Only) vs Manual Field Realization */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#DCE4EE] space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#627D98]">
                Referensi Rencana (Baca-Saja)
              </div>
              <p className="text-[11px] text-[#64748B]">
                Diambil otomatis dari Sesi Latihan & Coach Board. Tidak otomatis disalin sebagai realisasi.
              </p>
              <div className="text-xs text-[#0F2744] whitespace-pre-wrap leading-relaxed bg-white rounded-xl border border-[#E2E8F0] p-2.5 min-h-[104px]">
                {plannedSummaryRef || 'Belum ada referensi rencana sesi atau Coach Board yang dipilih.'}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#0F2744]">
                Realisasi Aktual di Lapangan <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={4}
                maxLength={2000}
                placeholder="Tuliskan secara manual apa yang benar-benar terlaksana di lapangan (termasuk penyesuaian drill, intensitas, atau waktu)..."
                value={realizationSummary}
                onChange={(e) => setRealizationSummary(e.target.value)}
                disabled={!canEditContent || isEditingOtherCoach}
                className="w-full px-3 py-2 text-xs bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-70"
              />
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-[11px] text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={realizationConfirmed}
                  disabled={!canEditContent || isEditingOtherCoach}
                  onChange={(e) => setRealizationConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-amber-400 text-[#1D4E89] focus:ring-[#1D4E89]"
                />
                <span className="font-semibold">
                  Saya mengonfirmasi secara manual bahwa realisasi di atas benar-benar terjadi di lapangan (bukan salinan otomatis dari rencana).
                </span>
              </label>
            </div>
          </div>

          {/* Section 5: Evaluation, Highlights, Obstacles, Recommendations */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#0F2744] mb-1.5">
                Evaluasi Jalannya Sesi <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                maxLength={2000}
                placeholder="Sejauh mana tujuan latihan tercapai, tempo, dan respon tim..."
                value={evaluationNotes}
                onChange={(e) => setEvaluationNotes(e.target.value)}
                disabled={!canEditContent || isEditingOtherCoach}
                className="w-full px-3 py-2 text-xs bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F2744] mb-1.5">
                Rekomendasi Sesi Berikutnya <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                maxLength={1500}
                placeholder="Materi lanjutan, penyesuaian beban, atau fokus perbaikan..."
                value={recommendations}
                onChange={(e) => setRecommendations(e.target.value)}
                disabled={!canEditContent || isEditingOtherCoach}
                className="w-full px-3 py-2 text-xs bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F2744] mb-1.5">
                Catatan Perkembangan / Sorotan Atlet
              </label>
              <textarea
                rows={2}
                maxLength={1500}
                placeholder="Pemain yang menonjol, butuh bimbingan tambahan, atau keluhan fisik..."
                value={playerHighlights}
                onChange={(e) => setPlayerHighlights(e.target.value)}
                disabled={!canEditContent || isEditingOtherCoach}
                className="w-full px-3 py-2 text-xs bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F2744] mb-1.5">
                Kendala / Hambatan di Lapangan
              </label>
              <textarea
                rows={2}
                maxLength={1500}
                placeholder="Cuaca, kondisi lapangan, kekurangan peralatan, atau keterlambatan..."
                value={challengesAndObstacles}
                onChange={(e) => setChallengesAndObstacles(e.target.value)}
                disabled={!canEditContent || isEditingOtherCoach}
                className="w-full px-3 py-2 text-xs bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-70"
              />
            </div>
          </div>

          {/* Section 6: Admin Review Panel */}
          {isAdmin && existingLogbook && onReview && (
            <div className="p-4 rounded-2xl bg-[#EEF4FB]/70 border border-[#C7D8EC] space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F2744]">
                <ShieldCheck className="w-4 h-4 text-[#1D4E89]" />
                Panel Evaluasi & Verifikasi Administrator
              </div>
              <textarea
                rows={2}
                maxLength={1500}
                placeholder="Tuliskan umpan balik atau arahan revisi untuk pelatih..."
                value={adminFeedbackDraft}
                onChange={(e) => setAdminFeedbackDraft(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#C7D8EC] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleAdminDecision('Lengkap')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Tandai Lengkap
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleAdminDecision('Perlu revisi')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Minta Revisi
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 py-3.5 bg-[#F8FAFC] border-t border-[#DCE4EE] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-[#F1F5F9] border border-[#DCE4EE] text-[#334E68] text-xs font-bold cursor-pointer"
          >
            Tutup
          </button>

          {canEditContent && !isEditingOtherCoach && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSave('Draft')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-[#EEF4FB] border border-[#C7D8EC] text-[#0F2744] text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan Draft
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSave('Menunggu evaluasi')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                Kirim untuk Evaluasi
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
