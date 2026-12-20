import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Activity,
  TrendingUp,
  FileText,
  Clock,
  Printer,
  Edit2,
  UserPlus,
  Shield,
  Camera,
  ArrowUpRight,
  ArrowDownRight,
  BarChart2,
  Plus,
  User,
  BellRing,
  MapPin,
  ClipboardList,
  CheckCircle2,
  Trophy,
  Smile,
  MessageCircle,
  Lock,
  History,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useData } from '../../context/DataContext.tsx';
import {
  AttendanceRecord,
  MotorTestResult,
  Player,
  TrainingLoadRecord,
  TrainingSession,
} from '../../types/database.ts';
import { ParentReportPrintModal } from '../../components/parent/ParentReportPrintModal.tsx';
import { ParentAcademyCalendarSection } from '../../components/parent/ParentAcademyCalendarSection.tsx';
import { ParentRpeModal } from '../../components/parent/ParentRpeModal.tsx';
import { ParentChildEditModal } from './ParentChildEditModal.tsx';
import { ParentLinkChildModal } from './ParentLinkChildModal.tsx';
import { ParentAddAthleteModal } from './ParentAddAthleteModal.tsx';
import { calculateAgeGroup } from '../../utils/ageGroup.ts';
import {
  getWibNowParts,
  isSessionEligibleForParentRpe,
  normalizeDateIso,
} from '../../utils/academyAnalytics.ts';
import {
  formatIndonesianDate,
  formatIndonesianDateTime,
  RPE_DESCRIPTIONS,
} from '../../utils/formatters.ts';
import {
  EditorialMetricTile,
  EditorialSectionHeader,
  EditorialSurface,
} from '../../components/ui/EditorialPrimitives.tsx';

interface ParentDashboardViewProps {
  onNavigateToRegistration?: () => void;
}

