import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  Calendar,
  Clock,
  Plus,
  Edit,
  Trash2,
  CalendarCheck,
  Activity,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Filter,
  Presentation,
  ClipboardCheck,
} from 'lucide-react';
import {
  SessionStatus,
  TrainingFocus,
  TrainingSession,
  TrainingSessionCategory,
} from '../types/database.ts';
import { useData } from '../context/DataContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { formatIndonesianDate } from '../utils/formatters.ts';
import { formatUserErrorMessage } from '../utils/errorFormatter.ts';
import { SessionFormModal } from '../components/sessions/SessionFormModal.tsx';
import { ConfirmModal } from '../components/common/ConfirmModal.tsx';
import { NavTab } from '../components/navigation/Sidebar.tsx';
import { countBoardsBySessionId } from '../utils/coachBoardSessionLink.ts';
import { countLogbooksBySessionId } from '../utils/coachLogbook.ts';
import {
  PLAYER_CATEGORIES,
  formatPlayerCategoryLabel,
  getSessionCategoryDisplayMeta,
  resolveCoachScope,
  resolveSessionCategory,
} from '../utils/playerCategories.ts';

interface SessionsViewProps {
  onNavigateToAttendance?: (sessionId: string) => void;
  onNavigateToTrainingLoad?: (sessionId: string) => void;
  onNavigateToCoachBoard?: (sessionId: string) => void;
  onNavigateToLogbook?: (sessionId: string) => void;
}

