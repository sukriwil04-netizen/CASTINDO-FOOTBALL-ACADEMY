import React, { useMemo, useState } from 'react';
import {
  Trophy,
  Plus,
  Calendar,
  Clock,
  MapPin,
  Edit3,
  Trash2,
  X,
  Save,
  Award,
  Bell,
} from 'lucide-react';
import {
  AcademyEvent,
  AcademyEventCategory,
  MatchRecord,
} from '../types/database.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useData } from '../context/DataContext.tsx';
import { formatIndonesianDate } from '../utils/formatters.ts';
import { formatUserErrorMessage } from '../utils/errorFormatter.ts';
import { getWibNowParts } from '../utils/academyAnalytics.ts';
import { ConfirmModal } from '../components/common/ConfirmModal.tsx';

const EVENT_CATEGORY_LABELS: Record<AcademyEventCategory, string> = {
  match: 'Pertandingan / Uji Tanding',
  tournament: 'Turnamen Resmi',
  festival: 'Festival Usia Dini',
  coaching_clinic: 'Coaching Clinic',
  meeting: 'Rapat & Evaluasi Wali',
  testing: 'Tes Fisik & Seleksi',
  other: 'Agenda Lainnya',
};

export const EventManagementView: React.FC = () => {
  const { isAdmin, isCoach, currentUser, canManageSessions } = useAuth();
  const {
    matches,
    academyEvents,
    teams,
    selectedTeamId,
    saveMatch,
    deleteMatch,
    saveAcademyEvent,
    deleteAcademyEvent,
  } = useData();

  const coachScopedTeamId =
    !isAdmin &&
    isCoach &&
    currentUser?.assignedTeamId?.trim() &&
    currentUser.assignedTeamId.trim() !== 'all'
      ? currentUser.assignedTeamId.trim()
      : null;

  const visibleTeams = useMemo(
    () =>
      teams.filter((t) => t.active !== false && (!coachScopedTeamId || t.id === coachScopedTeamId)),
    [teams, coachScopedTeamId]
  );

  const [subTab, setSubTab] = useState<'matches' | 'events'>('matches');
  const [teamFilter, setTeamFilter] = useState<string>(coachScopedTeamId || selectedTeamId || 'all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'scheduled' | 'completed' | 'cancelled'>('all');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const todayIso = useMemo(() => getWibNowParts().dateIso, []);

  // ==========================================
  // MATCHES DATA & MODAL STATE
  // ==========================================
  const filteredMatches = useMemo(() => {
    const scope = coachScopedTeamId || teamFilter;
    return (matches || [])
      .filter((m) => {
        if (!m) return false;
        if (scope !== 'all' && m.teamId !== scope) return false;
        if (statusFilter !== 'all' && statusFilter !== 'cancelled' && m.status !== statusFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [matches, coachScopedTeamId, teamFilter, statusFilter]);

  const matchStatsSummary = useMemo(() => {
    const completed = filteredMatches.filter((m) => m.status === 'completed');
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let goalsFor = 0;
    let goalsAgainst = 0;
    completed.forEach((m) => {
      goalsFor += Number(m.homeScore) || 0;
      goalsAgainst += Number(m.awayScore) || 0;
      if (m.homeScore > m.awayScore) wins++;
      else if (m.homeScore === m.awayScore) draws++;
      else losses++;
    });
    return {
      total: filteredMatches.length,
      completedCount: completed.length,
      wins,
      draws,
      losses,
      goalsFor,
      goalsAgainst,
    };
  }, [filteredMatches]);

  const [isMatchModalOpen, setIsMatchModalOpen] = useState(false);
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [matchForm, setMatchForm] = useState({
    date: todayIso,
    time: '08:30 WIB',
    teamId: coachScopedTeamId || visibleTeams[0]?.id || 'team-b',
    opponentName: '',
    venue: 'Lapangan Utama Castindo',
    format: '7v7',
    competitionName: 'Uji Tanding Resmi Akademi',
    status: 'scheduled' as 'scheduled' | 'completed',
    homeScore: 0,
    awayScore: 0,
    shotsOnTarget: 0,
    possession: 50,
    corners: 0,
    saves: 0,
    scorersText: '',
    mvpPlayerName: '',
    coachNotes: '',
  });
  const [isSavingMatch, setIsSavingMatch] = useState(false);
  const [deleteMatchTargetId, setDeleteMatchTargetId] = useState<string | null>(null);

  const openNewMatchModal = () => {
    setEditingMatchId(null);
    setMatchForm({
      date: todayIso,
      time: '08:30 WIB',
      teamId: coachScopedTeamId || visibleTeams[0]?.id || 'team-b',
      opponentName: '',
      venue: 'Lapangan Utama Castindo',
      format: '7v7',
      competitionName: 'Uji Tanding Resmi Akademi',
      status: 'scheduled',
      homeScore: 0,
      awayScore: 0,
      shotsOnTarget: 0,
      possession: 50,
      corners: 0,
      saves: 0,
      scorersText: '',
      mvpPlayerName: '',
      coachNotes: '',
    });
    setIsMatchModalOpen(true);
  };

  const openEditMatchModal = (m: MatchRecord) => {
    setEditingMatchId(m.id);
    setMatchForm({
      date: m.date,
      time: m.time,
      teamId: m.teamId,
      opponentName: m.opponentName,
      venue: m.venue,
      format: m.format || '7v7',
      competitionName: m.competitionName || '',
      status: m.status,
      homeScore: m.homeScore || 0,
      awayScore: m.awayScore || 0,
      shotsOnTarget: m.teamStats?.shotsOnTarget || 0,
      possession: m.teamStats?.possession ?? 50,
      corners: m.teamStats?.corners || 0,
      saves: m.teamStats?.saves || 0,
      scorersText: (m.scorers || []).join(', '),
      mvpPlayerName: m.mvpPlayerName || '',
      coachNotes: m.coachNotes || '',
    });
    setIsMatchModalOpen(true);
  };

  const handleSaveMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchForm.opponentName.trim()) return;
    setIsSavingMatch(true);
    setFeedback(null);
    try {
      const scorers = matchForm.scorersText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await saveMatch(
        {
          date: matchForm.date,
          time: matchForm.time.trim() || '08:30 WIB',
          teamId: coachScopedTeamId || matchForm.teamId,
          opponentName: matchForm.opponentName.trim(),
          venue: matchForm.venue.trim() || 'Lapangan Utama Castindo',
          format: matchForm.format.trim() || '7v7',
          competitionName: matchForm.competitionName.trim() || 'Laga Uji Tanding',
          status: matchForm.status,
          homeScore: Number(matchForm.homeScore) || 0,
          awayScore: Number(matchForm.awayScore) || 0,
          scorers,
          teamStats: {
            shotsOnTarget: Number(matchForm.shotsOnTarget) || 0,
            possession: Math.min(100, Math.max(0, Number(matchForm.possession) || 50)),
            corners: Number(matchForm.corners) || 0,
            saves: Number(matchForm.saves) || 0,
          },
          mvpPlayerName: matchForm.mvpPlayerName.trim(),
          coachNotes: matchForm.coachNotes.trim(),
        },
        editingMatchId || undefined
      );
      setIsMatchModalOpen(false);
      setFeedback({
        type: 'ok',
        msg: `Data pertandingan vs ${matchForm.opponentName.trim()} berhasil disimpan.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: formatUserErrorMessage(err, 'Gagal menyimpan data pertandingan.'),
      });
    } finally {
      setIsSavingMatch(false);
    }
  };

  const handleConfirmDeleteMatch = async () => {
    if (!deleteMatchTargetId) return;
    try {
      await deleteMatch(deleteMatchTargetId);
      setFeedback({ type: 'ok', msg: 'Data pertandingan berhasil dihapus.' });
    } catch (err) {
      setFeedback({ type: 'err', msg: formatUserErrorMessage(err, 'Gagal menghapus pertandingan.') });
    } finally {
      setDeleteMatchTargetId(null);
    }
  };

  // ==========================================
  // ACADEMY EVENTS DATA & MODAL STATE
  // ==========================================
  const filteredEvents = useMemo(() => {
    const scope = coachScopedTeamId || teamFilter;
    return (academyEvents || [])
      .filter((ev) => {
        if (!ev) return false;
        if (scope !== 'all' && ev.teamId !== 'all' && ev.teamId !== scope) return false;
        if (statusFilter !== 'all' && ev.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [academyEvents, coachScopedTeamId, teamFilter, statusFilter]);

  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventForm, setEventForm] = useState({
    title: '',
    category: 'tournament' as AcademyEventCategory,
    date: todayIso,
    time: '08:00 - 11:00 WIB',
    location: 'Lapangan Utama Castindo',
    teamId: coachScopedTeamId || 'all',
    opponentName: '',
    status: 'scheduled' as 'scheduled' | 'completed' | 'cancelled',
    resultSummary: '',
    evaluationNotes: '',
    reminderEnabled: true,
  });
  const [isSavingEvent, setIsSavingEvent] = useState(false);
  const [deleteEventTargetId, setDeleteEventTargetId] = useState<string | null>(null);

  const openNewEventModal = () => {
    setEditingEventId(null);
    setEventForm({
      title: '',
      category: 'tournament',
      date: todayIso,
      time: '08:00 - 11:00 WIB',
      location: 'Lapangan Utama Castindo',
      teamId: coachScopedTeamId || 'all',
      opponentName: '',
      status: 'scheduled',
      resultSummary: '',
      evaluationNotes: '',
      reminderEnabled: true,
    });
    setIsEventModalOpen(true);
  };

  const openEditEventModal = (ev: AcademyEvent) => {
    setEditingEventId(ev.id);
    setEventForm({
      title: ev.title,
      category: ev.category,
      date: ev.date,
      time: ev.time,
      location: ev.location,
      teamId: ev.teamId,
      opponentName: ev.opponentName || '',
      status: ev.status,
      resultSummary: ev.resultSummary || '',
      evaluationNotes: ev.evaluationNotes || '',
      reminderEnabled: ev.reminderEnabled !== false,
    });
    setIsEventModalOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventForm.title.trim()) return;
    setIsSavingEvent(true);
    setFeedback(null);
    try {
      await saveAcademyEvent(
        {
          title: eventForm.title.trim(),
          category: eventForm.category,
          date: eventForm.date,
          time: eventForm.time.trim() || '08:00 WIB',
          location: eventForm.location.trim() || 'Akademi Castindo',
          teamId: coachScopedTeamId || eventForm.teamId,
          opponentName: eventForm.opponentName.trim(),
          status: eventForm.status,
          resultSummary: eventForm.resultSummary.trim(),
          evaluationNotes: eventForm.evaluationNotes.trim(),
          reminderEnabled: eventForm.reminderEnabled,
          createdBy: currentUser?.name || currentUser?.id || 'Staf Pelatih',
        },
        editingEventId || undefined
      );
      setIsEventModalOpen(false);
      setFeedback({
        type: 'ok',
        msg: `Agenda "${eventForm.title.trim()}" berhasil disimpan ke Kalender Akademi.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: formatUserErrorMessage(err, 'Gagal menyimpan agenda akademi.'),
      });
    } finally {
      setIsSavingEvent(false);
    }
  };

  const handleConfirmDeleteEvent = async () => {
    if (!deleteEventTargetId) return;
    try {
      await deleteAcademyEvent(deleteEventTargetId);
      setFeedback({ type: 'ok', msg: 'Agenda akademi berhasil dihapus.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: formatUserErrorMessage(err, 'Gagal menghapus agenda akademi.'),
      });
    } finally {
      setDeleteEventTargetId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar & Sub-tab Switcher */}
      <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl">
            <button
              type="button"
              onClick={() => setSubTab('matches')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === 'matches'
                  ? 'bg-[#0F2744] text-white'
                  : 'text-[#475D78] hover:text-[#0F2744]'
              }`}
            >
              Pertandingan & Statistik ({filteredMatches.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('events')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === 'events'
                  ? 'bg-[#0F2744] text-white'
                  : 'text-[#475D78] hover:text-[#0F2744]'
              }`}
            >
              Agenda & Riwayat Event ({filteredEvents.length})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={coachScopedTeamId || teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            disabled={Boolean(coachScopedTeamId)}
            className="px-3 py-2 text-xs font-semibold bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744]"
          >
            {!coachScopedTeamId && <option value="all">Semua Kelompok Tim</option>}
            {visibleTeams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 text-xs font-semibold bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744]"
          >
            <option value="all">Semua Status</option>
            <option value="scheduled">Terjadwal</option>
            <option value="completed">Selesai</option>
            {subTab === 'events' && <option value="cancelled">Dibatalkan</option>}
          </select>

          {canManageSessions && (
            <button
              type="button"
              onClick={subTab === 'matches' ? openNewMatchModal : openNewEventModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{subTab === 'matches' ? 'Catat Pertandingan' : 'Tambah Event Akademi'}</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#EEF4FB] border-[#C7D8EC] text-[#0F2744]'
              : 'bg-rose-50 border-rose-200 text-rose-950'
          }`}
        >
          <span>{feedback.msg}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* ====================================================== */}
      {/* TAB 1: MATCHES, STATS & EVALUATIONS                    */}
      {/* ====================================================== */}
      {subTab === 'matches' && (
        <div className="space-y-5">
          {/* Match Summary KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
              <div className="text-[11px] font-bold uppercase text-[#475D78]">Total Laga</div>
              <div className="font-display text-2xl font-extrabold text-[#0F2744] cfa-tabular mt-1">
                {matchStatsSummary.total}
              </div>
              <div className="text-[11px] text-[#475D78] cfa-tabular">
                {matchStatsSummary.completedCount} selesai dimainkan
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
              <div className="text-[11px] font-bold uppercase text-[#475D78]">
                Rekor Menang / Seri / Kalah
              </div>
              <div className="font-display text-2xl font-extrabold text-[#0F2744] cfa-tabular mt-1">
                {matchStatsSummary.wins}M · {matchStatsSummary.draws}S · {matchStatsSummary.losses}K
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
              <div className="text-[11px] font-bold uppercase text-[#475D78]">Gol CFA Dicetak</div>
              <div className="font-display text-2xl font-extrabold text-[#1D4E89] cfa-tabular mt-1">
                {matchStatsSummary.goalsFor}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
              <div className="text-[11px] font-bold uppercase text-[#475D78]">Kebobolan</div>
              <div className="font-display text-2xl font-extrabold text-[#1D4E89] cfa-tabular mt-1">
                {matchStatsSummary.goalsAgainst}
              </div>
            </div>
          </div>

          {filteredMatches.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredMatches.map((m) => {
                const teamObj = teams.find((t) => t.id === m.teamId);
                const isCompleted = m.status === 'completed';
                const outcomeLabel = !isCompleted
                  ? 'Terjadwal'
                  : m.homeScore > m.awayScore
                  ? 'Menang'
                  : m.homeScore === m.awayScore
                  ? 'Seri'
                  : 'Kalah';
                const outcomeColor = !isCompleted
                  ? 'text-[#1D4E89]'
                  : m.homeScore > m.awayScore
                  ? 'text-[#1D4E89]'
                  : m.homeScore === m.awayScore
                  ? 'text-[#1D4E89]'
                  : 'text-rose-700';

                return (
                  <div
                    key={m.id}
                    className="bg-white rounded-2xl border border-[#DCE4EE] p-5 space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2 text-xs">
                        <div className="text-[#475D78]">
                          <span className="font-bold text-[#1D4E89]">
                            {teamObj?.name || m.teamId}
                          </span>{' '}
                          · {m.format} · {m.competitionName}
                        </div>
                        <span className={`font-bold shrink-0 ${outcomeColor}`}>
                          {outcomeLabel}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE]">
                        <div>
                          <div className="font-display text-base font-extrabold text-[#0F2744]">
                            Castindo vs {m.opponentName}
                          </div>
                          <div className="text-xs text-[#475D78] mt-0.5 flex flex-wrap items-center gap-2 cfa-tabular">
                            <span>{formatIndonesianDate(m.date, 'full')}</span>
                            <span>·</span>
                            <span>{m.time}</span>
                            <span>·</span>
                            <span>{m.venue}</span>
                          </div>
                        </div>
                        <div className="px-3.5 py-2 rounded-xl bg-[#0F2744] text-white font-mono text-lg font-extrabold cfa-tabular shrink-0">
                          {isCompleted ? `${m.homeScore} - ${m.awayScore}` : 'VS'}
                        </div>
                      </div>

                      {m.teamStats && (
                        <div className="grid grid-cols-4 gap-2 text-center text-xs bg-[#F5F7FA] rounded-xl p-2.5 border border-[#DCE4EE] cfa-tabular">
                          <div>
                            <div className="text-[10px] text-[#475D78]">Shots On Target</div>
                            <div className="font-bold text-[#0F2744]">{m.teamStats.shotsOnTarget}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-[#475D78]">Possession</div>
                            <div className="font-bold text-[#0F2744]">{m.teamStats.possession}%</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-[#475D78]">Corners</div>
                            <div className="font-bold text-[#0F2744]">{m.teamStats.corners}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-[#475D78]">Saves</div>
                            <div className="font-bold text-[#0F2744]">{m.teamStats.saves}</div>
                          </div>
                        </div>
                      )}

                      {(m.scorers?.length || m.mvpPlayerName) && (
                        <div className="text-xs text-[#475D78] space-y-1">
                          {m.scorers && m.scorers.length > 0 && (
                            <div>
                              <strong className="text-[#0F2744]">Pencetak Gol:</strong>{' '}
                              {m.scorers.join(', ')}
                            </div>
                          )}
                          {m.mvpPlayerName && (
                            <div className="flex items-center gap-1.5">
                              <Award className="w-3.5 h-3.5 text-[#1D4E89]" />
                              <span>
                                <strong className="text-[#0F2744]">MVP Laga:</strong>{' '}
                                {m.mvpPlayerName}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {m.coachNotes && (
                        <div className="p-3 rounded-xl bg-[#EEF4FB]/60 border border-[#C7D8EC] text-xs text-[#0F2744]">
                          <strong className="block text-[11px] uppercase tracking-wider text-[#1D4E89] mb-0.5">
                            Catatan Evaluasi Pertandingan
                          </strong>
                          <p className="text-[#475D78] leading-relaxed">{m.coachNotes}</p>
                        </div>
                      )}
                    </div>

                    {canManageSessions && (
                      <div className="pt-3 border-t border-[#DCE4EE] flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditMatchModal(m)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F5F7FA] hover:bg-[#EEF4FB] text-xs font-bold text-[#0F2744] border border-[#DCE4EE] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#1D4E89]" />
                          <span>Edit & Input Skor</span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setDeleteMatchTargetId(m.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 border border-rose-200 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-12 text-center space-y-2">
              <Trophy className="w-10 h-10 mx-auto text-[#A6BED8]" />
              <p className="text-sm font-bold text-[#0F2744]">Belum ada pertandingan tercatat</p>
              <p className="text-xs text-[#475D78]">
                Catat jadwal pertandingan resmi atau uji tanding untuk melacak skor, statistik,
                dan evaluasi pasca-laga.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ====================================================== */}
      {/* TAB 2: ACADEMY EVENTS & HISTORY                        */}
      {/* ====================================================== */}
      {subTab === 'events' && (
        <div className="space-y-4">
          {filteredEvents.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredEvents.map((ev) => {
                const teamLabel =
                  ev.teamId === 'all'
                    ? 'Seluruh Akademi'
                    : teams.find((t) => t.id === ev.teamId)?.name || ev.teamId;
                const statusColor =
                  ev.status === 'completed'
                    ? 'text-[#1D4E89]'
                    : ev.status === 'cancelled'
                    ? 'text-rose-700'
                    : 'text-[#1D4E89]';
                const statusLabel =
                  ev.status === 'completed'
                    ? 'Selesai'
                    : ev.status === 'cancelled'
                    ? 'Dibatalkan'
                    : 'Terjadwal';

                return (
                  <div
                    key={ev.id}
                    className="bg-white rounded-2xl border border-[#DCE4EE] p-5 flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#1D4E89]">
                          {EVENT_CATEGORY_LABELS[ev.category] || ev.category} · {teamLabel}
                        </span>
                        <span className={`font-bold ${statusColor}`}>{statusLabel}</span>
                      </div>

                      <h3 className="font-display text-base font-extrabold text-[#0F2744]">
                        {ev.title}
                      </h3>

                      <div className="space-y-1 text-xs text-[#475D78] cfa-tabular">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-[#1D4E89]" />
                          <span>{formatIndonesianDate(ev.date, 'full')}</span>
                          <span>·</span>
                          <Clock className="w-3.5 h-3.5 text-[#1D4E89]" />
                          <span>{ev.time}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-[#1D4E89]" />
                          <span>{ev.location}</span>
                        </div>
                        {ev.opponentName && (
                          <div>
                            Lawan / Mitra: <strong className="text-[#0F2744]">{ev.opponentName}</strong>
                          </div>
                        )}
                      </div>

                      {ev.resultSummary && (
                        <div className="p-2.5 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] text-xs text-[#0F2744]">
                          <strong>Ringkasan Hasil:</strong> {ev.resultSummary}
                        </div>
                      )}

                      {ev.evaluationNotes && (
                        <div className="text-xs text-[#475D78]">
                          <strong className="text-[#0F2744]">Catatan Evaluasi:</strong>{' '}
                          {ev.evaluationNotes}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#DCE4EE] flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#475D78]">
                        <Bell className="w-3 h-3 text-[#1D4E89]" />
                        {ev.reminderEnabled ? 'Pengingat Aktif' : 'Tanpa Pengingat'}
                      </span>

                      {canManageSessions && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditEventModal(ev)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F5F7FA] hover:bg-[#EEF4FB] font-bold text-[#0F2744] border border-[#DCE4EE] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#1D4E89]" />
                            <span>Edit</span>
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleteEventTargetId(ev.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 font-bold text-rose-700 border border-rose-200 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-12 text-center space-y-2">
              <Calendar className="w-10 h-10 mx-auto text-[#A6BED8]" />
              <p className="text-sm font-bold text-[#0F2744]">Belum ada agenda event akademi</p>
              <p className="text-xs text-[#475D78]">
                Tambahkan jadwal turnamen, festival sepak bola anak, coaching clinic, atau rapat wali
                murid agar muncul otomatis di Kalender Akademi.
              </p>
            </div>
          )}
        </div>
      )}

      {/* MATCH FORM MODAL */}
      {isMatchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#DCE4EE] w-full max-w-2xl overflow-hidden my-6">
            <div className="px-6 py-4 bg-[#0F2744] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold">
                {editingMatchId ? 'Edit Data & Evaluasi Pertandingan' : 'Catat Pertandingan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsMatchModalOpen(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMatch} className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Tanggal Laga</label>
                  <input
                    type="date"
                    required
                    value={matchForm.date}
                    onChange={(e) => setMatchForm({ ...matchForm, date: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Jam Kick-Off (WIB)</label>
                  <input
                    type="text"
                    required
                    value={matchForm.time}
                    onChange={(e) => setMatchForm({ ...matchForm, time: e.target.value })}
                    placeholder="08:30 WIB"
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Tim Castindo</label>
                  <select
                    value={coachScopedTeamId || matchForm.teamId}
                    onChange={(e) => setMatchForm({ ...matchForm, teamId: e.target.value })}
                    disabled={Boolean(coachScopedTeamId)}
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  >
                    {visibleTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Nama Tim Lawan *</label>
                  <input
                    type="text"
                    required
                    value={matchForm.opponentName}
                    onChange={(e) => setMatchForm({ ...matchForm, opponentName: e.target.value })}
                    placeholder="Contoh: SSB Garuda Muda U-10"
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Lokasi / Lapangan</label>
                  <input
                    type="text"
                    value={matchForm.venue}
                    onChange={(e) => setMatchForm({ ...matchForm, venue: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">
                    Format & Ajang Kompetisi
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={matchForm.format}
                      onChange={(e) => setMatchForm({ ...matchForm, format: e.target.value })}
                      placeholder="7v7"
                      className="w-20 px-3 py-2 border border-[#DCE4EE] rounded-xl"
                    />
                    <input
                      type="text"
                      value={matchForm.competitionName}
                      onChange={(e) =>
                        setMatchForm({ ...matchForm, competitionName: e.target.value })
                      }
                      placeholder="Nama ajang..."
                      className="flex-1 px-3 py-2 border border-[#DCE4EE] rounded-xl"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#DCE4EE]">
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Status Laga</label>
                  <select
                    value={matchForm.status}
                    onChange={(e) =>
                      setMatchForm({
                        ...matchForm,
                        status: e.target.value as 'scheduled' | 'completed',
                      })
                    }
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  >
                    <option value="scheduled">Terjadwal</option>
                    <option value="completed">Selesai</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Skor Castindo</label>
                  <input
                    type="number"
                    min={0}
                    value={matchForm.homeScore}
                    onChange={(e) =>
                      setMatchForm({ ...matchForm, homeScore: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Skor Lawan</label>
                  <input
                    type="number"
                    min={0}
                    value={matchForm.awayScore}
                    onChange={(e) =>
                      setMatchForm({ ...matchForm, awayScore: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-[#475D78] mb-1">Shots On Target</label>
                  <input
                    type="number"
                    min={0}
                    value={matchForm.shotsOnTarget}
                    onChange={(e) =>
                      setMatchForm({ ...matchForm, shotsOnTarget: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#475D78] mb-1">Penguasaan (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={matchForm.possession}
                    onChange={(e) =>
                      setMatchForm({ ...matchForm, possession: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#475D78] mb-1">Sepak Pojok</label>
                  <input
                    type="number"
                    min={0}
                    value={matchForm.corners}
                    onChange={(e) =>
                      setMatchForm({ ...matchForm, corners: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#475D78] mb-1">Penyelamatan</label>
                  <input
                    type="number"
                    min={0}
                    value={matchForm.saves}
                    onChange={(e) => setMatchForm({ ...matchForm, saves: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">
                    Pencetak Gol (pisahkan koma)
                  </label>
                  <input
                    type="text"
                    value={matchForm.scorersText}
                    onChange={(e) => setMatchForm({ ...matchForm, scorersText: e.target.value })}
                    placeholder="Contoh: Rafa (12'), Arka (24')"
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">MVP Pertandingan</label>
                  <input
                    type="text"
                    value={matchForm.mvpPlayerName}
                    onChange={(e) => setMatchForm({ ...matchForm, mvpPlayerName: e.target.value })}
                    placeholder="Nama pemain terbaik..."
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#0F2744] mb-1">
                  Catatan Evaluasi Taktik & Performa Tim
                </label>
                <textarea
                  rows={3}
                  value={matchForm.coachNotes}
                  onChange={(e) => setMatchForm({ ...matchForm, coachNotes: e.target.value })}
                  placeholder="Kekuatan, aspek perbaikan transisi, serta rencana latihan berikutnya..."
                  className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE4EE]">
                <button
                  type="button"
                  onClick={() => setIsMatchModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#DCE4EE] font-bold text-[#475D78] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingMatch}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingMatch ? 'Menyimpan...' : 'Simpan Pertandingan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ACADEMY EVENT FORM MODAL */}
      {isEventModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#DCE4EE] w-full max-w-xl overflow-hidden my-6">
            <div className="px-6 py-4 bg-[#0F2744] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold">
                {editingEventId ? 'Edit Agenda Event Akademi' : 'Tambah Agenda Event Akademi'}
              </h3>
              <button
                type="button"
                onClick={() => setIsEventModalOpen(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#0F2744] mb-1">Judul Kegiatan *</label>
                <input
                  type="text"
                  required
                  value={eventForm.title}
                  onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                  placeholder="Contoh: Turnamen Festival Usia Dini Piala Walikota"
                  className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Kategori Event</label>
                  <select
                    value={eventForm.category}
                    onChange={(e) =>
                      setEventForm({
                        ...eventForm,
                        category: e.target.value as AcademyEventCategory,
                      })
                    }
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  >
                    {Object.entries(EVENT_CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Kelompok Tim</label>
                  <select
                    value={coachScopedTeamId || eventForm.teamId}
                    onChange={(e) => setEventForm({ ...eventForm, teamId: e.target.value })}
                    disabled={Boolean(coachScopedTeamId)}
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  >
                    {!coachScopedTeamId && <option value="all">Seluruh Akademi</option>}
                    {visibleTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={eventForm.date}
                    onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Jam Kegiatan (WIB)</label>
                  <input
                    type="text"
                    required
                    value={eventForm.time}
                    onChange={(e) => setEventForm({ ...eventForm, time: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Lokasi</label>
                  <input
                    type="text"
                    required
                    value={eventForm.location}
                    onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Status</label>
                  <select
                    value={eventForm.status}
                    onChange={(e) =>
                      setEventForm({
                        ...eventForm,
                        status: e.target.value as 'scheduled' | 'completed' | 'cancelled',
                      })
                    }
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  >
                    <option value="scheduled">Terjadwal</option>
                    <option value="completed">Selesai</option>
                    <option value="cancelled">Dibatalkan</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#0F2744] mb-1">
                  Lawan / Instansi Mitra (Opsional)
                </label>
                <input
                  type="text"
                  value={eventForm.opponentName}
                  onChange={(e) => setEventForm({ ...eventForm, opponentName: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                />
              </div>

              <div>
                <label className="block font-bold text-[#0F2744] mb-1">Ringkasan Hasil</label>
                <input
                  type="text"
                  value={eventForm.resultSummary}
                  onChange={(e) => setEventForm({ ...eventForm, resultSummary: e.target.value })}
                  placeholder="Contoh: Juara 2 Grup A / 24 peserta coaching clinic"
                  className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                />
              </div>

              <div>
                <label className="block font-bold text-[#0F2744] mb-1">Catatan Evaluasi</label>
                <textarea
                  rows={2}
                  value={eventForm.evaluationNotes}
                  onChange={(e) => setEventForm({ ...eventForm, evaluationNotes: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={eventForm.reminderEnabled}
                  onChange={(e) =>
                    setEventForm({ ...eventForm, reminderEnabled: e.target.checked })
                  }
                  className="w-4 h-4 text-[#1D4E89] rounded"
                />
                <span className="font-semibold text-[#0F2744]">
                  Tampilkan dalam pengingat Kalender Akademi
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE4EE]">
                <button
                  type="button"
                  onClick={() => setIsEventModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#DCE4EE] font-bold text-[#475D78] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingEvent}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingEvent ? 'Menyimpan...' : 'Simpan Event'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteMatchTargetId)}
        title="Hapus Data Pertandingan?"
        message="Data skor, statistik tim, dan evaluasi pertandingan ini akan dihapus permanen."
        confirmText="Ya, Hapus"
        cancelText="Batal"
        onConfirm={handleConfirmDeleteMatch}
        onClose={() => setDeleteMatchTargetId(null)}
        variant="danger"
      />

      <ConfirmModal
        isOpen={Boolean(deleteEventTargetId)}
        title="Hapus Agenda Akademi?"
        message="Agenda event ini akan dihapus permanen dari Event Management dan Kalender Akademi."
        confirmText="Ya, Hapus"
        cancelText="Batal"
        onConfirm={handleConfirmDeleteEvent}
        onClose={() => setDeleteEventTargetId(null)}
        variant="danger"
      />
    </div>
  );
};