export const ParentDashboardView: React.FC<ParentDashboardViewProps> = () => {
  const { currentUser } = useAuth();
  const {
    players,
    activePlayers,
    teams,
    evaluations,
    motorTests,
    motorTestResults,
    registrations,
    sessions,
    attendanceRecords,
    trainingLoads,
    matches,
    academyEvents,
    getPlayerAttendanceStats,
    getPlayerTrainingLoadStats,
  } = useData();

  const parentRegistrations = useMemo(() => {
    const uid = currentUser?.id;
    if (!uid) return [];
    return (registrations || []).filter(
      (r) =>
        r &&
        r.status !== 'approved' &&
        (r.parentId === uid || (Array.isArray(r.guardianIds) && r.guardianIds.includes(uid)))
    );
  }, [registrations, currentUser?.id]);

  // Find linked children for the current logged in parent
  const linkedIds = currentUser?.linkedPlayerIds || [];
  const linkedChildren = useMemo(() => {
    const pool = players && players.length > 0 ? players : activePlayers || [];
    return pool.filter((p) => p && linkedIds.includes(p.id));
  }, [players, activePlayers, linkedIds]);

  // Active selected child
  const [selectedChildId, setSelectedChildId] = useState<string>(() => {
    return linkedChildren[0]?.id || '';
  });

  // Always resolve activeChild safely without assuming selectedChildId is valid
  const activeChild = useMemo(() => {
    if (selectedChildId) {
      const match = linkedChildren.find((c) => c && c.id === selectedChildId);
      if (match) return match;
    }
    return linkedChildren[0] || null;
  }, [linkedChildren, selectedChildId]);

  // Sync if selected child is not in list
  React.useEffect(() => {
    if (
      linkedChildren.length > 0 &&
      (!selectedChildId || !linkedChildren.some((c) => c && c.id === selectedChildId))
    ) {
      setSelectedChildId(linkedChildren[0].id);
    }
  }, [linkedChildren, selectedChildId]);

  const activeTeam = useMemo(() => {
    if (!activeChild?.teamId) return null;
    return (teams || []).find((t) => t && t.id === activeChild.teamId) || null;
  }, [teams, activeChild?.teamId]);

  const childAgeCalc = activeChild?.birthDate ? calculateAgeGroup(activeChild.birthDate) : null;

  // Real-time WIB date & training schedule connected for parents
  const wibNow = getWibNowParts();
  const todayIso = wibNow.dateIso;

  const linkedTeamIds = useMemo(() => {
    const ids = new Set<string>();
    linkedChildren.forEach((c) => {
      if (c?.teamId) ids.add(c.teamId);
    });
    return ids;
  }, [linkedChildren]);

  const todayTrainingSessions = useMemo(() => {
    return (sessions || [])
      .filter(
        (s) =>
          s &&
          s.status !== 'cancelled' &&
          normalizeDateIso(s.date) === todayIso &&
          (s.teamId === 'all' || linkedTeamIds.has(s.teamId))
      )
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  }, [sessions, todayIso, linkedTeamIds]);

  const todayAcademyEvents = useMemo(() => {
    return (academyEvents || [])
      .filter(
        (ev) =>
          ev &&
          ev.status !== 'cancelled' &&
          normalizeDateIso(ev.date) === todayIso &&
          (ev.teamId === 'all' || linkedTeamIds.has(ev.teamId))
      )
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  }, [academyEvents, todayIso, linkedTeamIds]);

  const todayMatches = useMemo(() => {
    return (matches || [])
      .filter(
        (m) =>
          m &&
          normalizeDateIso(m.date) === todayIso &&
          (m.teamId === 'all' || linkedTeamIds.has(m.teamId))
      )
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  }, [matches, todayIso, linkedTeamIds]);

  const activeChildScheduleSessions = useMemo(() => {
    if (!activeChild) return [];
    return (sessions || [])
      .filter(
        (s) =>
          s &&
          s.status !== 'cancelled' &&
          (s.teamId === 'all' || s.teamId === activeChild.teamId)
      )
      .sort((a, b) => {
        const cmp = normalizeDateIso(a.date).localeCompare(normalizeDateIso(b.date));
        return cmp !== 0 ? cmp : (a.time || '').localeCompare(b.time || '');
      });
  }, [sessions, activeChild]);

  const upcomingChildSessions = useMemo(
    () => activeChildScheduleSessions.filter((s) => normalizeDateIso(s.date) >= todayIso),
    [activeChildScheduleSessions, todayIso]
  );

  const nextScheduledSession = useMemo(
    () =>
      upcomingChildSessions.find((s) => normalizeDateIso(s.date) > todayIso) ||
      upcomingChildSessions[0] ||
      null,
    [upcomingChildSessions, todayIso]
  );

  // Active Tab
  const [activeTab, setActiveTab] = useState<
    'physical' | 'charts' | 'history' | 'calendar' | 'attendance' | 'rpe' | 'evaluations'
  >('physical');

  // Selected test protocol for detail chart
  const [selectedChartTestId, setSelectedChartTestId] = useState<string>('t-sprint10m');

  // Modals
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [isAddAthleteModalOpen, setIsAddAthleteModalOpen] = useState(false);
  const [rpeModalTarget, setRpeModalTarget] = useState<{
    session: TrainingSession;
    player: Player;
  } | null>(null);

  // Fast lookups for Training Load (RPE) & Attendance by (sessionId, playerId)
  const trainingLoadBySessionPlayer = useMemo(() => {
    const map = new Map<string, TrainingLoadRecord>();
    (trainingLoads || []).forEach((tl) => {
      if (tl && tl.sessionId && tl.playerId) {
        map.set(`${tl.sessionId}::${tl.playerId}`, tl);
      }
    });
    return map;
  }, [trainingLoads]);

  const attendanceBySessionPlayer = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    (attendanceRecords || []).forEach((att) => {
      if (att && att.sessionId && att.playerId) {
        map.set(`${att.sessionId}::${att.playerId}`, att);
      }
    });
    return map;
  }, [attendanceRecords]);

  // Sessions on or before today for RPE filling/history (newest first)
  const rpeEligibleChildSessions = useMemo(() => {
    return [...activeChildScheduleSessions]
      .filter((s) => normalizeDateIso(s.date) <= todayIso)
      .sort((a, b) => {
        const cmp = normalizeDateIso(b.date).localeCompare(normalizeDateIso(a.date));
        return cmp !== 0 ? cmp : (b.time || '').localeCompare(a.time || '');
      })
      .slice(0, 20);
  }, [activeChildScheduleSessions, todayIso]);

  const parentRpeCounts = useMemo(() => {
    if (!activeChild) return { pendingEligible: 0, submitted: 0, waiting: 0 };
    let pendingEligible = 0;
    let submitted = 0;
    let waiting = 0;
    rpeEligibleChildSessions.forEach((ses) => {
      const existingTl = trainingLoadBySessionPlayer.get(`${ses.id}::${activeChild.id}`);
      const hasRpe =
        existingTl !== undefined &&
        typeof existingTl.rpe === 'number' &&
        existingTl.rpe >= 0;
      if (hasRpe) {
        submitted++;
      } else if (isSessionEligibleForParentRpe(ses).eligible) {
        pendingEligible++;
      } else {
        waiting++;
      }
    });
    return { pendingEligible, submitted, waiting };
  }, [rpeEligibleChildSessions, trainingLoadBySessionPlayer, activeChild]);

  // If parent has no linked child yet
  if (linkedChildren.length === 0 || !activeChild) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto py-4">
        <section className="bg-[#0F2744] border border-[#1C3D63] rounded-3xl p-6 sm:p-8 text-white">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1D4E89] uppercase tracking-[0.14em]">
              <Shield className="w-3.5 h-3.5" />
              <span>Portal Orang Tua / Wali Murid</span>
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Selamat Datang, {currentUser?.name || 'Wali Murid'}!
            </h1>
            <p className="text-[#DCE4EE] text-xs sm:text-sm leading-relaxed">
              Pantau perkembangan fisik dan sepak bola ananda secara transparan: hasil tes fisik resmi, grafik perkembangan, dan laporan pelatih.
            </p>
          </div>
        </section>

        {parentRegistrations.length > 0 && (
          <EditorialSurface tone="ice" className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#1D4E89]" />
                <h3 className="font-display text-sm font-extrabold text-[#0F2744]">
                  Status Pengajuan Pendaftaran Atlet ({parentRegistrations.length})
                </h3>
              </div>
              <span className="text-[11px] text-[#1D4E89] font-bold">
                Menunggu Verifikasi Administrator
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {parentRegistrations.map((reg) => {
                const statusLabel =
                  reg.status === 'pending'
                    ? 'Menunggu Verifikasi Admin'
                    : reg.status === 'needs_revision'
                    ? 'Perlu Perbaikan Data'
                    : 'Pengajuan Ditolak';
                const statusColor =
                  reg.status === 'pending'
                    ? 'text-[#1D4E89]'
                    : reg.status === 'needs_revision'
                    ? 'text-[#1D4E89]'
                    : 'text-rose-700';
                return (
                  <div
                    key={reg.id}
                    className="p-4 rounded-2xl bg-white border border-[#C7D8EC] space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0F2744]">{reg.fullName}</span>
                      <span className={`text-[11px] font-bold ${statusColor}`}>{statusLabel}</span>
                    </div>
                    <div className="text-[11px] text-[#475D78] font-mono">
                      No. Reg: {reg.registrationNumber || reg.id} · {reg.ageGroupCategory || '-'} · {reg.primaryPosition}
                    </div>
                    {reg.adminNotes && (
                      <p className="text-[11px] text-[#0F2744] bg-[#F5F7FA] p-2.5 rounded-xl border border-[#DCE4EE]">
                        Catatan Admin: {reg.adminNotes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </EditorialSurface>
        )}

        <EditorialSurface className="p-8 sm:p-12 text-center max-w-xl mx-auto space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-[#EEF4FB] text-[#1D4E89] flex items-center justify-center mx-auto">
            <UserPlus className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-display text-lg font-extrabold text-[#0F2744]">
              Belum Ada Profil Atlet yang Terhubung
            </h3>
            <p className="text-xs text-[#475D78] leading-relaxed">
              Akun Anda belum terhubung dengan profil pemain aktif di Castindo Football Academy. Anda dapat mengajukan pendaftaran atlet baru (verifikasi admin) atau memasukkan Kode Undangan resmi dari akademi.
            </p>
          </div>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsAddAthleteModalOpen(true)}
              className="w-full sm:w-auto px-5 py-2.5 bg-[#1D4E89] hover:bg-[#163C6B] text-white rounded-full text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Daftarkan Atlet Baru</span>
            </button>
            <button
              type="button"
              onClick={() => setIsLinkModalOpen(true)}
              className="w-full sm:w-auto px-5 py-2.5 border border-[#DCE4EE] bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] rounded-full text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Gunakan Kode Undangan</span>
            </button>
          </div>
        </EditorialSurface>

        <ParentAcademyCalendarSection />

        <ParentLinkChildModal
          isOpen={isLinkModalOpen}
          onClose={() => setIsLinkModalOpen(false)}
          onLinked={() => setIsLinkModalOpen(false)}
        />
        <ParentAddAthleteModal
          isOpen={isAddAthleteModalOpen}
          onClose={() => setIsAddAthleteModalOpen(false)}
          onAdded={(newId) => setSelectedChildId(newId)}
        />
      </div>
    );
  }

  // Attendance stats for active child (safe against null/undefined)
  const attendanceStats = activeChild
    ? getPlayerAttendanceStats(activeChild.id) || {
        totalSessions: 0,
        attended: 0,
        late: 0,
        excused: 0,
        sick: 0,
        absent: 0,
        percentage: 0,
        totalMinutes: 0,
      }
    : {
        totalSessions: 0,
        attended: 0,
        late: 0,
        excused: 0,
        sick: 0,
        absent: 0,
        percentage: 0,
        totalMinutes: 0,
      };

  const trainingLoadStats = activeChild
    ? getPlayerTrainingLoadStats(activeChild.id) || {
        totalLoad: 0,
        averageLoad: 0,
        completedSessionsCount: 0,
        weeklyAverages: [],
        recentLoads: [],
      }
    : {
        totalLoad: 0,
        averageLoad: 0,
        completedSessionsCount: 0,
        weeklyAverages: [],
        recentLoads: [],
      };

  // STRICT REQUIREMENT: Only explicitly published (publishedToParents === true) test results for parents!
  const childPublishedMotorResults = activeChild
    ? (motorTestResults || [])
        .filter((m) => m && m.playerId === activeChild.id && m.publishedToParents === true)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    : [];

  // Group published test results by testId
  const testResultsByProtocol = useMemo(() => {
    const map: Record<string, MotorTestResult[]> = {};
    childPublishedMotorResults.forEach((r) => {
      if (!map[r.testId]) map[r.testId] = [];
      map[r.testId].push(r);
    });
    return map;
  }, [childPublishedMotorResults]);

  // Key Physical Test Definitions to monitor
  const physicalProtocols = [
    {
      id: 't-sprint10m',
      title: 'Akselerasi (10m Sprint)',
      category: 'Akselerasi',
      unit: 'detik',
      lowerIsBetter: true,
      description: 'Daya ledak start eksplosif lari lurus 10 meter.',
    },
    {
      id: 't-sprint20m',
      title: 'Kecepatan Puncak (20m Sprint)',
      category: 'Kecepatan',
      unit: 'detik',
      lowerIsBetter: true,
      description: 'Kecepatan lari maksimal (top speed).',
    },
    {
      id: 't-illinois',
      title: 'Kelincahan (Illinois Agility)',
      category: 'Kelincahan',
      unit: 'detik',
      lowerIsBetter: true,
      description: 'Kemampuan mengubah arah dan orientasi tubuh cepat.',
    },
    {
      id: 't-broadjump',
      title: 'Daya Ledak (Standing Broad Jump)',
      category: 'Daya Ledak',
      unit: 'cm',
      lowerIsBetter: false,
      description: 'Daya ledak horizontal otot tungkai dan tumpuan melompat.',
    },
    {
      id: 't-yoyo',
      title: 'Daya Tahan (Yo-Yo Intermittent)',
      category: 'Daya Tahan',
      unit: 'meter',
      lowerIsBetter: false,
      description: 'Kapasitas daya tahan aerobik dan pemulihan berulang.',
    },
    {
      id: 't-sitreach',
      title: 'Kelentukan (Sit & Reach)',
      category: 'Kekuatan & Mobilitas',
      unit: 'cm',
      lowerIsBetter: false,
      description: 'Fleksibilitas otot paha belakang (hamstring) & punggung bawah.',
    },
    {
      id: 't-slalom',
      title: 'Kontrol Bola (Slalom Dribble)',
      category: 'Keterampilan Bola',
      unit: 'detik',
      lowerIsBetter: true,
      description: 'Kelincahan dan kontrol sentuhan bola melewati cone.',
    },
  ];

  // Report status determination (strict publishedToParents === true)
  const hasPublishedTests = childPublishedMotorResults.length > 0;
  const childEvals = activeChild
    ? (evaluations || []).filter(
        (e) => e && e.playerId === activeChild.id && e.publishedToParents === true
      )
    : [];
  const reportStatus: 'ready' | 'evaluating' | 'none' =
    hasPublishedTests || childEvals.length > 0
      ? 'ready'
      : (attendanceStats?.totalSessions || 0) > 0
      ? 'evaluating'
      : 'none';

  return (
    <div className={`space-y-6 sm:space-y-7 max-w-7xl mx-auto ${isPrintModalOpen ? 'print:hidden' : ''}`}>
      {/* 1. TOP NAVY EDITORIAL BANNER & MULTI-CHILD SWITCHER */}
      <section className="bg-[#0F2744] border border-[#1C3D63] rounded-3xl p-5 sm:p-7 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                Portal Orang Tua / Wali
              </span>
              <span className="text-white/30">·</span>
              <span className="text-[#C7DCF2]">
                Wali: <strong className="text-white">{currentUser?.name}</strong>
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Monitoring & Analisis Fisik Atlet
            </h1>
            <p className="text-xs sm:text-[13px] text-[#DCE4EE]">
              Hasil pengukuran fisik objektif yang dicatat dan dipublikasikan resmi oleh staf pelatih.
            </p>
          </div>

          {/* Child Switcher */}
          <div className="flex flex-wrap items-center gap-2 bg-[#0A1B30] p-2 rounded-2xl border border-white/10">
            <span className="text-[11px] font-bold text-[#A6BED8] px-2">Pilih Atlet:</span>
            {linkedChildren.map((child) => {
              const isSelected = child.id === selectedChildId;
              return (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => setSelectedChildId(child.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#1D4E89] text-white'
                      : 'text-[#DCE4EE] hover:text-white hover:bg-white/10'
                  }`}
                >
                  {child.photoUrl ? (
                    <img
                      src={child.photoUrl}
                      alt={child.fullName}
                      className="w-5 h-5 rounded-full object-cover border border-white/30"
                    />
                  ) : (
                    <div className="w-5 h-5 rounded-full bg-[#1D4E89] text-white flex items-center justify-center font-bold text-[9px]">
                      {(child.nickname || child.fullName || 'A').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span>{child.nickname || (child.fullName ? child.fullName.split(' ')[0] : 'Atlet')}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setIsAddAthleteModalOpen(true)}
              className="p-1.5 rounded-full bg-white/10 text-[#C7DCF2] hover:text-white hover:bg-[#1D4E89] transition-colors cursor-pointer"
              title="Tambah Atlet Baru ke Akun"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* TODAY'S TRAINING SCHEDULE & ACADEMY AGENDA REMINDER FOR PARENTS */}
      {todayTrainingSessions.length > 0 || todayMatches.length > 0 || todayAcademyEvents.length > 0 ? (
        <section
          aria-label="Pengingat Jadwal Latihan Hari Ini"
          className="rounded-3xl bg-[#FFF7F1] border-2 border-[#F47721]/65 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#F47721] text-white flex items-center justify-center shrink-0">
                <BellRing className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#C2540A]">
                    Pengingat Hari Ini Ada Agenda
                  </span>
                  <span className="text-[11px] font-semibold text-[#475D78]">
                    · {wibNow.dateLabel}
                  </span>
                </div>
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0F2744] tracking-tight">
                  {todayTrainingSessions.length > 0
                    ? `${todayTrainingSessions.length} Sesi Latihan Dijadwalkan Hari Ini`
                    : todayMatches.length > 0
                    ? `${todayMatches.length} Pertandingan Resmi Hari Ini`
                    : `${todayAcademyEvents.length} Agenda Akademi Hari Ini`}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className="px-4 py-2 rounded-full bg-[#0F2744] hover:bg-[#1D4E89] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Buka Kalender Akademi</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {todayTrainingSessions.map((ses) => {
              const teamObj = (teams || []).find((t) => t.id === ses.teamId);
              const matchingKids = linkedChildren
                .filter((c) => ses.teamId === 'all' || c.teamId === ses.teamId)
                .map((c) => c.nickname || c.fullName.split(' ')[0]);

              return (
                <div
                  key={ses.id}
                  className="p-4 rounded-2xl bg-white border border-[#F8D7BF] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#F47721] block">
                        {ses.teamId === 'all'
                          ? 'Semua Tim Akademi'
                          : teamObj?.name || 'Tim Latihan'}
                        {matchingKids.length > 0 ? ` · ${matchingKids.join(', ')}` : ''}
                      </span>
                      <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744] truncate">
                        {ses.focus}
                      </h3>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#0F2744] text-white text-[11px] font-mono font-bold shrink-0 cfa-tabular">
                      {ses.time}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475D78]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#1D4E89] shrink-0" />
                      <strong className="text-[#0F2744]">{ses.location || 'Lapangan Utama'}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-[#1D4E89] shrink-0" />
                      <span>{ses.coachName || 'Staf Pelatih'}</span>
                    </span>
                  </div>

                  {ses.equipment && (
                    <div className="text-[11px] text-[#334E68] bg-[#F5F7FA] px-3 py-1.5 rounded-xl border border-[#DCE4EE]">
                      Perlengkapan: <strong>{ses.equipment}</strong>
                    </div>
                  )}

                  {/* Quick RPE submission action for each linked child attending today's session */}
                  <div className="pt-2 border-t border-[#F8D7BF]/80 space-y-1.5">
                    {linkedChildren
                      .filter((c) => ses.teamId === 'all' || c.teamId === ses.teamId)
                      .map((child) => {
                        const existingTl = trainingLoadBySessionPlayer.get(`${ses.id}::${child.id}`);
                        const hasRpe =
                          existingTl !== undefined &&
                          typeof existingTl.rpe === 'number' &&
                          existingTl.rpe >= 0;
                        const rpeInfo = hasRpe ? RPE_DESCRIPTIONS[existingTl.rpe!] : null;
                        const elig = isSessionEligibleForParentRpe(ses);
                        const auValue = hasRpe
                          ? existingTl.trainingLoad ?? existingTl.actualDurationMinutes * existingTl.rpe!
                          : null;

                        return (
                          <div
                            key={child.id}
                            className="flex flex-wrap items-center justify-between gap-2 bg-[#FFF7F1] px-3 py-2 rounded-xl border border-[#F8D7BF]"
                          >
                            <div className="min-w-0 text-[11px]">
                              <span className="font-bold text-[#0F2744]">
                                {child.nickname || child.fullName.split(' ')[0]}
                              </span>
                              {hasRpe ? (
                                <span className="text-emerald-800 font-semibold ml-1.5">
                                  · Submitted · RPE {existingTl.rpe}/10 {rpeInfo?.emoji || ''} ({auValue} AU)
                                </span>
                              ) : elig.eligible ? (
                                <span className="text-[#C2540A] font-semibold ml-1.5">
                                  · Pending — RPE belum diisi
                                </span>
                              ) : (
                                <span className="text-[#475D78] font-medium ml-1.5">
                                  · {elig.availableAtLabel ? `Dibuka ${elig.availableAtLabel}` : 'Menunggu selesai'}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setRpeModalTarget({ session: ses, player: child })}
                              disabled={!hasRpe && !elig.eligible}
                              className={`px-3 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                                hasRpe
                                  ? 'bg-white hover:bg-[#EEF4FB] border border-emerald-300 text-emerald-800 cursor-pointer'
                                  : elig.eligible
                                  ? 'bg-[#F47721] hover:bg-[#D96312] text-white cursor-pointer'
                                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {hasRpe ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : elig.eligible ? (
                                <Smile className="w-3.5 h-3.5" />
                              ) : (
                                <Clock className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {hasRpe
                                  ? 'Lihat Detail'
                                  : elig.eligible
                                  ? 'Isi RPE Latihan'
                                  : 'Belum Selesai'}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </div>
              );
            })}

            {todayMatches.map((m) => (
              <div
                key={m.id}
                className="p-4 rounded-2xl bg-white border border-[#F47721]/50 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#C2540A] inline-flex items-center gap-1">
                    <Trophy className="w-3 h-3" />
                    <span>Pertandingan Resmi Hari Ini</span>
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#0F2744] text-white text-[11px] font-mono font-bold">
                    {m.time || '-'}
                  </span>
                </div>
                <h3 className="font-display text-sm font-extrabold text-[#0F2744]">
                  Match vs {m.opponentName}
                </h3>
                <p className="text-xs text-[#475D78] inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#1D4E89]" />
                  <span>{m.venue || 'Lapangan Castindo'}</span>
                </p>
              </div>
            ))}

            {todayAcademyEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-4 rounded-2xl bg-white border border-[#C7D8EC] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1D4E89]">
                    Agenda Akademi Hari Ini
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EEF4FB] text-[#0F2744] text-[11px] font-mono font-bold">
                    {ev.time || '-'}
                  </span>
                </div>
                <h3 className="font-display text-sm font-extrabold text-[#0F2744]">{ev.title}</h3>
                <p className="text-xs text-[#475D78] inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#1D4E89]" />
                  <span>{ev.location || 'Lapangan Akademi'}</span>
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <EditorialSurface tone="ice" className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#C7D8EC] text-[#1D4E89] flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#0F2744]">
                Jadwal Latihan · Tidak ada sesi latihan hari ini ({wibNow.dateLabel})
              </p>
              <p className="text-xs text-[#475D78] truncate">
                {nextScheduledSession
                  ? `Latihan berikutnya: ${formatIndonesianDate(nextScheduledSession.date, 'full')} · ${nextScheduledSession.time} — ${nextScheduledSession.focus} (${nextScheduledSession.location || 'Lapangan Utama'})`
                  : 'Pelatih belum menambahkan jadwal sesi latihan berikutnya.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            className="px-4 py-2 rounded-full bg-white hover:bg-[#0F2744] text-[#0F2744] hover:text-white border border-[#C7D8EC] text-xs font-bold transition-colors cursor-pointer shrink-0 self-start sm:self-center"
          >
            Buka Kalender Akademi
          </button>
        </EditorialSurface>
      )}

      {/* PENDING / REVISION REGISTRATIONS STRIP */}
      {parentRegistrations.length > 0 && (
        <EditorialSurface tone="ice" className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F2744]">
            <Clock className="w-4 h-4 text-[#1D4E89]" />
            <span>Pengajuan Pendaftaran Atlet Tambahan ({parentRegistrations.length})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {parentRegistrations.map((reg) => {
              const statusLabel =
                reg.status === 'pending'
                  ? 'Menunggu Verifikasi Admin'
                  : reg.status === 'needs_revision'
                  ? 'Perlu Perbaikan Data'
                  : 'Ditolak';
              return (
                <div key={reg.id} className="p-3.5 bg-white rounded-2xl border border-[#C7D8EC] text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0F2744] truncate">{reg.fullName}</span>
                    <span className="text-[10px] font-bold text-[#1D4E89] shrink-0">
                      {statusLabel}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#475D78] font-mono">
                    {reg.registrationNumber || reg.id} · {reg.ageGroupCategory || '-'}
                  </div>
                  {reg.adminNotes && (
                    <p className="text-[11px] text-[#475D78] italic">
                      Admin: {reg.adminNotes}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </EditorialSurface>
      )}

      {/* 2. FEATURED ATHLETE PROFILE & REPORT STATUS */}
      {activeChild && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Athlete Identity Card (8 cols, CoachPro-inspired featured split) */}
          <EditorialSurface className="lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="relative group shrink-0 self-start">
                {activeChild.photoUrl ? (
                  <img
                    src={activeChild.photoUrl}
                    alt={activeChild.fullName}
                    className="w-20 h-20 rounded-2xl object-cover border border-[#DCE4EE]"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-2xl bg-[#EEF4FB] border-2 border-dashed border-[#C7D8EC] flex flex-col items-center justify-center text-[#1D4E89]">
                    <User className="w-7 h-7 mb-0.5" />
                    <span className="text-[9px] font-bold uppercase tracking-tight">Kosong</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(true)}
                  className="absolute inset-0 bg-[#0F2744]/60 rounded-2xl flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white cursor-pointer"
                  title="Perbarui Foto Profil"
                >
                  <Camera className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F2744] leading-tight">
                    {activeChild.fullName}
                  </h2>
                  <span className="font-mono text-xs font-bold text-[#1D4E89]">
                    {activeChild.id}
                  </span>
                  <span className="text-xs font-semibold text-[#475D78]">
                    · {activeTeam?.name || 'Castindo Tim B'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475D78] font-medium cfa-tabular">
                  {activeChild.jerseyNumber !== undefined && (
                    <span>
                      Jersey: <strong className="font-mono text-[#1D4E89]">#{activeChild.jerseyNumber}</strong>
                    </span>
                  )}
                  <span>
                    Panggilan: <strong className="text-[#0F2744]">{activeChild.nickname}</strong>
                  </span>
                  <span>
                    Lahir: <strong className="text-[#0F2744]">{activeChild.birthDate}</strong>
                  </span>
                  <span>
                    Kategori:{' '}
                    <strong className="text-[#1D4E89]">
                      {childAgeCalc?.ageGroupCode ||
                        `U-${activeChild.birthYear ? 2026 - activeChild.birthYear : 9}`}
                    </strong>
                  </span>
                  <span>
                    Posisi: <strong className="text-[#0F2744]">{activeChild.primaryPosition}</strong>
                  </span>
                  <span>
                    Kaki: <strong className="text-[#0F2744]">{activeChild.dominantFoot}</strong>
                  </span>
                </div>

                <div className="text-[11px] text-[#475D78]">
                  Sekolah: <span className="text-[#0F2744] font-medium">{activeChild.school || '-'} ({activeChild.schoolGrade || '-'})</span>
                  {' · '}
                  Domisili: <span className="text-[#0F2744] font-medium">{activeChild.address || '-'}</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[#DCE4EE] flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(true)}
                className="px-4 py-2 border border-[#DCE4EE] bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Koreksi Data Dasar</span>
              </button>
              <button
                type="button"
                onClick={() => setIsPrintModalOpen(true)}
                className="px-5 py-2 bg-[#1D4E89] hover:bg-[#163C6B] text-white rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Raport ke PDF</span>
              </button>
            </div>
          </EditorialSurface>

          {/* Report Status Summary Card (4 cols) */}
          <EditorialSurface tone="ice" className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                  Status Laporan Resmi
                </span>
                <FileText className="w-4 h-4 text-[#1D4E89]" />
              </div>

              <div className="font-display text-lg font-extrabold text-[#0F2744]">
                {reportStatus === 'ready'
                  ? 'Laporan Tersedia'
                  : reportStatus === 'evaluating'
                  ? 'Menunggu Evaluasi Pelatih'
                  : 'Belum Ada Hasil Tes'}
              </div>

              <p className="text-xs text-[#475D78] leading-relaxed">
                {reportStatus === 'ready'
                  ? `Tersedia ${childPublishedMotorResults.length} hasil pengukuran fisik dan ${childEvals.length} evaluasi teknik yang telah diverifikasi pelatih.`
                  : 'Staf pelatih akan menginput hasil tes resmi setelah sesi pengukuran fisik berkala.'}
              </p>
            </div>

            {reportStatus === 'ready' && (
              <button
                type="button"
                onClick={() => setIsPrintModalOpen(true)}
                className="w-full py-2.5 px-4 rounded-full bg-[#0F2744] hover:bg-[#1D4E89] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Unduh & Cetak PDF</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </EditorialSurface>
        </div>
      )}

      {/* 3. DASHBOARD TAB NAVIGATION */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-[#DCE4EE]">
        <button
          type="button"
          onClick={() => setActiveTab('physical')}
          className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'physical'
              ? 'bg-[#0F2744] text-white'
              : 'text-[#475D78] hover:bg-[#EEF4FB] hover:text-[#0F2744]'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Ringkasan Performa Fisik</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('charts')}
          className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'charts'
              ? 'bg-[#0F2744] text-white'
              : 'text-[#475D78] hover:bg-[#EEF4FB] hover:text-[#0F2744]'
          }`}
        >
          <BarChart2 className="w-3.5 h-3.5" />
          <span>Grafik Perkembangan</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'history'
              ? 'bg-[#0F2744] text-white'
              : 'text-[#475D78] hover:bg-[#EEF4FB] hover:text-[#0F2744]'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Riwayat Tes Lengkap</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('calendar')}
          className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'calendar'
              ? 'bg-[#0F2744] text-white'
              : 'text-[#475D78] hover:bg-[#EEF4FB] hover:text-[#0F2744]'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Kalender Akademi</span>
          {(todayTrainingSessions.length > 0 ||
            todayMatches.length > 0 ||
            todayAcademyEvents.length > 0) && (
            <span className="w-2 h-2 rounded-full bg-[#F47721]" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('rpe')}
          className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'rpe'
              ? 'bg-[#F47721] text-white'
              : 'text-[#475D78] hover:bg-[#FFF7F1] hover:text-[#C2540A]'
          }`}
        >
          <Smile className="w-3.5 h-3.5" />
          <span>Input RPE</span>
          {parentRpeCounts.pendingEligible > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none cfa-tabular ${
                activeTab === 'rpe'
                  ? 'bg-white text-[#C2540A]'
                  : 'bg-[#F47721] text-white'
              }`}
            >
              {parentRpeCounts.pendingEligible}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('attendance')}
          className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'attendance'
              ? 'bg-[#0F2744] text-white'
              : 'text-[#475D78] hover:bg-[#EEF4FB] hover:text-[#0F2744]'
          }`}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          <span>Jadwal & Kehadiran Latihan</span>
        </button>
      </div>

      {/* SECTION RPE: PARENT RPE INPUT SYSTEM */}
      {activeTab === 'rpe' && activeChild && (
        <div className="space-y-5">
          <EditorialSurface className="p-5 sm:p-6 space-y-4">
            <EditorialSectionHeader
              eyebrow="Parent RPE Input System"
              title={`Input RPE Latihan — ${activeChild.nickname || activeChild.fullName}`}
              subtitle="Laporkan tingkat kelelahan yang dirasakan anak setelah latihan menggunakan skala RPE 0–10 agar beban latihan (Training Load) langsung tersinkron ke pelatih."
            />

            {/* Athlete Identity + Guidance */}
            <div className="p-4 rounded-2xl bg-[#EEF4FB] border border-[#C7D8EC] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {activeChild.photoUrl ? (
                  <img
                    src={activeChild.photoUrl}
                    alt={activeChild.fullName}
                    className="w-14 h-14 rounded-2xl object-cover border border-white shadow-xs shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-[#0F2744] text-white flex items-center justify-center shrink-0">
                    <User className="w-6 h-6" />
                  </div>
                )}
                <div className="min-w-0 space-y-0.5">
                  <div className="font-display text-base font-extrabold text-[#0F2744] truncate">
                    {activeChild.fullName}
                  </div>
                  <div className="text-xs text-[#475D78] font-medium truncate">
                    {activeChild.id} · {activeTeam?.name || 'Tim Latihan'}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white border border-[#DCE4EE] text-xs text-[#334E68] flex items-start gap-2 md:max-w-md">
                <MessageCircle className="w-4 h-4 text-[#F47721] shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  Tanyakan langsung kepada anak: <em>“Seberapa berat latihan yang dirasakan hari ini?”</em> lalu masukkan jawaban anak pada sesi yang tersedia.
                </span>
              </div>
            </div>

            {/* KPI Tiles */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <EditorialMetricTile
                label="Perlu Diisi (Pending)"
                value={parentRpeCounts.pendingEligible}
                unit="Sesi"
                tone="warm"
                footnote="Sesi selesai & siap diisi"
              />
              <EditorialMetricTile
                label="Sudah Terkirim (Submitted)"
                value={parentRpeCounts.submitted}
                unit="Sesi"
                tone="ice"
                footnote="Tersinkron ke dashboard pelatih"
              />
              <EditorialMetricTile
                label="Total Beban Latihan"
                value={getPlayerTrainingLoadStats(activeChild.id).totalLoad.toLocaleString('id-ID')}
                unit="AU"
                tone="navy"
                footnote="Akumulasi RPE × Durasi"
              />
            </div>
          </EditorialSurface>

          {/* Sessions List */}
          <EditorialSurface className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744]">
                Daftar Sesi Latihan & Status RPE ({rpeEligibleChildSessions.length})
              </h3>
              <span className="text-[11px] font-semibold text-[#627D98]">
                Skala 0–10 · 1 pengisian aktif per sesi
              </span>
            </div>

            {rpeEligibleChildSessions.length > 0 ? (
              <div className="divide-y divide-[#DCE4EE] border border-[#DCE4EE] rounded-2xl overflow-hidden bg-white">
                {rpeEligibleChildSessions.map((ses) => {
                  const isToday = normalizeDateIso(ses.date) === todayIso;
                  const existingTl = trainingLoadBySessionPlayer.get(`${ses.id}::${activeChild.id}`);
                  const hasRpe =
                    existingTl !== undefined &&
                    typeof existingTl.rpe === 'number' &&
                    existingTl.rpe >= 0;
                  const elig = isSessionEligibleForParentRpe(ses);
                  const rpeInfo = hasRpe ? RPE_DESCRIPTIONS[existingTl.rpe!] : null;
                  const auVal = hasRpe
                    ? existingTl.trainingLoad ?? existingTl.actualDurationMinutes * existingTl.rpe!
                    : null;
                  const isRevised = Boolean(
                    hasRpe &&
                      (existingTl.revisedAt ||
                        (Array.isArray(existingTl.revisionHistory) &&
                          existingTl.revisionHistory.length > 0))
                  );

                  return (
                    <div
                      key={ses.id}
                      className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        hasRpe
                          ? 'bg-white hover:bg-[#F5F7FA]'
                          : isToday && elig.eligible
                          ? 'bg-[#FFF7F1]/80'
                          : 'hover:bg-[#F5F7FA]'
                      }`}
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          {hasRpe ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10px] inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              Submitted
                            </span>
                          ) : elig.eligible ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10px]">
                              Pending
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 font-bold text-[10px]">
                              Belum Selesai
                            </span>
                          )}
                          <span
                            className={`font-extrabold uppercase tracking-wider ${
                              isToday ? 'text-[#C2540A]' : 'text-[#1D4E89]'
                            }`}
                          >
                            {isToday ? 'Hari Ini' : formatIndonesianDate(ses.date, 'full')}
                          </span>
                          <span className="text-[#627D98] font-mono">{ses.time || '-'}</span>
                          <span className="text-[#627D98]">· {ses.plannedDurationMinutes || ses.actualDurationMinutes || 75} menit</span>
                        </div>

                        <h4 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744] truncate">
                          {ses.focus}
                        </h4>

                        {hasRpe ? (
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#475D78]">
                            <span className="font-bold text-[#0F2744]">
                              {rpeInfo?.emoji} RPE {existingTl.rpe}/10 ({rpeInfo?.label})
                            </span>
                            <span className="font-mono font-bold text-[#1D4E89] cfa-tabular">
                              {auVal} AU ({existingTl.actualDurationMinutes} m)
                            </span>
                            <span className="text-[11px] text-[#627D98]">
                              · {formatIndonesianDateTime(existingTl.submittedAt || existingTl.recordedAt)}
                            </span>
                            {isRevised && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF4FB] border border-[#C7D8EC] text-[#1D4E89] text-[10px] font-bold">
                                <History className="w-3 h-3" />
                                Direvisi Pelatih
                                {existingTl.originalRpe !== undefined && existingTl.originalRpe !== null
                                  ? ` (Asli: RPE ${existingTl.originalRpe})`
                                  : ''}
                              </span>
                            )}
                          </div>
                        ) : elig.eligible ? (
                          <p className="text-[11px] text-[#C2540A] font-medium">
                            Sesi sudah berlangsung — tanyakan kelelahan anak lalu ketuk “Isi RPE”.
                          </p>
                        ) : (
                          <p className="text-[11px] text-[#627D98]">
                            {elig.reason || 'Menunggu sesi latihan selesai.'}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setRpeModalTarget({ session: ses, player: activeChild })}
                        disabled={!hasRpe && !elig.eligible}
                        className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 self-start sm:self-center ${
                          hasRpe
                            ? 'bg-[#EEF4FB] hover:bg-[#DCE9F8] border border-[#C7D8EC] text-[#0F2744] cursor-pointer'
                            : elig.eligible
                            ? 'bg-[#F47721] hover:bg-[#D96312] text-white cursor-pointer'
                            : 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {hasRpe ? (
                          <>
                            <Lock className="w-3.5 h-3.5 text-[#1D4E89]" />
                            <span>Lihat Detail</span>
                          </>
                        ) : elig.eligible ? (
                          <>
                            <Smile className="w-3.5 h-3.5" />
                            <span>Isi RPE</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5" />
                            <span>Belum Selesai</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 rounded-2xl bg-[#F5F7FA] border border-dashed border-[#DCE4EE] text-center space-y-1.5">
                <Activity className="w-6 h-6 text-[#1D4E89] mx-auto" />
                <p className="text-xs font-bold text-[#0F2744]">
                  Belum ada sesi latihan hari ini atau sebelumnya
                </p>
                <p className="text-[11px] text-[#475D78]">
                  Begitu pelatih menjadwalkan dan sesi selesai berlangsung, form pengisian RPE akan otomatis muncul di sini.
                </p>
              </div>
            )}
          </EditorialSurface>
        </div>
      )}

      {/* SECTION B: RINGKASAN PERFORMA FISIK */}
      {activeTab === 'physical' && (
        <div className="space-y-5">
          <EditorialSectionHeader
            eyebrow="Pengukuran Resmi"
            title="Ringkasan Hasil Tes Fisik Sepak Bola"
            subtitle="Hanya menampilkan metrik yang benar-benar telah diuji dan dipublikasikan resmi oleh pelatih."
            action={
              <span className="text-xs text-[#475D78] font-mono cfa-tabular">
                Total Tes Tercatat: <strong className="text-[#0F2744]">{childPublishedMotorResults.length}</strong>
              </span>
            }
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {physicalProtocols.map((proto) => {
              const results = testResultsByProtocol[proto.id] || [];
              const latest = results[results.length - 1];
              const prior = results.length > 1 ? results[results.length - 2] : null;

              let deltaStr: string | null = null;
              let isImprovement = false;
              if (latest && prior) {
                const diff = latest.numericValue - prior.numericValue;
                if (diff !== 0) {
                  deltaStr = diff > 0 ? `+${diff.toFixed(2)}` : `${diff.toFixed(2)}`;
                  isImprovement = proto.lowerIsBetter ? diff < 0 : diff > 0;
                }
              }

              return (
                <div
                  key={proto.id}
                  className={`p-5 rounded-2xl border transition-colors flex flex-col justify-between ${
                    latest
                      ? 'bg-white border-[#DCE4EE] hover:border-[#1D4E89]'
                      : 'bg-[#F5F7FA] border-dashed border-[#DCE4EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <span className="text-[10px] font-bold text-[#1D4E89] uppercase tracking-[0.12em] block">
                          {proto.category}
                        </span>
                        <h4 className="font-display text-sm font-extrabold text-[#0F2744] leading-snug mt-0.5">
                          {proto.title}
                        </h4>
                      </div>

                      {latest && deltaStr && (
                        <span
                          className={`inline-flex items-center gap-0.5 text-[11px] font-bold cfa-tabular ${
                            isImprovement ? 'text-[#1D4E89]' : 'text-[#1D4E89]'
                          }`}
                          title="Perubahan dibanding pengukuran sebelumnya"
                        >
                          {isImprovement ? (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5" />
                          )}
                          {deltaStr} {proto.unit}
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-[#475D78] mb-4">{proto.description}</p>
                  </div>

                  {latest ? (
                    <div className="pt-3 border-t border-[#DCE4EE] space-y-2.5">
                      <div className="flex items-baseline justify-between">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-display text-3xl font-extrabold text-[#0F2744] font-mono cfa-tabular">
                            {latest.numericValue}
                          </span>
                          <span className="text-xs font-bold text-[#475D78]">{proto.unit}</span>
                        </div>
                        <span className="text-[11px] text-[#475D78] font-mono cfa-tabular">
                          {latest.date}
                        </span>
                      </div>

                      {latest.notes && (
                        <p className="text-[11px] text-[#475D78] italic bg-[#F5F7FA] p-2.5 rounded-xl border border-[#DCE4EE]">
                          Catatan: {latest.notes}
                        </p>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-[#475D78] pt-1">
                        <span>Penguji: {latest.testerName || 'Staf Pelatih'}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedChartTestId(proto.id);
                            setActiveTab('charts');
                          }}
                          className="font-bold text-[#1D4E89] hover:text-[#0F2744] cursor-pointer"
                        >
                          Lihat Grafik →
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-4 border-t border-[#DCE4EE]/70 text-center py-2">
                      <p className="text-xs text-[#475D78] italic">Belum ada hasil tes tercatat</p>
                      <span className="text-[10px] text-[#627D98]">
                        Akan diuji pada jadwal tes fisik berikutnya
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION C: GRAFIK PERKEMBANGAN */}
      {activeTab === 'charts' && (
        <div className="space-y-6">
          <EditorialSectionHeader
            eyebrow="Analisis Longitudinal"
            title="Grafik Perkembangan Tes dari Waktu ke Waktu"
            subtitle="Membandingkan tes secara konsisten antar tanggal pelaksanaan dengan satuan protokol yang setara."
            action={
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#475D78]">Parameter:</span>
                <select
                  value={selectedChartTestId}
                  onChange={(e) => setSelectedChartTestId(e.target.value)}
                  className="px-3.5 py-2 text-xs font-bold bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89]"
                >
                  {physicalProtocols.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            }
          />

          {(() => {
            const currentProto = physicalProtocols.find((p) => p.id === selectedChartTestId);
            const records = testResultsByProtocol[selectedChartTestId] || [];

            if (records.length === 0) {
              return (
                <EditorialSurface className="p-12 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#EEF4FB] flex items-center justify-center text-[#1D4E89] mx-auto">
                    <BarChart2 className="w-6 h-6" />
                  </div>
                  <h4 className="font-display text-sm font-extrabold text-[#0F2744]">
                    Belum Ada Data Tes untuk {currentProto?.title}
                  </h4>
                  <p className="text-xs text-[#475D78] max-w-sm mx-auto">
                    Pelatih belum mencatat dan memublikasikan hasil tes untuk protokol ini pada profil ananda.
                  </p>
                </EditorialSurface>
              );
            }

            return (
              <EditorialSurface className="p-5 sm:p-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#DCE4EE]">
                  <div>
                    <h4 className="font-display text-base font-extrabold text-[#0F2744]">
                      {currentProto?.title}
                    </h4>
                    <p className="text-xs text-[#475D78]">
                      Satuan: <strong className="text-[#0F2744]">{currentProto?.unit}</strong> · Arah Lebih Baik:{' '}
                      <strong className="text-[#1D4E89]">
                        {currentProto?.lowerIsBetter ? 'Lebih Rendah / Lebih Cepat' : 'Lebih Tinggi'}
                      </strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-xs font-medium cfa-tabular">
                    <span className="text-[#475D78]">
                      Total Pengujian: <strong className="text-[#0F2744]">{records.length} Kali</strong>
                    </span>
                    <span className="text-[#475D78]">
                      Terakhir:{' '}
                      <strong className="text-[#1D4E89] font-mono">
                        {records[records.length - 1].numericValue} {currentProto?.unit}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* SVG Visual Line Progression Chart */}
                <div className="bg-[#F5F7FA] p-4 sm:p-5 rounded-2xl border border-[#DCE4EE] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE4EE] pb-2.5 text-xs">
                    <span className="font-bold text-[#0F2744] flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-[#1D4E89]" />
                      <span>Grafik Garis Perkembangan: {currentProto?.title}</span>
                    </span>
                    <span className="text-[11px] text-[#475D78] font-mono">
                      Satuan: {currentProto?.unit}
                    </span>
                  </div>

                  {(() => {
                    const width = 640;
                    const height = 180;
                    const padLeft = 55;
                    const padRight = 35;
                    const padTop = 25;
                    const padBottom = 40;
                    const plotW = width - padLeft - padRight;
                    const plotH = height - padTop - padBottom;

                    const nums = records.map((r) => r.numericValue);
                    const minVal = Math.min(...nums);
                    const maxVal = Math.max(...nums);
                    const valPadding = (maxVal - minVal) * 0.25 || minVal * 0.1 || 1;
                    const yMin = Math.max(0, minVal - valPadding);
                    const yMax = maxVal + valPadding;

                    const getY = (val: number) => {
                      if (yMax === yMin) return padTop + plotH / 2;
                      return padTop + (1 - (val - yMin) / (yMax - yMin)) * plotH;
                    };

                    const getX = (idx: number) => {
                      if (records.length <= 1) return padLeft + plotW / 2;
                      return padLeft + (idx / (records.length - 1)) * plotW;
                    };

                    const points = records.map((r, idx) => ({
                      x: getX(idx),
                      y: getY(r.numericValue),
                      ...r,
                    }));

                    const pathD = points.reduce(
                      (acc, pt, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
                      ''
                    );

                    const areaD =
                      points.length > 0
                        ? `${pathD} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
                        : '';

                    return (
                      <div className="w-full overflow-x-auto">
                        <svg
                          viewBox={`0 0 ${width} ${height}`}
                          className="w-full min-w-[500px] h-38 select-none overflow-visible"
                        >
                          <defs>
                            <linearGradient id="parentMotorLineGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#1D4E89" stopOpacity="0.24" />
                              <stop offset="100%" stopColor="#1D4E89" stopOpacity="0.0" />
                            </linearGradient>
                          </defs>

                          {[0.25, 0.5, 0.75].map((pct, idx) => {
                            const gy = padTop + plotH * pct;
                            const gVal = (yMax - pct * (yMax - yMin)).toFixed(1);
                            return (
                              <g key={idx}>
                                <line
                                  x1={padLeft}
                                  y1={gy}
                                  x2={padLeft + plotW}
                                  y2={gy}
                                  stroke="#DCE4EE"
                                  strokeWidth="1"
                                  strokeDasharray="2 2"
                                />
                                <text
                                  x={padLeft - 6}
                                  y={gy + 3}
                                  fontSize="8.5"
                                  fill="#627D98"
                                  textAnchor="end"
                                >
                                  {gVal}
                                </text>
                              </g>
                            );
                          })}

                          <line
                            x1={padLeft}
                            y1={padTop + plotH}
                            x2={padLeft + plotW}
                            y2={padTop + plotH}
                            stroke="#BCCCDC"
                            strokeWidth="1"
                          />

                          {points.length > 1 && <path d={areaD} fill="url(#parentMotorLineGrad)" />}

                          <path
                            d={pathD}
                            fill="none"
                            stroke="#1D4E89"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />

                          {points.map((pt, idx) => (
                            <g key={idx}>
                              <line
                                x1={pt.x}
                                y1={pt.y}
                                x2={pt.x}
                                y2={padTop + plotH}
                                stroke="#DCE4EE"
                                strokeWidth="1"
                                strokeDasharray="2 2"
                              />
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r="5"
                                fill="#1D4E89"
                                stroke="#ffffff"
                                strokeWidth="2.5"
                              />
                              <rect
                                x={pt.x - 24}
                                y={pt.y - 22}
                                width="48"
                                height="15"
                                rx="4"
                                fill="#0F2744"
                              />
                              <text
                                x={pt.x}
                                y={pt.y - 11.5}
                                textAnchor="middle"
                                fontSize="8.5"
                                fontWeight="bold"
                                fill="#ffffff"
                                fontFamily="monospace"
                              >
                                {pt.numericValue} {pt.unit}
                              </text>
                              <text
                                x={pt.x}
                                y={padTop + plotH + 15}
                                textAnchor="middle"
                                fontSize="9"
                                fontWeight="bold"
                                fill="#0F2744"
                              >
                                Tes #{idx + 1}
                              </text>
                              <text
                                x={pt.x}
                                y={padTop + plotH + 27}
                                textAnchor="middle"
                                fontSize="8.5"
                                fill="#475D78"
                              >
                                {pt.date}
                              </text>
                            </g>
                          ))}
                        </svg>
                      </div>
                    );
                  })()}
                </div>

                {/* Riwayat Pengukuran Kronologis */}
                <div className="space-y-3">
                  <p className="text-[11px] font-bold text-[#475D78] uppercase tracking-[0.12em]">
                    Rincian Pengujian Kronologis:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {records.map((rec, idx) => {
                      const priorRec = idx > 0 ? records[idx - 1] : null;
                      const diff = priorRec ? rec.numericValue - priorRec.numericValue : null;
                      const improved = diff !== null && (currentProto?.lowerIsBetter ? diff < 0 : diff > 0);

                      return (
                        <div
                          key={rec.id}
                          className="p-4 rounded-2xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between text-[#475D78]">
                            <span className="font-bold text-[#0F2744]">Tes #{idx + 1}</span>
                            <span className="font-mono cfa-tabular">{rec.date}</span>
                          </div>

                          <div className="flex items-baseline justify-between">
                            <div className="flex items-baseline gap-1">
                              <span className="font-display text-2xl font-extrabold text-[#0F2744] font-mono cfa-tabular">
                                {rec.numericValue}
                              </span>
                              <span className="text-xs text-[#475D78] font-bold">{rec.unit}</span>
                            </div>

                            {diff !== null && (
                              <span
                                className={`text-[11px] font-bold cfa-tabular ${
                                  improved ? 'text-[#1D4E89]' : 'text-[#1D4E89]'
                                }`}
                              >
                                {diff > 0 ? `+${diff.toFixed(2)}` : diff.toFixed(2)}
                              </span>
                            )}
                          </div>

                          {rec.notes ? (
                            <p className="text-[11px] text-[#475D78] italic bg-white p-2.5 rounded-xl border border-[#DCE4EE]">
                              {rec.notes}
                            </p>
                          ) : (
                            <p className="text-[11px] text-[#627D98] italic">
                              Kondisi: {rec.executionCondition || 'Sesi latihan reguler'}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </EditorialSurface>
            );
          })()}
        </div>
      )}

      {/* SECTION D: RIWAYAT TES LENGKAP */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <EditorialSectionHeader
            eyebrow="Arsip Pengukuran"
            title="Semua Riwayat Tes Fisik yang Dipublikasikan"
            subtitle="Daftar lengkap hasil pengujian fisik, tanggal, satuan, dan catatan pelatih."
            action={
              <button
                type="button"
                onClick={() => setIsPrintModalOpen(true)}
                className="px-4 py-2 rounded-full bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Raport ke PDF</span>
              </button>
            }
          />

          {childPublishedMotorResults.length > 0 ? (
            <EditorialSurface className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#EEF4FB] text-[#0F2744] font-bold uppercase text-[10px] tracking-wider border-b border-[#C7D8EC]">
                    <tr>
                      <th className="py-3.5 px-4">Tanggal Tes</th>
                      <th className="py-3.5 px-4">Nama Tes Fisik</th>
                      <th className="py-3.5 px-4">Hasil Pengukuran</th>
                      <th className="py-3.5 px-4">Kondisi Lapangan</th>
                      <th className="py-3.5 px-4">Penguji</th>
                      <th className="py-3.5 px-4">Catatan Pelatih</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE4EE]/70 text-[#0F2744]">
                    {childPublishedMotorResults.map((result) => {
                      const testDef = motorTests.find((t) => t.id === result.testId);
                      return (
                        <tr key={result.id} className="hover:bg-[#F5F7FA]">
                          <td className="py-3.5 px-4 font-mono font-semibold text-[#0F2744] cfa-tabular">
                            {result.date}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-bold text-[#0F2744] block">
                              {testDef?.name || result.testId}
                            </span>
                            <span className="text-[10px] text-[#475D78]">
                              {testDef?.category || '-'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 cfa-tabular">
                            <span className="text-sm font-extrabold text-[#1D4E89] font-mono">
                              {result.numericValue}
                            </span>{' '}
                            <span className="text-[#475D78] font-bold">{result.unit}</span>
                          </td>
                          <td className="py-3.5 px-4 text-[#475D78]">
                            {result.executionCondition || 'Lapangan Rumput'}
                          </td>
                          <td className="py-3.5 px-4 text-[#475D78]">
                            {result.testerName || 'Staf Pelatih'}
                          </td>
                          <td className="py-3.5 px-4 text-[#475D78] italic">
                            {result.notes || '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </EditorialSurface>
          ) : (
            <EditorialSurface className="p-12 text-center text-xs text-[#475D78] italic">
              Belum ada riwayat tes fisik yang dipublikasikan oleh pelatih untuk atlet ini.
            </EditorialSurface>
          )}
        </div>
      )}

      {/* SECTION D2: KALENDER AKADEMI REAL-TIME */}
      {activeTab === 'calendar' && (
        <ParentAcademyCalendarSection
          childTeamId={activeChild?.teamId || null}
          linkedTeamIds={Array.from(linkedTeamIds)}
          childTeamName={activeTeam?.name || null}
        />
      )}

      {/* SECTION E: JADWAL LATIHAN, KEHADIRAN & BEBAN LATIHAN */}
      {activeTab === 'attendance' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <EditorialMetricTile
              label="Persentase Hadir"
              value={`${attendanceStats.percentage}%`}
              tone="ice"
              footnote={`${attendanceStats.attended + attendanceStats.late} dari ${attendanceStats.totalSessions} sesi`}
            />
            <EditorialMetricTile
              label="Waktu di Lapangan"
              value={attendanceStats.totalMinutes}
              unit="Menit"
              tone="white"
              footnote="Total durasi aktif latihan"
            />
            <EditorialMetricTile
              label="Beban Latihan (RPE)"
              value={trainingLoadStats.totalLoad}
              unit="AU"
              tone="warm"
              footnote="Akumulasi volume & intensitas"
            />
          </div>

          <EditorialSurface className="p-5 sm:p-6 space-y-4">
            <EditorialSectionHeader
              eyebrow="Kalender Latihan Anak"
              title={`Jadwal Latihan ${activeTeam?.name || 'Tim Ananda'}`}
              subtitle="Sinkron langsung dengan jadwal latihan yang dibuat pelatih agar orang tua selalu siap dan ingat jam latihan."
              action={
                <button
                  type="button"
                  onClick={() => setActiveTab('calendar')}
                  className="px-3.5 py-1.5 rounded-full bg-[#EEF4FB] hover:bg-[#DCE9F8] border border-[#C7D8EC] text-[#0F2744] text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
                >
                  Lihat Kalender Bulanan
                </button>
              }
            />

            {upcomingChildSessions.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {upcomingChildSessions.map((ses) => {
                  const isToday = normalizeDateIso(ses.date) === todayIso;
                  const teamObj = (teams || []).find((t) => t.id === ses.teamId);
                  return (
                    <div
                      key={ses.id}
                      className={`p-4 rounded-2xl border space-y-2.5 ${
                        isToday
                          ? 'bg-[#FFF7F1] border-[#F47721]'
                          : 'bg-[#F5F7FA] border-[#DCE4EE]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span
                            className={`text-[10px] font-extrabold uppercase tracking-wider block ${
                              isToday ? 'text-[#C2540A]' : 'text-[#1D4E89]'
                            }`}
                          >
                            {isToday ? 'HARI INI ADA LATIHAN' : formatIndonesianDate(ses.date, 'full')}
                            {' · '}
                            {ses.teamId === 'all' ? 'Semua Tim' : teamObj?.name || 'Tim'}
                          </span>
                          <h4 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744] mt-0.5">
                            {ses.focus}
                          </h4>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold shrink-0 cfa-tabular ${
                            isToday
                              ? 'bg-[#F47721] text-white'
                              : 'bg-white border border-[#DCE4EE] text-[#0F2744]'
                          }`}
                        >
                          {ses.time}
                        </span>
                      </div>

                      {ses.objective && (
                        <p className="text-xs text-[#475D78] leading-relaxed">{ses.objective}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475D78] pt-1 border-t border-[#DCE4EE]/70">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#1D4E89]" />
                          <strong className="text-[#0F2744]">{ses.location || 'Lapangan Utama'}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-[#1D4E89]" />
                          <span>{ses.coachName || 'Staf Pelatih'}</span>
                        </span>
                        {ses.equipment && (
                          <span className="inline-flex items-center gap-1">
                            <ClipboardList className="w-3.5 h-3.5 text-[#1D4E89]" />
                            <span>{ses.equipment}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 rounded-2xl bg-[#F5F7FA] border border-dashed border-[#DCE4EE] text-center space-y-1.5">
                <CheckCircle2 className="w-6 h-6 text-[#1D4E89] mx-auto" />
                <p className="text-xs font-bold text-[#0F2744]">
                  Belum ada jadwal latihan mendatang untuk tim ini
                </p>
                <p className="text-[11px] text-[#475D78]">
                  Begitu pelatih memublikasikan sesi latihan baru, jadwal akan langsung muncul otomatis di sini.
                </p>
              </div>
            )}
          </EditorialSurface>

          {/* Riwayat & Input RPE Sesi Latihan */}
          <EditorialSurface className="p-5 sm:p-6 space-y-4">
            <EditorialSectionHeader
              eyebrow="Evaluasi Intensitas Latihan"
              title={`Input & Riwayat RPE — ${activeChild?.nickname || activeChild?.fullName || 'Atlet'}`}
              subtitle="Bantu pelatih memantau tingkat kelelahan anak dengan mengisi skala RPE 0–10 setelah sesi latihan selesai."
            />

            {rpeEligibleChildSessions.length > 0 && activeChild ? (
              <div className="divide-y divide-[#DCE4EE] border border-[#DCE4EE] rounded-2xl overflow-hidden bg-white">
                {rpeEligibleChildSessions.map((ses) => {
                  const isToday = normalizeDateIso(ses.date) === todayIso;
                  const existingTl = trainingLoadBySessionPlayer.get(`${ses.id}::${activeChild.id}`);
                  const hasRpe =
                    existingTl !== undefined &&
                    typeof existingTl.rpe === 'number' &&
                    existingTl.rpe >= 0;
                  const elig = isSessionEligibleForParentRpe(ses);
                  const rpeInfo = hasRpe ? RPE_DESCRIPTIONS[existingTl.rpe!] : null;
                  const auVal = hasRpe
                    ? existingTl.trainingLoad ?? existingTl.actualDurationMinutes * existingTl.rpe!
                    : null;

                  return (
                    <div
                      key={ses.id}
                      className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isToday ? 'bg-[#FFF7F1]/75' : 'hover:bg-[#F5F7FA]'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          {hasRpe ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10px]">
                              Submitted
                            </span>
                          ) : elig.eligible ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10px]">
                              Pending
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 font-bold text-[10px]">
                              Belum Selesai
                            </span>
                          )}
                          <span
                            className={`font-extrabold uppercase tracking-wider ${
                              isToday ? 'text-[#C2540A]' : 'text-[#1D4E89]'
                            }`}
                          >
                            {isToday ? 'Hari Ini' : formatIndonesianDate(ses.date, 'full')}
                          </span>
                          <span className="text-[#627D98] font-mono">{ses.time || '-'}</span>
                          <span className="text-[#627D98]">· {ses.location || 'Lapangan Utama'}</span>
                        </div>
                        <h4 className="font-display text-sm font-extrabold text-[#0F2744] truncate">
                          {ses.focus}
                        </h4>
                        {hasRpe ? (
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#475D78]">
                            <span className="font-bold text-[#0F2744]">
                              {rpeInfo?.emoji} RPE {existingTl.rpe}/10 ({rpeInfo?.label})
                            </span>
                            <span className="font-mono font-bold text-[#1D4E89] cfa-tabular">
                              {auVal} AU ({existingTl.actualDurationMinutes} m)
                            </span>
                            <span className="text-[#627D98]">
                              ·{' '}
                              {existingTl.rpeSubmittedByRole === 'parent'
                                ? `Diisi Wali${existingTl.rpeSubmittedByName ? ` (${existingTl.rpeSubmittedByName})` : ''}`
                                : 'Dicatat Pelatih'}
                            </span>
                            {existingTl.playerResponseNotes && (
                              <span className="italic text-[#334E68] block w-full mt-0.5">
                                “{existingTl.playerResponseNotes}”
                              </span>
                            )}
                          </div>
                        ) : elig.eligible ? (
                          <p className="text-[11px] text-[#C2540A] font-medium">
                            RPE belum diisi — ketuk tombol di samping untuk melaporkan kondisi anak.
                          </p>
                        ) : (
                          <p className="text-[11px] text-[#627D98]">
                            {elig.reason || 'Menunggu sesi latihan selesai.'}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setRpeModalTarget({ session: ses, player: activeChild })}
                        disabled={!hasRpe && !elig.eligible}
                        className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 self-start sm:self-center ${
                          hasRpe
                            ? 'bg-[#EEF4FB] hover:bg-[#DCE9F8] border border-[#C7D8EC] text-[#0F2744] cursor-pointer'
                            : elig.eligible
                            ? 'bg-[#F47721] hover:bg-[#D96312] text-white cursor-pointer'
                            : 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {hasRpe ? <Lock className="w-3.5 h-3.5" /> : elig.eligible ? <Smile className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                        <span>{hasRpe ? 'Lihat Detail' : elig.eligible ? 'Isi RPE' : 'Belum Selesai'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 rounded-2xl bg-[#F5F7FA] border border-dashed border-[#DCE4EE] text-center space-y-1.5">
                <Activity className="w-6 h-6 text-[#1D4E89] mx-auto" />
                <p className="text-xs font-bold text-[#0F2744]">
                  Belum ada sesi latihan hari ini atau sebelumnya
                </p>
                <p className="text-[11px] text-[#475D78]">
                  Form pengisian RPE akan otomatis muncul di sini saat ada jadwal latihan untuk tim anak.
                </p>
              </div>
            )}
          </EditorialSurface>
        </div>
      )}

      {/* MODALS */}
      {activeChild && (
        <>
          <ParentChildEditModal
            player={activeChild}
            isOpen={isEditModalOpen}
            onClose={() => setIsEditModalOpen(false)}
          />

          <ParentReportPrintModal
            player={activeChild}
            team={activeTeam || undefined}
            isOpen={isPrintModalOpen}
            onClose={() => setIsPrintModalOpen(false)}
          />
        </>
      )}

      <ParentLinkChildModal
        isOpen={isLinkModalOpen}
        onClose={() => setIsLinkModalOpen(false)}
        onLinked={() => setIsLinkModalOpen(false)}
      />

      <ParentAddAthleteModal
        isOpen={isAddAthleteModalOpen}
        onClose={() => setIsAddAthleteModalOpen(false)}
        onAdded={(newId) => setSelectedChildId(newId)}
      />

      <ParentRpeModal
        isOpen={Boolean(rpeModalTarget)}
        onClose={() => setRpeModalTarget(null)}
        session={rpeModalTarget?.session || null}
        player={rpeModalTarget?.player || null}
        existingLoad={
          rpeModalTarget
            ? trainingLoadBySessionPlayer.get(
                `${rpeModalTarget.session.id}::${rpeModalTarget.player.id}`
              ) || null
            : null
        }
        attendance={
          rpeModalTarget
            ? attendanceBySessionPlayer.get(
                `${rpeModalTarget.session.id}::${rpeModalTarget.player.id}`
              ) || null
            : null
        }
        isToday={rpeModalTarget?.session.date === todayIso}
      />
    </div>
  );
};