export const SessionsView: React.FC<SessionsViewProps> = ({
  onNavigateToAttendance,
  onNavigateToTrainingLoad,
  onNavigateToCoachBoard,
  onNavigateToLogbook,
}) => {
  const {
    sessions,
    teams,
    coachBoards,
    coachLogbooks,
    attendanceRecords,
    trainingLoads,
    selectedTeamId,
    setSelectedTeamId,
    deleteSession,
    error,
    refreshData,
  } = useData();

  const {
    canManageSessions,
    canDeleteCoachingRecords,
    isAdmin,
    isCoach,
    currentUser,
    logout,
  } = useAuth();

  const coachScope = resolveCoachScope(currentUser);
  const coachAssignedTeamId = !isAdmin && isCoach ? coachScope.legacyTeamId : null;
  const coachAssignedCategory = !isAdmin && isCoach ? coachScope.category : null;

  const visibleTeams = useMemo(() => {
    if (!coachAssignedTeamId) return teams;
    return teams.filter((t) => t.id === coachAssignedTeamId);
  }, [teams, coachAssignedTeamId]);

  const effectiveTeamFilter = coachAssignedTeamId || selectedTeamId;

  const [categoryFilter, setCategoryFilter] = useState<'all_filter' | TrainingSessionCategory>('all_filter');
  const [statusFilter, setStatusFilter] = useState<'all' | SessionStatus>('all');
  const [focusFilter, setFocusFilter] = useState<string>('all');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [sessionToEdit, setSessionToEdit] = useState<TrainingSession | null>(null);
  const [savedSessionId, setSavedSessionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const filteredSessions = useMemo(() => {
    return sessions
      .filter((s) => {
        if (effectiveTeamFilter !== 'all' && s.teamId !== 'all' && s.teamId !== effectiveTeamFilter) return false;
        if (coachAssignedCategory) {
          const resolved = resolveSessionCategory(s);
          if (resolved?.category !== 'ALL' && resolved?.category !== coachAssignedCategory) return false;
        }
        if (categoryFilter !== 'all_filter') {
          const resolved = resolveSessionCategory(s);
          if (categoryFilter === 'ALL') {
            if (resolved?.category !== 'ALL' && s.teamId !== 'all') return false;
          } else if (resolved?.category !== categoryFilter) {
            return false;
          }
        }
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        if (focusFilter !== 'all' && s.focus !== focusFilter) return false;
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [sessions, effectiveTeamFilter, coachAssignedCategory, categoryFilter, statusFilter, focusFilter]);

  const boardCountsBySession = useMemo(
    () => countBoardsBySessionId(coachBoards),
    [coachBoards]
  );

  const logbookCountsBySession = useMemo(
    () => countLogbooksBySessionId(coachLogbooks),
    [coachLogbooks]
  );

  const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);
  const [isDeletingSession, setIsDeletingSession] = useState(false);

  const handleDelete = (id: string) => {
    setActionError(null);
    setSessionToDelete(id);
  };

  const handleConfirmDeleteSession = async () => {
    if (!sessionToDelete) return;
    setIsDeletingSession(true);
    setActionError(null);
    try {
      await deleteSession(sessionToDelete);
      setSessionToDelete(null);
    } catch (err: any) {
      setActionError(formatUserErrorMessage(err, 'Gagal menghapus sesi latihan.'));
      setSessionToDelete(null);
    } finally {
      setIsDeletingSession(false);
    }
  };

  return (
    <div className="space-y-6">
      {savedSessionId && (
        <div className="p-3 bg-[#EEF4FB] border border-[#C7D8EC] text-[#0F2744] text-xs font-bold rounded-xl flex items-center justify-between gap-2 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#1D4E89] shrink-0" />
            <span>Sesi latihan <strong>{savedSessionId}</strong> berhasil disimpan ke basis data!</span>
          </div>
          <button
            onClick={() => setSavedSessionId(null)}
            className="text-xs text-[#0F2744] hover:underline font-semibold cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {(error || actionError) && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
            <span className="font-medium">{actionError || error}</span>
          </div>
          <div className="flex items-center space-x-2">
            {actionError ? (
              <button
                onClick={() => setActionError(null)}
                className="px-3 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-900 font-bold rounded-lg transition-colors cursor-pointer"
              >
                Tutup
              </button>
            ) : (
              <button
                onClick={() => refreshData()}
                className="px-3 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-900 font-bold rounded-lg transition-colors cursor-pointer"
              >
                Coba Lagi
              </button>
            )}
            {((actionError || error || '').toLowerCase().includes('autentikasi') ||
              (actionError || error || '').toLowerCase().includes('login') ||
              (actionError || error || '').toLowerCase().includes('unauthorized')) && (
              <button
                onClick={() => logout()}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg transition-colors cursor-pointer"
              >
                Login Ulang
              </button>
            )}
          </div>
        </div>
      )}

      {/* Action Bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> Filter Sesi:
          </span>

          <select
            aria-label="Filter kategori kelompok"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'all_filter' | TrainingSessionCategory)
            }
            className="px-3 py-1.5 bg-gray-50 border border-gray-300 rounded-lg text-[#0F2744] font-bold"
          >
            <option value="all_filter">
              {coachAssignedCategory
                ? `Semua (${formatPlayerCategoryLabel(coachAssignedCategory)} & Akademi)`
                : 'Semua Kategori'}
            </option>
            <option value="ALL">Semua Kelompok (Seluruh Akademi)</option>
            {PLAYER_CATEGORIES.filter(
              (cat) => !coachAssignedCategory || cat === coachAssignedCategory
            ).map((cat) => (
              <option key={cat} value={cat}>
                {formatPlayerCategoryLabel(cat)}
              </option>
            ))}
          </select>

          <select
            value={effectiveTeamFilter}
            onChange={(e) => setSelectedTeamId(e.target.value)}
            disabled={Boolean(coachAssignedTeamId || coachAssignedCategory)}
            className="px-3 py-1.5 bg-gray-50 border border-gray-300 rounded-lg text-gray-700 font-semibold disabled:opacity-75 disabled:cursor-not-allowed"
          >
            {!coachAssignedTeamId && <option value="all">Semua Tim</option>}
            {visibleTeams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-1.5 bg-gray-50 border border-gray-300 rounded-lg text-gray-700 font-medium"
          >
            <option value="all">Semua Status</option>
            <option value="completed">Selesai ({sessions.filter((s) => s.status === 'completed').length})</option>
            <option value="scheduled">Terjadwal ({sessions.filter((s) => s.status === 'scheduled').length})</option>
            <option value="cancelled">Dibatalkan ({sessions.filter((s) => s.status === 'cancelled').length})</option>
          </select>

          <select
            value={focusFilter}
            onChange={(e) => setFocusFilter(e.target.value)}
            className="px-3 py-1.5 bg-gray-50 border border-gray-300 rounded-lg text-gray-700 font-medium"
          >
            <option value="all">Semua Fokus Kurikulum</option>
            <option value="Dribbling">Dribbling</option>
            <option value="Passing & Kontrol Bola">Passing & Kontrol</option>
            <option value="Situasi 1v1">Situasi 1v1</option>
            <option value="Small-Sided Games (SSG)">SSG</option>
            <option value="Permainan 7v7">Permainan 7v7</option>
            <option value="Finishing">Finishing</option>
            <option value="Transisi Menyerang & Bertahan">Transisi</option>
          </select>
        </div>

        {canManageSessions && (
          <button
            onClick={() => {
              setSessionToEdit(null);
              setIsFormOpen(true);
            }}
            className="inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-bold text-white bg-[#1D4E89] hover:bg-[#0F2744] rounded-lg transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Sesi Latihan</span>
          </button>
        )}
      </div>

      {/* Sessions List */}
      {filteredSessions.length > 0 ? (
        <div className="space-y-3">
          {filteredSessions.map((session) => {
            const team = teams.find((t) => t.id === session.teamId);
            const catMeta = getSessionCategoryDisplayMeta(session, team?.name);
            const sessionAtts = attendanceRecords.filter((a) => a.sessionId === session.id);
            const presentCount = sessionAtts.filter((a) => a.status === 'present' || a.status === 'late').length;
            const excusedOrSickCount = sessionAtts.filter((a) => a.status === 'excused' || a.status === 'sick').length;
            const absentCount = sessionAtts.filter((a) => a.status === 'absent').length;
            const sessionLoads = trainingLoads.filter((tl) => tl.sessionId === session.id && tl.trainingLoad !== null);

            return (
              <div
                key={session.id}
                className="bg-white rounded-xl border border-gray-200 p-4 sm:p-5 shadow-2xs hover:border-[#C7D8EC] transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                {/* Left: Info */}
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#0F2744] bg-[#EEF4FB] px-2 py-0.5 rounded border border-[#C7D8EC]">
                      {session.id}
                    </span>
                    <span
                      title={`ID Referensi: ${catMeta.categoryId}`}
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wider border ${catMeta.badgeBg} ${catMeta.badgeText} ${catMeta.badgeBorder}`}
                    >
                      {catMeta.shortLabel}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        session.status === 'completed'
                          ? 'bg-[#EEF4FB] text-[#0F2744]'
                          : session.status === 'scheduled'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {session.status === 'completed' ? 'Selesai' : session.status === 'scheduled' ? 'Terjadwal' : 'Dibatalkan'}
                    </span>
                    <span className="text-xs text-gray-500 font-medium">
                      {catMeta.category === 'LEGACY'
                        ? (session.teamId === 'all' ? 'Semua Tim Akademi' : (team?.name || session.teamId))
                        : catMeta.birthYearLabel}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-gray-900">
                      {session.focus}
                    </h3>
                    <p className="text-xs text-gray-600 line-clamp-1 mt-0.5">
                      {session.objective}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                    <span className="flex items-center gap-1 font-medium text-gray-700">
                      <Calendar className="w-3.5 h-3.5 text-[#1D4E89]" />
                      {formatIndonesianDate(session.date, 'full')}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-gray-400" />
                      {session.time} ({session.actualDurationMinutes}m aktual)
                    </span>
                    <span>Lokasi: <strong className="text-gray-700">{session.location || 'Lapangan Utama Castindo'}</strong></span>
                    <span>Pelatih: <strong className="text-gray-700">{session.coachName}</strong></span>
                    <span>Alat: <strong className="text-gray-700">{session.equipment}</strong></span>
                  </div>

                  {session.drillDescription && (
                    <div className="p-2.5 bg-gray-50 rounded-lg text-[11px] text-gray-600 font-mono">
                      {session.drillDescription}
                    </div>
                  )}
                </div>

                {/* Right: Quick Attendance & Load Action Buttons */}
                <div className="flex flex-col sm:flex-row md:flex-col items-end justify-between gap-3 border-t md:border-t-0 pt-3 md:pt-0 border-gray-100">
                  <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-xs cfa-tabular">
                    <span className="text-gray-500 text-[11px]">
                      Presensi:{' '}
                      <strong className="text-[#0F2744] font-bold">
                        {presentCount} Hadir
                      </strong>
                      {excusedOrSickCount > 0 && (
                        <span className="text-[#1D4E89] font-semibold"> · {excusedOrSickCount} I/S</span>
                      )}
                      {absentCount > 0 && (
                        <span className="text-rose-700 font-semibold"> · {absentCount} Absen</span>
                      )}
                    </span>
                    <span className="text-gray-300">•</span>
                    <span className="text-gray-500 text-[11px]">
                      Load:{' '}
                      <strong className="text-amber-800 font-bold">
                        {sessionLoads.length} Terisi
                      </strong>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {onNavigateToAttendance && (
                      <button
                        onClick={() => onNavigateToAttendance(session.id)}
                        className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-[#EEF4FB] hover:bg-[#EEF4FB] text-[#0F2744] rounded-lg text-xs font-bold border border-[#C7D8EC] transition-colors"
                      >
                        <CalendarCheck className="w-3.5 h-3.5 text-[#1D4E89]" />
                        <span>Presensi</span>
                      </button>
                    )}

                    {onNavigateToTrainingLoad && (
                      <button
                        onClick={() => onNavigateToTrainingLoad(session.id)}
                        className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 rounded-lg text-xs font-bold border border-amber-200 transition-colors"
                      >
                        <Activity className="w-3.5 h-3.5 text-amber-700" />
                        <span>RPE Load</span>
                      </button>
                    )}

                    {onNavigateToCoachBoard && (
                      <button
                        onClick={() => onNavigateToCoachBoard(session.id)}
                        className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-[#0F2744] hover:bg-[#1D4E89] text-white rounded-lg text-xs font-bold border border-[#0F2744] transition-colors cursor-pointer"
                        title="Buka modul Coach Board untuk sesi latihan ini"
                      >
                        <Presentation className="w-3.5 h-3.5 text-[#7DD3FC]" />
                        <span>
                          Coach Board
                          {(boardCountsBySession.get(session.id) || 0) > 0
                            ? ` (${boardCountsBySession.get(session.id)})`
                            : ''}
                        </span>
                      </button>
                    )}

                    {onNavigateToLogbook && (
                      <button
                        onClick={() => onNavigateToLogbook(session.id)}
                        className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 rounded-lg text-xs font-bold border border-emerald-200 transition-colors cursor-pointer"
                        title="Buka atau tulis Coach Logbook untuk sesi latihan ini"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5 text-emerald-700" />
                        <span>
                          Logbook
                          {(logbookCountsBySession.get(session.id) || 0) > 0
                            ? ` (${logbookCountsBySession.get(session.id)})`
                            : ''}
                        </span>
                      </button>
                    )}

                    {canManageSessions && (
                      <>
                        <button
                          onClick={() => {
                            setSessionToEdit(session);
                            setIsFormOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-blue-700 hover:bg-blue-50 border border-transparent hover:border-blue-200"
                          title="Edit Sesi"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        {canDeleteCoachingRecords && (
                          <button
                            onClick={() => handleDelete(session.id)}
                            className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200"
                            title="Hapus Sesi"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-12 bg-white rounded-xl border border-gray-200 text-center shadow-2xs">
          <ClipboardList className="w-12 h-12 mx-auto text-gray-300 mb-2" />
          <h3 className="text-base font-bold text-gray-800">Tidak ada sesi latihan</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-4">
            Belum ada sesi latihan yang dibuat sesuai filter terpilih.
          </p>
          {canManageSessions && (
            <button
              onClick={() => {
                setSessionToEdit(null);
                setIsFormOpen(true);
              }}
              className="inline-flex items-center space-x-1.5 px-4 py-2 bg-[#1D4E89] text-white rounded-lg text-xs font-bold hover:bg-[#0F2744]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Buat Sesi Latihan Baru</span>
            </button>
          )}
        </div>
      )}

      {/* Modal */}
      <SessionFormModal
        isOpen={isFormOpen}
        sessionToEdit={sessionToEdit}
        onClose={() => {
          setIsFormOpen(false);
          setSessionToEdit(null);
        }}
        onSaved={(saved) => {
          setSavedSessionId(saved.id);
        }}
      />

      <ConfirmModal
        isOpen={Boolean(sessionToDelete)}
        title="Hapus Sesi Latihan?"
        message={
          <div className="space-y-2">
            <p>
              Apakah Anda yakin ingin menghapus sesi latihan <code className="bg-gray-100 px-1 py-0.5 rounded text-rose-700 font-bold">{sessionToDelete}</code>?
            </p>
            <p className="text-gray-500 text-[11px]">
              Catatan presensi kehadiran dan beban latihan (RPE) yang telah diinput untuk sesi ini juga akan dibersihkan.
            </p>
          </div>
        }
        confirmText="Ya, Hapus Sesi"
        variant="danger"
        isLoading={isDeletingSession}
        onConfirm={handleConfirmDeleteSession}
        onClose={() => setSessionToDelete(null)}
      />
    </div>
  );
};
