import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  ClipboardCheck,
  Calendar,
  Presentation,
  Trash2,
  Eye,
  ShieldAlert,
  CheckCircle2,
  Clock,
  FileEdit,
  RotateCcw,
  AlertCircle,
  Users,
  Activity,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useData } from '../context/DataContext.tsx';
import type {
  CoachLogbook,
  CoachLogbookStatus,
  TrainingSession,
} from '../types/database.ts';
import {
  COACH_LOGBOOK_STATUSES,
  computeLogbookDashboardStats,
  computeSessionMetricsForLogbook,
  filterCoachLogbooks,
  getLogbookStatusTone,
} from '../utils/coachLogbook.ts';
import {
  countBoardsBySessionId,
  resolveTeamLabel,
} from '../utils/coachBoardSessionLink.ts';
import { CoachLogbookFormModal } from '../components/coach-logbook/CoachLogbookFormModal.tsx';
import { SessionReferenceModal } from '../components/coach-board/SessionReferenceModal.tsx';

interface CoachLogbookViewProps {
  initialSessionId?: string | null;
  onClearInitialSessionId?: () => void;
  onNavigateToCoachBoard?: (sessionId: string) => void;
  onNavigateToSessions?: () => void;
}

export const CoachLogbookView: React.FC<CoachLogbookViewProps> = ({
  initialSessionId,
  onClearInitialSessionId,
  onNavigateToCoachBoard,
  onNavigateToSessions,
}) => {
  const { currentUser, isAdmin, isParent } = useAuth();
  const {
    coachLogbooks,
    coachBoards,
    sessions,
    teams,
    attendanceRecords,
    trainingLoads,
    saveCoachLogbook,
    reviewCoachLogbook,
    deleteCoachLogbook,
  } = useData();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<CoachLogbookStatus | 'all'>('all');
  const [teamFilter, setTeamFilter] = useState('all');
  const [coachFilter, setCoachFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sessionFilterId, setSessionFilterId] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingLogbook, setEditingLogbook] = useState<CoachLogbook | null>(null);
  const [prefillSessionId, setPrefillSessionId] = useState<string | null>(null);
  const [detailSession, setDetailSession] = useState<TrainingSession | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!initialSessionId) return;
    setSessionFilterId(initialSessionId);
    const existingForSession = coachLogbooks.find((lb) => lb.sessionId === initialSessionId);
    if (!existingForSession) {
      setEditingLogbook(null);
      setPrefillSessionId(initialSessionId);
      setIsFormOpen(true);
    }
    onClearInitialSessionId?.();
  }, [initialSessionId, coachLogbooks, onClearInitialSessionId]);

  const currentUserId = currentUser?.id || '';
  const currentUserName = currentUser?.name || 'Pelatih CFA';

  const stats = useMemo(
    () =>
      computeLogbookDashboardStats(coachLogbooks, sessions, {
        coachId: isAdmin ? null : currentUserId,
      }),
    [coachLogbooks, sessions, isAdmin, currentUserId]
  );

  const uniqueCoaches = useMemo(() => {
    const map = new Map<string, string>();
    for (const lb of coachLogbooks) {
      if (lb.coachId) map.set(lb.coachId, lb.coachName || lb.coachId);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [coachLogbooks]);

  const boardCountBySession = useMemo(
    () => countBoardsBySessionId(coachBoards),
    [coachBoards]
  );

  const filteredLogbooks = useMemo(() => {
    const base = filterCoachLogbooks(
      coachLogbooks,
      {
        query,
        status: statusFilter,
        teamId: teamFilter,
        coachId: isAdmin ? coachFilter : currentUserId || 'all',
        dateFrom,
        dateTo,
      },
      teams,
      coachBoards
    );
    if (!sessionFilterId) return base;
    return base.filter((lb) => lb.sessionId === sessionFilterId);
  }, [
    coachLogbooks,
    query,
    statusFilter,
    teamFilter,
    coachFilter,
    isAdmin,
    currentUserId,
    dateFrom,
    dateTo,
    sessionFilterId,
    teams,
    coachBoards,
  ]);

  if (isParent) {
    return (
      <div className="max-w-xl mx-auto my-12 p-6 rounded-3xl bg-rose-50 border border-rose-200 text-rose-900 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 mx-auto text-rose-600" />
        <h2 className="font-display font-extrabold text-base">Akses Dibatasi</h2>
        <p className="text-xs">
          Modul Coach Logbook merupakan dokumen internal staf pelatih & administrator akademi dan tidak tersedia untuk akun Wali Murid.
        </p>
      </div>
    );
  }

  const handleOpenNew = (sid?: string | null) => {
    setEditingLogbook(null);
    setPrefillSessionId(sid || null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (lb: CoachLogbook) => {
    setEditingLogbook(lb);
    setPrefillSessionId(null);
    setIsFormOpen(true);
  };

  const handleDelete = async (id: string) => {
    await deleteCoachLogbook(id);
    setConfirmDeleteId(null);
  };

  const activeFilterCount = [
    statusFilter !== 'all',
    teamFilter !== 'all',
    isAdmin && coachFilter !== 'all',
    Boolean(dateFrom),
    Boolean(dateTo),
    Boolean(sessionFilterId),
  ].filter(Boolean).length;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-3xl bg-white border border-[#DCE4EE] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1D4E89]">
            <ClipboardCheck className="w-4 h-4" />
            <span>Dokumentasi Kepelatihan Internal</span>
          </div>
          <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#0F2744] tracking-tight">
            Coach Logbook Digital
          </h2>
          <p className="text-xs sm:text-sm text-[#475D78] max-w-2xl">
            Catat realisasi lapangan secara manual, tautkan ke Sesi Latihan & Coach Board tanpa duplikasi data, pantau presensi/RPE otomatis, dan kelola evaluasi administrator.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onNavigateToCoachBoard && (
            <button
              type="button"
              onClick={() => onNavigateToCoachBoard('')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#EEF4FB] hover:bg-[#DCE9F8] border border-[#C7D8EC] text-[#0F2744] text-xs font-bold cursor-pointer"
            >
              <Presentation className="w-4 h-4 text-[#1D4E89]" />
              Coach Board
            </button>
          )}
          <button
            type="button"
            onClick={() => handleOpenNew(sessionFilterId)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tulis Logbook Baru
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          {
            label: 'Total Logbook',
            value: stats.totalLogbooks,
            icon: ClipboardCheck,
            tone: 'text-[#0F2744] bg-[#EEF4FB]',
          },
          {
            label: 'Draft / Belum Diisi',
            value: stats.draftCount,
            icon: FileEdit,
            tone: 'text-amber-800 bg-amber-50',
          },
          {
            label: 'Menunggu Evaluasi',
            value: stats.pendingReviewCount,
            icon: Clock,
            tone: 'text-sky-800 bg-sky-50',
          },
          {
            label: 'Lengkap',
            value: stats.completeCount,
            icon: CheckCircle2,
            tone: 'text-emerald-800 bg-emerald-50',
          },
          {
            label: 'Perlu Revisi',
            value: stats.revisionCount,
            icon: RotateCcw,
            tone: 'text-rose-800 bg-rose-50',
          },
          {
            label: 'Sesi Belum Logbook',
            value: stats.missingSessionCount,
            icon: AlertCircle,
            tone: 'text-slate-700 bg-slate-100',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl bg-white border border-[#DCE4EE] p-3.5 flex items-center gap-3"
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${card.tone}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-lg font-extrabold text-[#0F2744] leading-none cfa-tabular">
                  {card.value}
                </div>
                <div className="text-[11px] font-semibold text-[#64748B] truncate mt-1">
                  {card.label}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sessions Without Logbook Reminder */}
      {stats.sessionsWithoutLogbook.length > 0 && (
        <div className="rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-xs font-extrabold text-[#9A3412] flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {stats.sessionsWithoutLogbook.length} Sesi Latihan Belum Memiliki Logbook
            </div>
            <span className="text-[11px] text-[#C2410C]">
              Klik salah satu sesi untuk langsung membuat logbook terhubung
            </span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {stats.sessionsWithoutLogbook.slice(0, 6).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleOpenNew(s.id)}
                className="shrink-0 text-left px-3 py-2 rounded-xl bg-white hover:bg-[#FFEDD5] border border-[#FDBA74] text-xs cursor-pointer transition-colors"
              >
                <div className="font-bold text-[#0F2744]">{s.focus}</div>
                <div className="text-[10px] text-[#64748B]">
                  {s.date} · {resolveTeamLabel(s.teamId, teams)}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-2xl bg-white border border-[#DCE4EE] p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-[#627D98] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari topik, sessionId, pelatih, realisasi, Coach Board..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as CoachLogbookStatus | 'all')}
            aria-label="Filter status logbook"
            className="px-3 py-2 text-xs bg-[#F8FAFC] border border-[#DCE4EE] rounded-xl text-[#0F2744]"
          >
            <option value="all">Semua Status</option>
            {COACH_LOGBOOK_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            aria-label="Filter tim logbook"
            className="px-3 py-2 text-xs bg-[#F8FAFC] border border-[#DCE4EE] rounded-xl text-[#0F2744]"
          >
            <option value="all">Semua Tim</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          {isAdmin ? (
            <select
              value={coachFilter}
              onChange={(e) => setCoachFilter(e.target.value)}
              aria-label="Filter pelatih logbook"
              className="px-3 py-2 text-xs bg-[#F8FAFC] border border-[#DCE4EE] rounded-xl text-[#0F2744]"
            >
              <option value="all">Semua Pelatih</option>
              {uniqueCoaches.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          ) : (
            <div className="flex gap-2">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Dari tanggal"
                className="flex-1 min-w-0 px-2 py-2 text-xs bg-[#F8FAFC] border border-[#DCE4EE] rounded-xl text-[#0F2744]"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  aria-label="Dari tanggal"
                  className="px-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#DCE4EE] rounded-lg text-[#0F2744]"
                />
                <span className="text-[#64748B]">s.d.</span>
              </>
            )}
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Sampai tanggal"
              className="px-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#DCE4EE] rounded-lg text-[#0F2744]"
            />

            {sessionFilterId && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EEF4FB] border border-[#C7D8EC] text-[#0F2744] font-bold">
                <span>Sesi: {sessionFilterId}</span>
                <button
                  type="button"
                  onClick={() => setSessionFilterId(null)}
                  className="hover:text-rose-600 cursor-pointer"
                  aria-label="Hapus filter sesi"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[#64748B] font-semibold">
              Menampilkan {filteredLogbooks.length} logbook
            </span>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setTeamFilter('all');
                  setCoachFilter('all');
                  setDateFrom('');
                  setDateTo('');
                  setSessionFilterId(null);
                  setQuery('');
                }}
                className="text-[#1D4E89] font-bold hover:underline cursor-pointer"
              >
                Reset filter
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Logbook List */}
      {filteredLogbooks.length === 0 ? (
        <div className="rounded-3xl bg-white border border-dashed border-[#C7D8EC] p-10 text-center space-y-3">
          <ClipboardCheck className="w-10 h-10 mx-auto text-[#94A3B8]" />
          <div className="space-y-1">
            <h3 className="font-display font-bold text-[#0F2744]">Belum ada Coach Logbook</h3>
            <p className="text-xs text-[#64748B] max-w-md mx-auto">
              Mulai dokumentasikan pelaksanaan latihan, realisasi lapangan, evaluasi, dan tindak lanjut untuk setiap sesi.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleOpenNew(sessionFilterId)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Buat Logbook Pertama
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {filteredLogbooks.map((lb) => {
            const tone = getLogbookStatusTone(lb.status);
            const linkedSession = lb.sessionId
              ? sessions.find((s) => s.id === lb.sessionId) || null
              : null;
            const liveMetrics = computeSessionMetricsForLogbook(
              lb.sessionId,
              attendanceRecords,
              trainingLoads
            );
            const linkedBoardObjs = lb.coachBoardIds
              .map((bid) => coachBoards.find((b) => b.id === bid))
              .filter(Boolean);
            const canDelete =
              isAdmin ||
              (lb.coachId === currentUserId &&
                (lb.status === 'Draft' || lb.status === 'Belum diisi'));

            return (
              <div
                key={lb.id}
                className="rounded-2xl bg-white border border-[#DCE4EE] hover:border-[#94B8DC] p-4 sm:p-5 space-y-3 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${tone.bg} ${tone.text} ${tone.border}`}
                      >
                        {lb.status}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#334E68] text-[11px] font-semibold">
                        {lb.activityType}
                      </span>
                      <span className="text-[11px] text-[#64748B] font-mono">{lb.date}</span>
                      {lb.realizationConfirmed && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Realisasi terkonfirmasi
                        </span>
                      )}
                    </div>

                    <h3 className="font-display font-extrabold text-base text-[#0F2744]">
                      {lb.trainingTopic}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475D78]">
                      <span className="font-semibold text-[#0F2744]">
                        {resolveTeamLabel(lb.teamId, teams)}
                      </span>
                      <span>·</span>
                      <span>Pelatih: {lb.coachName}</span>
                      <span>·</span>
                      <span className="cfa-tabular">
                        Durasi: {lb.actualDurationMinutes} mnt (rencana {lb.plannedDurationMinutes} mnt)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {linkedSession && (
                      <button
                        type="button"
                        onClick={() => setDetailSession(linkedSession)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#EEF4FB] hover:bg-[#DCE9F8] border border-[#C7D8EC] text-[#0F2744] text-xs font-bold cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        Detail Sesi
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(lb)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0F2744] hover:bg-[#1D4E89] text-white text-xs font-bold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {isAdmin ? 'Tinjau / Buka' : 'Edit / Buka'}
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(lb.id)}
                        className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 cursor-pointer"
                        title="Hapus logbook"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Realization & Evaluation Snippet */}
                {(lb.realizationSummary || lb.evaluationNotes) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    {lb.realizationSummary && (
                      <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98] mb-0.5">
                          Realisasi Lapangan
                        </div>
                        <p className="text-[#0F2744] line-clamp-2 whitespace-pre-wrap">
                          {lb.realizationSummary}
                        </p>
                      </div>
                    )}
                    {lb.evaluationNotes && (
                      <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98] mb-0.5">
                          Evaluasi & Rekomendasi
                        </div>
                        <p className="text-[#0F2744] line-clamp-2 whitespace-pre-wrap">
                          {lb.evaluationNotes}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {lb.adminFeedback && (
                  <div
                    className={`p-2.5 rounded-xl border text-xs ${
                      lb.status === 'Perlu revisi'
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    }`}
                  >
                    <span className="font-bold">Umpan Balik Admin: </span>
                    {lb.adminFeedback}
                  </div>
                )}

                {/* Meta chips footer */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EEF2F7] text-[11px]">
                  {lb.sessionId && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F1F5F9] text-[#0F2744] font-mono">
                      <Calendar className="w-3 h-3 text-[#1D4E89]" />
                      {lb.sessionId}
                    </span>
                  )}

                  {lb.sessionId && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EEF4FB] text-[#0F2744] font-semibold cfa-tabular">
                      <Users className="w-3 h-3 text-[#1D4E89]" />
                      {liveMetrics.presentCount + liveMetrics.lateCount}/{liveMetrics.totalCount} hadir
                    </span>
                  )}

                  {liveMetrics.avgRpe !== null && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EEF4FB] text-[#0F2744] font-semibold cfa-tabular">
                      <Activity className="w-3 h-3 text-[#1D4E89]" />
                      RPE {liveMetrics.avgRpe}/10 ({liveMetrics.avgLoad} AU)
                    </span>
                  )}

                  {linkedBoardObjs.map((board) =>
                    board ? (
                      <button
                        key={board.id}
                        type="button"
                        onClick={() =>
                          onNavigateToCoachBoard?.(board.sessionId || lb.sessionId || '')
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white hover:bg-[#EEF4FB] border border-[#C7D8EC] text-[#1D4E89] font-semibold cursor-pointer"
                      >
                        <Presentation className="w-3 h-3" />
                        {board.title}
                      </button>
                    ) : null
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1B30]/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-[#DCE4EE] p-5 space-y-4 shadow-xl">
            <h3 className="font-display font-extrabold text-base text-[#0F2744]">
              Hapus Coach Logbook?
            </h3>
            <p className="text-xs text-[#475D78]">
              Tindakan ini akan menghapus logbook terpilih dari database secara permanen.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-3.5 py-2 rounded-xl border border-[#DCE4EE] text-xs font-bold text-[#334E68] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleDelete(confirmDeleteId)}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Form / Review Modal */}
      <CoachLogbookFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingLogbook(null);
          setPrefillSessionId(null);
        }}
        existingLogbook={editingLogbook}
        initialSessionId={prefillSessionId}
        sessions={sessions}
        boards={coachBoards}
        teams={teams}
        attendanceRecords={attendanceRecords}
        trainingLoads={trainingLoads}
        currentUserId={currentUserId}
        currentUserName={currentUserName}
        isAdmin={isAdmin}
        onSave={saveCoachLogbook}
        onReview={isAdmin ? reviewCoachLogbook : undefined}
        onOpenCoachBoard={
          onNavigateToCoachBoard
            ? (sid) => {
                setIsFormOpen(false);
                onNavigateToCoachBoard(sid || '');
              }
            : undefined
        }
        onOpenSessionDetail={(s) => setDetailSession(s)}
      />

      {/* Session Reference Modal */}
      <SessionReferenceModal
        session={detailSession}
        teams={teams}
        linkedBoardsCount={
          detailSession ? boardCountBySession.get(detailSession.id) || 0 : 0
        }
        onClose={() => setDetailSession(null)}
        onNavigateToSessions={
          onNavigateToSessions
            ? () => {
                setDetailSession(null);
                onNavigateToSessions();
              }
            : undefined
        }
      />
    </div>
  );
};
