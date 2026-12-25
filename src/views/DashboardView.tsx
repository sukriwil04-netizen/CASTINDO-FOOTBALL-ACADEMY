import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  CalendarCheck,
  Activity,
  ClipboardList,
  Target,
  TrendingUp,
  Award,
  AlertCircle,
  Calendar,
  CalendarDays,
  Clock,
  ArrowRight,
  Plus,
  CheckCircle2,
  Trophy,
  SlidersHorizontal,
  BarChart3,
  FileText,
  Search,
  MapPin,
  LogIn,
  LogOut,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Compass,
} from 'lucide-react';
import { useData } from '../context/DataContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import type { PlayerCategory } from '../types/database.ts';
import {
  ALL_GROUPS_LABEL,
  COACH_ASSIGNMENT_OPTIONS,
  PLAYER_CATEGORIES,
  PLAYER_CATEGORY_META,
  countPlayersByCategory,
  formatPlayerCategoryLabel,
  getPlayerCategoryId,
  getSessionCategoryDisplayMeta,
  resolveCoachScope,
  resolvePlayerCategory,
} from '../utils/playerCategories.ts';
import { formatIndonesianDate } from '../utils/formatters.ts';
import { formatUserErrorMessage } from '../utils/errorFormatter.ts';
import {
  buildMonthCalendarGrid,
  buildWeeklyCalendarDays,
  calculateMonthlySessionProgress,
  calculatePlayerAttendanceSummary,
  collectUnifiedCalendarItems,
  getWibNowParts,
  matchesSessionScope,
} from '../utils/academyAnalytics.ts';
import { NavTab } from '../components/navigation/Sidebar.tsx';
import {
  EditorialMetricTile,
  EditorialSectionHeader,
  EditorialSurface,
  PitchSchematicGraphic,
} from '../components/ui/EditorialPrimitives.tsx';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
  onOpenPlayerDetail?: (playerId: string) => void;
  onNavigateToAttendance?: (sessionId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onOpenPlayerDetail,
  onNavigateToAttendance,
}) => {
  const {
    players,
    activePlayers,
    sessions,
    attendanceRecords,
    trainingLoads,
    evaluations,
    ltadGoals,
    promotionReviews,
    matches,
    academyEvents,
    coachAttendances,
    saveCoachAttendance,
    teams,
    selectedTeamId,
    setSelectedTeamId,
    selectedBirthYear,
    setSelectedBirthYear,
    selectedDateRange,
    setSelectedDateRange,
    isLoading,
  } = useData();

  const { canManagePlayers, canManageSessions, isAdmin, isCoach, currentUser } = useAuth();
  const [individualPlayerId, setIndividualPlayerId] = useState<string>('all');
  const [selectedPlayerCategory, setSelectedPlayerCategory] = useState<'all' | PlayerCategory>('all');
  const [squadSearch, setSquadSearch] = useState<string>('');
  const [wibNow, setWibNow] = useState(() => getWibNowParts());
  const [calendarViewMode, setCalendarViewMode] = useState<'weekly' | 'monthly'>('weekly');
  const [calYearMonth, setCalYearMonth] = useState<{ year: number; month: number }>(() => {
    const initial = getWibNowParts();
    return { year: initial.year, month: initial.month };
  });
  const [selectedCalDate, setSelectedCalDate] = useState<string>(() => getWibNowParts().dateIso);
  const [isCheckingCoach, setIsCheckingCoach] = useState(false);
  const [coachCheckNotice, setCoachCheckNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setWibNow(getWibNowParts());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const coachScope = resolveCoachScope(currentUser);
  const coachScopedTeamId = !isAdmin && isCoach ? coachScope.legacyTeamId : null;
  const coachScopedCategory = !isAdmin && isCoach ? coachScope.category : null;
  const isCoachScopeLocked = Boolean(coachScopedCategory || coachScopedTeamId);

  const effectiveCategorySelection: 'all' | PlayerCategory =
    coachScopedCategory || selectedPlayerCategory;

  const effectiveScopeFilter = coachScopedCategory
    ? getPlayerCategoryId(coachScopedCategory)
    : coachScopedTeamId
    ? coachScopedTeamId
    : effectiveCategorySelection !== 'all'
    ? getPlayerCategoryId(effectiveCategorySelection)
    : 'all';

  useEffect(() => {
    if (coachScopedCategory && selectedPlayerCategory !== coachScopedCategory) {
      setSelectedPlayerCategory(coachScopedCategory);
      setIndividualPlayerId('all');
    } else if (!coachScopedCategory && !coachScopedTeamId && selectedTeamId !== 'all') {
      // Clear any stale legacy team selection for unrestricted coaches/admins
      setSelectedTeamId('all');
    }
  }, [coachScopedCategory, coachScopedTeamId, selectedPlayerCategory, selectedTeamId, setSelectedTeamId]);

  const birthYearOptions = useMemo(() => {
    const years = new Set<number>([2012, 2014, 2015, 2016, 2017, 2018, 2019, 2020]);
    activePlayers.forEach((p) => {
      if (typeof p.birthYear === 'number' && p.birthYear >= 1990 && p.birthYear <= 2100) {
        years.add(p.birthYear);
      }
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [activePlayers]);

  const categoryBasePlayers = useMemo(() => {
    return activePlayers.filter((p) => {
      if (coachScopedTeamId && p.teamId !== coachScopedTeamId) return false;
      if (selectedBirthYear !== 'all' && String(p.birthYear) !== selectedBirthYear) return false;
      return true;
    });
  }, [activePlayers, coachScopedTeamId, selectedBirthYear]);

  const playerCategoryCounts = useMemo(
    () => countPlayersByCategory(categoryBasePlayers),
    [categoryBasePlayers]
  );

  // Players matching active group/category and birth year (used to scope individual selector)
  const scopedRosterPlayers = useMemo(() => {
    return categoryBasePlayers.filter((p) => {
      if (
        effectiveCategorySelection !== 'all' &&
        resolvePlayerCategory(p).category !== effectiveCategorySelection
      ) {
        return false;
      }
      return true;
    });
  }, [categoryBasePlayers, effectiveCategorySelection]);

  // Ensure selected individual player stays valid when scope/category/birth year changes
  useEffect(() => {
    if (
      individualPlayerId !== 'all' &&
      !scopedRosterPlayers.some((p) => p.id === individualPlayerId)
    ) {
      setIndividualPlayerId('all');
    }
  }, [individualPlayerId, scopedRosterPlayers]);

  // Filter players based on active scope, category, birth year & individual selection
  const filteredPlayers = useMemo(() => {
    if (individualPlayerId === 'all') return scopedRosterPlayers;
    return scopedRosterPlayers.filter((p) => p.id === individualPlayerId);
  }, [scopedRosterPlayers, individualPlayerId]);

  const squadPreviewPlayers = useMemo(() => {
    const q = squadSearch.trim().toLowerCase();
    return filteredPlayers.filter((p) => {
      if (!q) return true;
      return (
        (p.fullName || '').toLowerCase().includes(q) ||
        (p.nickname || '').toLowerCase().includes(q) ||
        (p.id || '').toLowerCase().includes(q) ||
        (p.primaryPosition || '').toLowerCase().includes(q)
      );
    });
  }, [filteredPlayers, squadSearch]);

  // Filter sessions based on active category/legacy scope & date range
  const filteredSessions = useMemo(() => {
    const now = Date.now();
    const cutoff =
      selectedDateRange === 'last_30'
        ? now - 30 * 24 * 60 * 60 * 1000
        : selectedDateRange === 'last_90'
        ? now - 90 * 24 * 60 * 60 * 1000
        : null;

    return sessions.filter((s) => {
      if (!s) return false;
      if (!matchesSessionScope(s, effectiveScopeFilter, { includeAll: true })) return false;
      if (cutoff && s.date) {
        const ts = new Date(s.date).getTime();
        if (!Number.isNaN(ts) && ts < cutoff) return false;
      }
      return true;
    });
  }, [sessions, effectiveScopeFilter, selectedDateRange]);

  const completedSessions = useMemo(
    () => filteredSessions.filter((s) => s.status === 'completed'),
    [filteredSessions]
  );

  const recentSessionsList = useMemo(
    () =>
      [...filteredSessions]
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
        .slice(0, 4),
    [filteredSessions]
  );

  // Filter matches based on active category/legacy scope
  const filteredMatches = useMemo(() => {
    return (matches || [])
      .filter((m) => {
        if (!m) return false;
        if (effectiveScopeFilter === 'all') return true;
        return !m.teamId || m.teamId === 'all' || m.teamId === effectiveScopeFilter;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [matches, effectiveScopeFilter]);

  // Next scheduled training session
  const nextSession = useMemo(() => {
    const scheduled = sessions.filter((s) => {
      if (!s) return false;
      if (!matchesSessionScope(s, effectiveScopeFilter, { includeAll: true })) return false;
      return s.status === 'scheduled';
    });
    return scheduled.sort((a, b) => (a.date || '').localeCompare(b.date || ''))[0] || null;
  }, [sessions, effectiveScopeFilter]);

  // Overall attendance breakdown across filtered players & completed sessions
  const attendanceOverview = useMemo(() => {
    if (filteredPlayers.length === 0 || completedSessions.length === 0) {
      return { rate: 0, present: 0, late: 0, absentOrExcused: 0, total: 0 };
    }
    const sessionIds = new Set(completedSessions.map((s) => s.id));
    const playerIds = new Set(filteredPlayers.map((p) => p.id));

    const records = attendanceRecords.filter(
      (a) => sessionIds.has(a.sessionId) && playerIds.has(a.playerId)
    );

    if (records.length === 0) {
      return { rate: 0, present: 0, late: 0, absentOrExcused: 0, total: 0 };
    }
    const present = records.filter((r) => r.status === 'present').length;
    const late = records.filter((r) => r.status === 'late').length;
    const absentOrExcused = records.length - present - late;
    const rate = Math.round(((present + late) / records.length) * 100);
    return { rate, present, late, absentOrExcused, total: records.length };
  }, [filteredPlayers, completedSessions, attendanceRecords]);

  // Training Load summary
  const trainingLoadSummary = useMemo(() => {
    const playerIds = new Set(filteredPlayers.map((p) => p.id));
    const relevantLoads = trainingLoads.filter(
      (tl) =>
        playerIds.has(tl.playerId) &&
        tl.rpe !== null &&
        tl.rpe !== undefined &&
        tl.rpe >= 0 &&
        tl.trainingLoad !== null &&
        tl.trainingLoad !== undefined
    );

    const totalAu = relevantLoads.reduce((sum, tl) => sum + (tl.trainingLoad || 0), 0);
    const avgAuPerSession = relevantLoads.length > 0 ? Math.round(totalAu / relevantLoads.length) : 0;
    const avgRpe =
      relevantLoads.length > 0
        ? (relevantLoads.reduce((sum, tl) => sum + (tl.rpe || 0), 0) / relevantLoads.length).toFixed(1)
        : '0.0';

    const recentBars = [...completedSessions]
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
      .slice(-6)
      .map((s) => {
        const sLoads = relevantLoads.filter((tl) => tl.sessionId === s.id);
        const avgAu =
          sLoads.length > 0
            ? Math.round(sLoads.reduce((sum, tl) => sum + (tl.trainingLoad || 0), 0) / sLoads.length)
            : 0;
        return { id: s.id, date: s.date, focus: s.focus, avgAu };
      });

    return { totalAu, avgAuPerSession, avgRpe, count: relevantLoads.length, recentBars };
  }, [filteredPlayers, trainingLoads, completedSessions]);

  // Players needing evaluation (> 30 days without evaluation or never evaluated)
  const pendingEvaluationPlayers = useMemo(() => {
    const now = new Date().getTime();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

    return filteredPlayers.filter((p) => {
      const playerEvals = evaluations.filter((e) => e.playerId === p.id);
      if (playerEvals.length === 0) return true;
      const latest = Math.max(...playerEvals.map((e) => new Date(e.date).getTime()));
      return latest < thirtyDaysAgo;
    });
  }, [filteredPlayers, evaluations]);

  // LTAD counts
  const ltadSummary = useMemo(() => {
    const playerIds = new Set(filteredPlayers.map((p) => p.id));
    const relevant = ltadGoals.filter((g) => playerIds.has(g.playerId));

    const inProgress = relevant.filter((g) => g.status === 'Berjalan' || g.status === 'Berkembang').length;
    const achieved = relevant.filter((g) => g.status === 'Tercapai').length;
    const needsReview = relevant.filter((g) => g.status === 'Perlu Ditinjau').length;
    const notStarted = relevant.filter((g) => g.status === 'Belum Mulai').length;

    return { total: relevant.length, inProgress, achieved, needsReview, notStarted };
  }, [filteredPlayers, ltadGoals]);

  // Promotion Readiness candidates
  const promotionSummary = useMemo(() => {
    const playerIds = new Set(filteredPlayers.map((p) => p.id));
    const reviews = promotionReviews.filter((r) => playerIds.has(r.playerId));
    const readyForObservation = reviews.filter((r) => r.recommendation === 'Siap Mengikuti Sesi Observasi Tim A');
    const discussStaff = reviews.filter((r) => r.recommendation === 'Direkomendasikan untuk Dibahas dengan Staf');
    return {
      totalReviewed: reviews.length,
      readyCount: readyForObservation.length,
      discussCount: discussStaff.length,
      recentCandidates: reviews.slice(0, 3),
    };
  }, [filteredPlayers, promotionReviews]);

  // Average Technical & Tactical scores
  const evalDomainAverages = useMemo(() => {
    const playerIds = new Set(filteredPlayers.map((p) => p.id));
    const evals = evaluations.filter((e) => playerIds.has(e.playerId));
    if (evals.length === 0) return null;

    const calcAvg = (getter: (e: (typeof evals)[0]) => number | null) => {
      const valid = evals.map(getter).filter((val): val is number => val !== null);
      if (valid.length === 0) return null;
      return (valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(1);
    };

    return {
      dribbling: calcAvg((e) => e.dribblingScore),
      passing: calcAvg((e) => e.passingScore),
      control: calcAvg((e) => e.ballControlScore),
      oneVsOne: calcAvg((e) => e.oneVsOneScore),
      space: calcAvg((e) => e.spaceUtilizationScore),
      decision: calcAvg((e) => e.decisionMakingScore),
      bodyOrientation: calcAvg((e) => e.bodyOrientationScore),
      understanding7v7: calcAvg((e) => e.understanding7v7Score),
    };
  }, [filteredPlayers, evaluations]);

  const activeTeamName = coachScopedCategory
    ? formatPlayerCategoryLabel(coachScopedCategory)
    : coachScopedTeamId
    ? teams.find((t) => t.id === coachScopedTeamId)?.name || coachScopedTeamId
    : effectiveCategorySelection !== 'all'
    ? formatPlayerCategoryLabel(effectiveCategorySelection)
    : 'Seluruh Akademi';

  const activeScopeBannerLabel = coachScopedCategory
    ? formatPlayerCategoryLabel(coachScopedCategory).toUpperCase()
    : coachScopedTeamId
    ? (teams.find((t) => t.id === coachScopedTeamId)?.name || coachScopedTeamId).toUpperCase()
    : effectiveCategorySelection !== 'all'
    ? formatPlayerCategoryLabel(effectiveCategorySelection).toUpperCase()
    : 'SELURUH AKADEMI';

  const handleSquadDropdownChange = (val: string) => {
    if (isCoachScopeLocked) return;
    if (val === 'all') {
      setSelectedPlayerCategory('all');
      setSelectedTeamId('all');
    } else {
      const matched = COACH_ASSIGNMENT_OPTIONS.find((opt) => opt.value === val);
      if (matched && matched.category !== 'ALL') {
        setSelectedPlayerCategory(matched.category);
        setSelectedTeamId('all');
      }
    }
    setIndividualPlayerId('all');
  };

  const isEmptyDatabase = players.length === 0;
  const maxSessionBarAu = Math.max(
    500,
    ...trainingLoadSummary.recentBars.map((b) => b.avgAu)
  );

  // Operational Coach Portal Metrics (live Firestore data, strictly separated player vs coach attendance)
  const todaySessions = useMemo(() => {
    return (sessions || [])
      .filter((s) => {
        if (!s || s.date !== wibNow.dateIso) return false;
        return matchesSessionScope(s, effectiveScopeFilter, { includeAll: true });
      })
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  }, [sessions, wibNow.dateIso, effectiveScopeFilter]);

  const todayCoachAttendance = useMemo(() => {
    if (!currentUser?.id) return null;
    return (
      (coachAttendances || []).find(
        (rec) => rec.coachId === currentUser.id && rec.date === wibNow.dateIso
      ) || null
    );
  }, [coachAttendances, currentUser?.id, wibNow.dateIso]);

  const monthlySessionProgress = useMemo(
    () => calculateMonthlySessionProgress(sessions, teams, effectiveScopeFilter, wibNow.monthKey),
    [sessions, teams, effectiveScopeFilter, wibNow.monthKey]
  );

  const playerMonthAttendance = useMemo(
    () =>
      calculatePlayerAttendanceSummary(
        sessions,
        attendanceRecords,
        players,
        effectiveScopeFilter,
        wibNow.monthKey
      ),
    [sessions, attendanceRecords, players, effectiveScopeFilter, wibNow.monthKey]
  );

  const playerOverallAttendance = useMemo(
    () =>
      calculatePlayerAttendanceSummary(
        sessions,
        attendanceRecords,
        players,
        effectiveScopeFilter
      ),
    [sessions, attendanceRecords, players, effectiveScopeFilter]
  );

  const unifiedCalendarItems = useMemo(
    () => collectUnifiedCalendarItems(sessions, matches, academyEvents, effectiveScopeFilter),
    [sessions, matches, academyEvents, effectiveScopeFilter]
  );

  const calendarItemsByDate = useMemo(() => {
    const map = new Map<string, typeof unifiedCalendarItems>();
    unifiedCalendarItems.forEach((item) => {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    });
    return map;
  }, [unifiedCalendarItems]);

  const weeklyDays = useMemo(() => buildWeeklyCalendarDays(wibNow.dateIso), [wibNow.dateIso]);
  const monthlyCells = useMemo(
    () => buildMonthCalendarGrid(calYearMonth.year, calYearMonth.month),
    [calYearMonth.year, calYearMonth.month]
  );
  const selectedDayItems = useMemo(
    () => calendarItemsByDate.get(selectedCalDate) || [],
    [calendarItemsByDate, selectedCalDate]
  );

  const activeUpcomingEventsCount = useMemo(
    () =>
      (academyEvents || []).filter(
        (ev) => ev.status === 'scheduled' && ev.date >= wibNow.dateIso
      ).length,
    [academyEvents, wibNow.dateIso]
  );

  const handleQuickCoachCheckInOut = async () => {
    if (!currentUser || isCheckingCoach) return;
    setIsCheckingCoach(true);
    setCoachCheckNotice(null);
    try {
      const firstTodaySession = todaySessions.find((s) => s.status !== 'cancelled') || todaySessions[0];
      if (!todayCoachAttendance) {
        const recordId = `ca-${wibNow.dateIso}-${currentUser.id}`;
        await saveCoachAttendance(
          {
            coachId: currentUser.id,
            coachName: currentUser.name,
            date: wibNow.dateIso,
            teamId: effectiveScopeFilter,
            sessionId: firstTodaySession?.id || '',
            location: firstTodaySession?.location || 'Lapangan Utama Castindo',
            status: 'present',
            checkInTime: wibNow.hhmm,
            notes: firstTodaySession
              ? `Check-in cepat sesi: ${firstTodaySession.focus}`
              : 'Check-in harian pelatih via Dashboard',
          },
          recordId
        );
        setCoachCheckNotice(`Presensi masuk tercatat pada ${wibNow.hhmm} WIB.`);
      } else if (!todayCoachAttendance.checkOutTime) {
        await saveCoachAttendance(
          {
            ...todayCoachAttendance,
            checkOutTime: wibNow.hhmm,
          },
          todayCoachAttendance.id
        );
        setCoachCheckNotice(`Presensi keluar tercatat pada ${wibNow.hhmm} WIB.`);
      }
    } catch (err) {
      setCoachCheckNotice(formatUserErrorMessage(err, 'Gagal mencatat presensi pelatih.'));
    } finally {
      setIsCheckingCoach(false);
    }
  };

  const monthTitleLabel = useMemo(() => {
    const names = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
    ];
    return `${names[Math.max(0, calYearMonth.month - 1)] || ''} ${calYearMonth.year}`;
  }, [calYearMonth]);

  const handleShiftMonth = (delta: number) => {
    setCalYearMonth((prev) => {
      const d = new Date(Date.UTC(prev.year, prev.month - 1 + delta, 1));
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
    });
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* 1. COMPACT EDITORIAL FILTER TOOLBAR */}
      <EditorialSurface className="p-3.5 sm:p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#475D78] pr-1">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#1D4E89]" />
              <span>Filter Skuad</span>
            </div>

            <select
              value={effectiveScopeFilter}
              onChange={(e) => handleSquadDropdownChange(e.target.value)}
              disabled={isCoachScopeLocked}
              aria-label="Filter kelompok pembinaan"
              className="px-3 py-1.5 text-xs font-semibold bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden cursor-pointer disabled:opacity-80"
            >
              {coachScopedTeamId ? (
                <option value={coachScopedTeamId}>
                  {teams.find((t) => t.id === coachScopedTeamId)?.name || coachScopedTeamId} (Tim Lama)
                </option>
              ) : coachScopedCategory ? (
                <option value={getPlayerCategoryId(coachScopedCategory)}>
                  {formatPlayerCategoryLabel(coachScopedCategory)}
                </option>
              ) : (
                COACH_ASSIGNMENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.value === 'all' ? ALL_GROUPS_LABEL : opt.label}
                  </option>
                ))
              )}
            </select>

            <select
              value={selectedBirthYear}
              onChange={(e) => setSelectedBirthYear(e.target.value)}
              aria-label="Filter tahun lahir"
              className="px-3 py-1.5 text-xs font-medium bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden cursor-pointer"
            >
              <option value="all">Semua Tahun Lahir</option>
              {birthYearOptions.map((y) => (
                <option key={y} value={String(y)}>
                  Kelahiran {y}
                </option>
              ))}
            </select>

            <select
              value={effectiveCategorySelection}
              onChange={(e) => {
                if (coachScopedCategory) return;
                setSelectedPlayerCategory(e.target.value as 'all' | PlayerCategory);
                setIndividualPlayerId('all');
              }}
              disabled={Boolean(coachScopedCategory)}
              aria-label="Filter kategori kelompok pemain"
              className="px-3 py-1.5 text-xs font-semibold bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden cursor-pointer disabled:opacity-80"
            >
              {!coachScopedCategory && <option value="all">Semua Kategori</option>}
              {(coachScopedCategory ? [coachScopedCategory] : PLAYER_CATEGORIES).map((cat) => (
                <option key={cat} value={cat}>
                  {formatPlayerCategoryLabel(cat)}
                </option>
              ))}
            </select>

            <select
              value={individualPlayerId}
              onChange={(e) => setIndividualPlayerId(e.target.value)}
              aria-label="Filter pemain individual"
              className="px-3 py-1.5 text-xs font-medium bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden cursor-pointer max-w-full sm:max-w-56"
            >
              <option value="all">Semua Pemain Individual</option>
              {scopedRosterPlayers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} ({p.id})
                </option>
              ))}
            </select>

            <select
              value={selectedDateRange}
              onChange={(e) => setSelectedDateRange(e.target.value)}
              aria-label="Filter rentang periode"
              className="px-3 py-1.5 text-xs font-medium bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden cursor-pointer"
            >
              <option value="all">Seluruh Periode</option>
              <option value="last_30">30 Hari Terakhir</option>
              <option value="last_90">90 Hari Terakhir</option>
            </select>
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-3 text-xs text-[#475D78] pt-2 lg:pt-0 border-t lg:border-t-0 border-[#DCE4EE]/70">
            <span>
              Cakupan: <strong className="text-[#0F2744]">{activeTeamName}</strong>
            </span>
            <span className="text-[#DCE4EE]">|</span>
            <span className="cfa-tabular">
              {isLoading ? 'Memuat...' : <><strong className="text-[#0F2744]">{filteredPlayers.length}</strong> atlet aktif</>}
            </span>
          </div>
        </div>
      </EditorialSurface>

      {/* 1.5 COACH PORTAL COMMAND STRIP: GREETING, WIB CLOCK, QUICK COACH CHECK-IN & TODAY SCHEDULE */}
      <section className="space-y-4">
        <div className="rounded-2xl bg-white border border-[#DCE4EE] p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                CASTINDO COACH PORTAL · {activeScopeBannerLabel}
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F2744] tracking-tight">
                {wibNow.greeting}, {currentUser?.name || 'Pelatih'}
              </h2>
              <p className="text-xs text-[#475D78]">
                {wibNow.dateLabel} · Pantau jadwal lapangan hari ini, presensi, dan target pembinaan bulanan.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              {/* Real-time WIB Digital Clock */}
              <div className="px-4 py-2.5 rounded-xl bg-[#0F2744] text-white flex items-center justify-between sm:justify-start gap-3">
                <Clock className="w-4 h-4 text-[#1D4E89] shrink-0" />
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-lg sm:text-xl font-extrabold tracking-tight cfa-tabular">
                    {wibNow.timeStr}
                  </span>
                  <span className="text-[11px] font-bold text-[#C7DCF2] whitespace-nowrap">
                    WIB
                  </span>
                </div>
              </div>

              {/* Quick Coach Check-In / Check-Out Button */}
              {!todayCoachAttendance ? (
                <button
                  type="button"
                  onClick={handleQuickCoachCheckInOut}
                  disabled={isCheckingCoach}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{isCheckingCoach ? 'Menyimpan...' : 'Check-In Pelatih Hari Ini'}</span>
                </button>
              ) : !todayCoachAttendance.checkOutTime ? (
                <button
                  type="button"
                  onClick={handleQuickCoachCheckInOut}
                  disabled={isCheckingCoach}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="cfa-tabular">
                    Masuk {todayCoachAttendance.checkInTime} · Check-Out
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('attendance')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#EEF4FB] hover:bg-[#E1ECF9] text-[#0F2744] border border-[#C7D8EC] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#1D4E89]" />
                  <span className="cfa-tabular">
                    Presensi Selesai ({todayCoachAttendance.checkInTime}–{todayCoachAttendance.checkOutTime})
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#F5F7FA] hover:bg-[#EEF4FB] border border-[#DCE4EE] text-[#0F2744] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Modul Presensi</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#1D4E89]" />
              </button>
            </div>
          </div>

          {coachCheckNotice && (
            <div className="mt-3 pt-3 border-t border-[#DCE4EE] flex items-center justify-between gap-2 text-xs text-[#0F2744]">
              <span className="font-semibold text-[#1D4E89]">{coachCheckNotice}</span>
              <button
                type="button"
                onClick={() => setCoachCheckNotice(null)}
                className="text-[11px] font-bold text-[#475D78] hover:text-[#0F2744] cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}
        </div>

        {/* 4 Live Operational KPI Cards (Monthly Sessions vs Target + Player Attendance Stats) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#475D78]">
                Sesi Bulan Ini vs Target
              </span>
              <ClipboardList className="w-4 h-4 text-[#1D4E89] shrink-0" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F2744] cfa-tabular">
                {monthlySessionProgress.completedCount} / {monthlySessionProgress.monthlyTarget}
              </span>
              <span className="text-xs font-bold text-[#1D4E89] cfa-tabular">
                ({monthlySessionProgress.completionPct}%)
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#EEF4FB] overflow-hidden">
              <div
                className="h-1.5 rounded-full bg-[#1D4E89] transition-all"
                style={{ width: `${monthlySessionProgress.completionPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[#475D78] cfa-tabular">
              Terjadwal bulan ini: <strong className="text-[#0F2744]">{monthlySessionProgress.scheduledCount} sesi</strong>
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#475D78]">
                Kehadiran Pemain (Bulan Ini)
              </span>
              <CalendarCheck className="w-4 h-4 text-[#1D4E89] shrink-0" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F2744] cfa-tabular">
                {playerMonthAttendance.totalRecords > 0
                  ? `${playerMonthAttendance.attendanceRate}%`
                  : `${playerOverallAttendance.attendanceRate}%`}
              </span>
              <span className="text-xs font-medium text-[#475D78]">
                {playerMonthAttendance.totalRecords > 0 ? 'bulan berjalan' : 'total riwayat'}
              </span>
            </div>
            <p className="text-[11px] text-[#475D78] cfa-tabular">
              Hadir penuh: <strong className="text-[#0F2744]">{playerMonthAttendance.totalRecords > 0 ? playerMonthAttendance.present : playerOverallAttendance.present}</strong> · Catatan: {playerMonthAttendance.totalRecords > 0 ? playerMonthAttendance.totalRecords : playerOverallAttendance.totalRecords}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#475D78]">
                Keterlambatan Pemain
              </span>
              <Clock className="w-4 h-4 text-[#1D4E89] shrink-0" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F2744] cfa-tabular">
                {playerMonthAttendance.totalRecords > 0
                  ? playerMonthAttendance.lateCount
                  : playerOverallAttendance.lateCount}
              </span>
              <span className="text-xs font-medium text-[#475D78]">kali terlambat</span>
            </div>
            <p className="text-[11px] text-[#475D78] cfa-tabular">
              Akumulasi semua periode: <strong className="text-[#0F2744]">{playerOverallAttendance.lateCount}</strong>
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#475D78]">
                Pemain Tidak Hadir
              </span>
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F2744] cfa-tabular">
                {playerMonthAttendance.totalRecords > 0
                  ? playerMonthAttendance.absentCount
                  : playerOverallAttendance.absentCount}
              </span>
              <span className="text-xs font-medium text-[#475D78]">absen tanpa keterangan</span>
            </div>
            <p className="text-[11px] text-[#475D78] cfa-tabular">
              Izin: <strong className="text-[#0F2744]">{playerMonthAttendance.totalRecords > 0 ? playerMonthAttendance.excused : playerOverallAttendance.excused}</strong> · Sakit: <strong className="text-[#0F2744]">{playerMonthAttendance.totalRecords > 0 ? playerMonthAttendance.sick : playerOverallAttendance.sick}</strong>
            </p>
          </div>
        </div>

        {/* Today's Training Schedule Card */}
        <EditorialSurface className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                Agenda Lapangan Hari Ini · {formatIndonesianDate(wibNow.dateIso, 'full')}
              </p>
              <h3 className="font-display text-lg font-extrabold text-[#0F2744] mt-0.5">
                Jadwal Latihan Hari Ini ({todaySessions.length} Sesi)
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#EEF4FB] hover:bg-[#E1ECF9] text-[#0F2744] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <CalendarDays className="w-3.5 h-3.5 text-[#1D4E89]" />
                <span>Kalender Akademi</span>
              </button>
              {canManageSessions && (
                <button
                  type="button"
                  onClick={() => onNavigate('sessions')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0F2744] hover:bg-[#163C6B] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>Kelola Sesi</span>
                </button>
              )}
            </div>
          </div>

          {todaySessions.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {todaySessions.map((ses) => {
                const teamObj = teams.find((t) => t.id === ses.teamId);
                const sessionCatMeta = getSessionCategoryDisplayMeta(ses, teamObj?.name);
                const statusLabel =
                  ses.status === 'completed'
                    ? 'Selesai'
                    : ses.status === 'cancelled'
                    ? 'Dibatalkan'
                    : 'Terjadwal';
                const statusColor =
                  ses.status === 'completed'
                    ? 'text-[#1D4E89]'
                    : ses.status === 'cancelled'
                    ? 'text-rose-700'
                    : 'text-[#1D4E89]';
                return (
                  <div
                    key={ses.id}
                    className="p-4 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-[#475D78]">
                        <span className="font-semibold text-[#1D4E89]">
                          {sessionCatMeta.label}
                        </span>
                        <span className={`font-bold ${statusColor}`}>{statusLabel}</span>
                      </div>
                      <h4 className="font-display text-sm font-bold text-[#0F2744] leading-snug">
                        {ses.focus}
                      </h4>
                      <div className="space-y-1 text-xs text-[#475D78]">
                        <div className="flex items-center gap-1.5 cfa-tabular">
                          <Clock className="w-3.5 h-3.5 text-[#1D4E89] shrink-0" />
                          <span>{ses.time} ({ses.plannedDurationMinutes} mnt)</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#1D4E89] shrink-0" />
                          <span className="truncate">{ses.location || 'Lapangan Utama Castindo'}</span>
                        </div>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-[#DCE4EE] flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#475D78] truncate">
                        Pelatih: {ses.coachName}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateToAttendance
                            ? onNavigateToAttendance(ses.id)
                            : onNavigate('attendance')
                        }
                        className="text-xs font-bold text-[#1D4E89] hover:text-[#0F2744] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Isi Presensi →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#475D78] space-y-0.5">
                <p className="font-bold text-[#0F2744]">
                  Tidak ada jadwal sesi latihan yang tercatat khusus untuk tanggal hari ini ({formatIndonesianDate(wibNow.dateIso)}).
                </p>
                {nextSession ? (
                  <p>
                    Jadwal berikutnya: <strong className="text-[#0F2744]">{nextSession.focus}</strong> pada{' '}
                    <span className="cfa-tabular font-semibold text-[#1D4E89]">
                      {formatIndonesianDate(nextSession.date, 'full')} · {nextSession.time}
                    </span>{' '}
                    di {nextSession.location || 'Lapangan Utama Castindo'}.
                  </p>
                ) : (
                  <p>Tambahkan jadwal sesi latihan baru melalui menu Jadwal & Sesi Latihan.</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('sessions')}
                className="px-3.5 py-2 rounded-xl bg-white border border-[#DCE4EE] hover:border-[#1D4E89] text-xs font-bold text-[#0F2744] cursor-pointer whitespace-nowrap shrink-0"
              >
                Buka Jadwal Latihan
              </button>
            </div>
          )}
        </EditorialSurface>
      </section>

      {/* 2. WIDE EDITORIAL HERO SECTION */}
      <section className="relative overflow-hidden rounded-3xl bg-[#0F2744] text-white border border-[#1C3D63]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between space-y-6 relative z-10">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#1D4E89]">
                <span>Castindo Performance Hub</span>
                <span className="text-white/30">·</span>
                <span className="text-[#C7DCF2]">{activeTeamName}</span>
              </div>

              <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-[1.1]">
                {isEmptyDatabase
                  ? 'Mulai Pembinaan Terukur Berbasis Data Akademi'
                  : 'Pantau Kesiapan Bermain & Perkembangan LTAD Skuad'}
              </h2>

              <p className="text-xs sm:text-sm text-[#DCE4EE] max-w-xl leading-relaxed">
                {isEmptyDatabase
                  ? 'Basis data siap mencatat profil atlet usia dini, presensi lapangan, beban Session-RPE, hingga evaluasi promosi Tim A secara terstruktur.'
                  : `Ringkasan pembinaan aktual untuk ${filteredPlayers.length} atlet aktif dengan tingkat kehadiran ${attendanceOverview.rate}% dan rata-rata beban latihan ${trainingLoadSummary.avgAuPerSession} AU per sesi.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {isEmptyDatabase && canManagePlayers ? (
                <button
                  type="button"
                  onClick={() => onNavigate('players')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Pemain Pertama</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('training-load')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <span>Kelola Training Load</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              {canManageSessions && (
                <button
                  type="button"
                  onClick={() => onNavigate('sessions')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  <ClipboardList className="w-4 h-4 text-[#C7DCF2]" />
                  <span>{isEmptyDatabase ? 'Buat Sesi Latihan' : 'Jadwal & Sesi'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate('players')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4 text-[#C7DCF2]" />
                <span>Database Pemain ({activePlayers.length})</span>
              </button>
            </div>
          </div>

          {/* Right Asymmetric Visual & Next Session Card */}
          <div className="lg:col-span-5 relative min-h-56 p-5 sm:p-7 flex flex-col justify-end overflow-hidden border-t lg:border-t-0 lg:border-l border-white/10">
            <PitchSchematicGraphic className="absolute inset-0 w-full h-full object-cover opacity-90 pointer-events-none" />
            <div className="relative z-10 rounded-2xl bg-[#0A1B30]/88 backdrop-blur-md border border-white/15 p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.12em] text-[#C7DCF2]">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#1D4E89]" />
                  Sesi Terjadwal Berikutnya
                </span>
                <span>Format 7v7</span>
              </div>

              {nextSession ? (
                <>
                  <div className="font-display text-base font-bold text-white leading-snug">
                    {nextSession.focus}
                  </div>
                  <div className="text-xs text-[#DCE4EE] flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#1D4E89]" />
                      {formatIndonesianDate(nextSession.date, 'full')} · {nextSession.time}
                    </span>
                    <span className="text-[#A6BED8]">Pelatih: {nextSession.coachName}</span>
                  </div>
                </>
              ) : (
                <div className="text-xs text-[#DCE4EE]">
                  Belum ada sesi terjadwal. Buka menu Jadwal & Sesi Latihan untuk merencanakan sesi berikutnya.
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. PERFORMANCE OVERVIEW STATISTICS */}
      <section className="space-y-4">
        <EditorialSectionHeader
          eyebrow="Ringkasan Performa"
          title="Indikator Utama Pembinaan Akademi"
          subtitle="Angka aktual tersinkronisasi dari presensi, pencatatan beban Session-RPE, dan target LTAD."
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <EditorialMetricTile
            label="Pemain Aktif"
            value={filteredPlayers.length}
            unit="atlet"
            tone="white"
            icon={<Users className="w-4 h-4" />}
            footnote={
              <span className="cfa-tabular">
                2016: <strong className="text-[#0F2744]">{filteredPlayers.filter((p) => p.birthYear === 2016).length}</strong>
                {' · '}
                2017: <strong className="text-[#0F2744]">{filteredPlayers.filter((p) => p.birthYear === 2017).length}</strong>
              </span>
            }
          />

          <EditorialMetricTile
            label="Rata-Rata Presensi"
            value={`${attendanceOverview.rate}%`}
            tone="ice"
            icon={<CalendarCheck className="w-4 h-4" />}
            footnote={
              <div className="space-y-1.5">
                <span className="cfa-tabular block">
                  Dari {completedSessions.length} sesi selesai
                </span>
                <div className="w-full bg-white/80 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-1.5 rounded-full transition-all ${
                      attendanceOverview.rate >= 80
                        ? 'bg-[#1D4E89]'
                        : attendanceOverview.rate >= 60
                        ? 'bg-[#1D4E89]'
                        : 'bg-rose-600'
                    }`}
                    style={{ width: `${attendanceOverview.rate}%` }}
                  />
                </div>
              </div>
            }
          />

          <EditorialMetricTile
            label="Akumulasi Beban"
            value={trainingLoadSummary.totalAu.toLocaleString('id-ID')}
            unit="AU"
            tone="warm"
            icon={<Activity className="w-4 h-4" />}
            footnote={
              <span className="cfa-tabular">
                Rata-rata <strong className="text-[#0F2744]">{trainingLoadSummary.avgAuPerSession} AU</strong> / sesi · RPE {trainingLoadSummary.avgRpe}
              </span>
            }
          />

          <EditorialMetricTile
            label="Progress LTAD"
            value={ltadSummary.achieved}
            unit={`/ ${ltadSummary.total}`}
            tone="white"
            icon={<TrendingUp className="w-4 h-4" />}
            footnote={
              <span className="cfa-tabular">
                <strong className="text-[#1D4E89]">{ltadSummary.inProgress}</strong> target sedang berkembang
              </span>
            }
          />
        </div>
      </section>

      {/* 3.4 KATEGORI KELOMPOK PEMAIN (PRO / RISING / JUNIOR / BEGINNER) */}
      <section className="space-y-4">
        <EditorialSectionHeader
          eyebrow="Pembagian Kelompok Usia"
          title="Kategori Kelompok Pemain"
          subtitle="Distribusi atlet aktif berdasarkan jenjang pembinaan. Klik kartu kategori untuk memfilter dashboard."
          action={
            <div className="flex items-center gap-3">
              {selectedPlayerCategory !== 'all' && !coachScopedCategory && (
                <button
                  type="button"
                  onClick={() => setSelectedPlayerCategory('all')}
                  className="text-xs font-bold text-[#1D4E89] hover:text-[#0F2744] underline cursor-pointer"
                >
                  Tampilkan Semua ({categoryBasePlayers.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('players')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#1D4E89] hover:text-[#0F2744] cursor-pointer"
              >
                <span>Kelola Kategori</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {PLAYER_CATEGORIES.map((cat) => {
            const meta = PLAYER_CATEGORY_META[cat];
            const count = playerCategoryCounts[cat];
            const isActive = effectiveCategorySelection === cat;
            const isDisabledCard = Boolean(coachScopedCategory && coachScopedCategory !== cat);
            return (
              <button
                key={cat}
                type="button"
                disabled={isDisabledCard}
                onClick={() => {
                  if (coachScopedCategory) return;
                  setSelectedPlayerCategory((prev) => (prev === cat ? 'all' : cat));
                  setIndividualPlayerId('all');
                }}
                aria-pressed={isActive}
                className={`relative overflow-hidden rounded-2xl border p-4 sm:p-5 text-left transition-all ${
                  isDisabledCard
                    ? 'bg-[#F5F7FA] border-[#DCE4EE] text-[#627D98] opacity-55 cursor-not-allowed'
                    : isActive
                    ? 'bg-[#0F2744] border-[#0F2744] text-white shadow-sm cursor-pointer'
                    : 'bg-white border-[#DCE4EE] hover:border-[#1D4E89] text-[#0F2744] cursor-pointer'
                }`}
              >
                <div
                  className={`absolute inset-x-0 top-0 h-1 ${
                    isActive ? 'bg-amber-400' : meta.accentBar
                  }`}
                />
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[10px] font-extrabold tracking-wider border ${
                        isActive
                          ? `${meta.onDarkBg} ${meta.onDarkText} ${meta.onDarkBorder}`
                          : `${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`
                      }`}
                    >
                      {meta.label}
                    </span>
                    <div
                      className={`text-xs font-semibold mt-2 ${
                        isActive ? 'text-[#DCE8F8]' : 'text-[#475D78]'
                      }`}
                    >
                      {meta.birthYearLabel}
                    </div>
                  </div>
                  <div
                    className={`font-display text-3xl font-extrabold leading-none cfa-tabular ${
                      isActive ? 'text-white' : 'text-[#0F2744]'
                    }`}
                  >
                    {count}
                  </div>
                </div>
                <p
                  className={`text-[11px] mt-2 leading-relaxed ${
                    isActive ? 'text-[#BFDBFE]' : 'text-[#627D98]'
                  }`}
                >
                  {meta.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3.5 DATABASE PEMAIN SKUAD (TERSEDIA UNTUK ADMIN & PELATIH) */}
      <EditorialSurface className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
              Skuad Akademi Aktif
            </p>
            <h3 className="font-display text-lg font-extrabold text-[#0F2744] flex items-center gap-2 mt-0.5">
              <Users className="w-4 h-4 text-[#1D4E89]" />
              <span>Database Pemain ({filteredPlayers.length} Atlet)</span>
            </h3>
            <p className="text-xs text-[#475D78]">
              Daftar atlet aktif pada cakupan tim Anda untuk pemantauan profil, evaluasi teknik, dan beban latihan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#627D98]" />
              <input
                type="text"
                placeholder="Cari nama, ID, posisi..."
                value={squadSearch}
                onChange={(e) => setSquadSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F5F7FA] border border-[#DCE4EE] rounded-full text-[#0F2744] placeholder-[#627D98] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
              />
            </div>

            <button
              type="button"
              onClick={() => onNavigate('players')}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#0F2744] hover:bg-[#163C6B] text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              <span>Buka Database Pemain</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {squadPreviewPlayers.length > 0 ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {squadPreviewPlayers.slice(0, 8).map((p) => {
                const resolvedCat = resolvePlayerCategory(p);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (onOpenPlayerDetail) onOpenPlayerDetail(p.id);
                      else onNavigate('players');
                    }}
                    className="group text-left p-3.5 rounded-2xl bg-[#F5F7FA] hover:bg-[#EEF4FB]/70 border border-[#DCE4EE] hover:border-[#1D4E89] transition-all flex items-center gap-3 cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-xl bg-[#0F2744] text-white font-bold flex items-center justify-center text-sm shrink-0 overflow-hidden border border-[#C7D8EC]">
                      {p.photoUrl ? (
                        <img
                          src={p.photoUrl}
                          alt={p.fullName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        (p.nickname || p.fullName || 'A').charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-[#0F2744] group-hover:text-[#1D4E89] truncate">
                          {p.fullName}
                        </span>
                        {p.jerseyNumber !== undefined && p.jerseyNumber !== null && (
                          <span className="text-[10px] font-mono font-extrabold text-[#1D4E89] shrink-0">
                            #{p.jerseyNumber}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#475D78] truncate mt-0.5">
                        {p.primaryPosition}
                      </div>
                      <div className="flex items-center justify-between gap-1.5 text-[10px] text-[#627D98] mt-1 font-medium">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wider border shrink-0 ${resolvedCat.meta.badgeBg} ${resolvedCat.meta.badgeText} ${resolvedCat.meta.badgeBorder}`}
                        >
                          {resolvedCat.meta.label}
                        </span>
                        <span className="truncate text-[#1D4E89] font-semibold flex-1 text-right">
                          {resolvedCat.meta.birthYearLabel}
                        </span>
                        <span className="font-mono shrink-0">{p.birthYear}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {squadPreviewPlayers.length > 8 && (
              <div className="pt-2 flex items-center justify-between text-xs text-[#475D78]">
                <span className="cfa-tabular">
                  Menampilkan 8 dari <strong className="text-[#0F2744]">{squadPreviewPlayers.length}</strong> pemain aktif
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('players')}
                  className="font-bold text-[#1D4E89] hover:text-[#0F2744] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Lihat Semua {squadPreviewPlayers.length} Pemain</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="py-8 px-4 text-center rounded-2xl bg-[#F5F7FA] border border-dashed border-[#DCE4EE] space-y-2.5">
            <p className="text-xs font-semibold text-[#0F2744]">
              {activePlayers.length === 0
                ? 'Belum ada pemain aktif yang terdaftar pada cakupan kelompok ini.'
                : 'Tidak ada pemain yang cocok dengan pencarian atau filter skuad saat ini.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {(squadSearch || (!coachScopedCategory && selectedPlayerCategory !== 'all') || selectedBirthYear !== 'all' || individualPlayerId !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSquadSearch('');
                    if (!coachScopedTeamId) setSelectedTeamId('all');
                    if (!coachScopedCategory) setSelectedPlayerCategory('all');
                    setSelectedBirthYear('all');
                    setIndividualPlayerId('all');
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-white border border-[#DCE4EE] text-xs font-bold text-[#0F2744] hover:bg-[#EEF4FB] cursor-pointer"
                >
                  Reset Filter Skuad
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('players')}
                className="px-3.5 py-1.5 rounded-full bg-[#1D4E89] text-white text-xs font-bold hover:bg-[#1D6483] cursor-pointer"
              >
                Buka Menu Database Pemain
              </button>
            </div>
          </div>
        )}
      </EditorialSurface>

      {/* 4. TRAINING LOAD ANALYTICS + 7. ATTENDANCE OVERVIEW */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Training Load Analytics (7 cols) */}
        <EditorialSurface className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                Analitik Beban Latihan
              </p>
              <h3 className="font-display text-lg font-extrabold text-[#0F2744] mt-0.5">
                Tren Beban Sesi Foster (AU)
              </h3>
              <p className="text-xs text-[#475D78]">
                Rata-rata beban per sesi untuk menjaga intensitas usia dini pada zona optimal 250–500 AU.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('training-load')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D4E89] hover:text-[#0F2744] transition-colors cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Buka Analitik Load</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {trainingLoadSummary.recentBars.length > 0 ? (
            <div className="space-y-3">
              <div className="h-44 flex items-end gap-2.5 sm:gap-3 pt-4 pb-2 px-3 rounded-2xl bg-[#F5F7FA] border border-[#DCE4EE]">
                {trainingLoadSummary.recentBars.map((bar) => {
                  const pct = Math.max(10, Math.min(100, Math.round((bar.avgAu / maxSessionBarAu) * 100)));
                  const isHigh = bar.avgAu > 500;
                  return (
                    <div key={bar.id} className="flex-1 flex flex-col items-center justify-end h-full min-w-0">
                      <span className="text-[10px] font-bold text-[#0F2744] cfa-tabular mb-1">
                        {bar.avgAu}
                      </span>
                      <div
                        className={`w-full max-w-10 rounded-t-full transition-all ${
                          isHigh ? 'bg-[#1D4E89]' : 'bg-[#1D4E89]'
                        }`}
                        style={{ height: `${pct}%` }}
                        title={`${formatIndonesianDate(bar.date)} — ${bar.focus}: ${bar.avgAu} AU`}
                      />
                      <span className="text-[10px] text-[#475D78] font-mono mt-1.5 truncate max-w-full">
                        {(bar.date || '').slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475D78]">
                <span className="cfa-tabular">
                  Rekaman RPE valid: <strong className="text-[#0F2744]">{trainingLoadSummary.count}</strong> input
                </span>
                <span>Biru: zona terukur · Oranye: intensitas tinggi (&gt;500 AU)</span>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center rounded-2xl bg-[#F5F7FA] border border-dashed border-[#DCE4EE] text-xs text-[#475D78]">
              Belum ada rekaman Session-RPE untuk periode filter ini.
            </div>
          )}
        </EditorialSurface>

        {/* Attendance Overview (5 cols) */}
        <EditorialSurface tone="ice" className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between space-y-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                Ringkasan Kehadiran
              </p>
              <h3 className="font-display text-lg font-extrabold text-[#0F2744] mt-0.5">
                Konsistensi Skuad di Lapangan
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-bold text-[#0F2744] hover:text-[#1D4E89] flex items-center gap-1 cursor-pointer shrink-0"
            >
              <span>Presensi</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-2xl bg-white border border-[#C7D8EC] p-4 flex items-center justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#475D78] block">
                Tingkat Kehadiran
              </span>
              <span className="font-display text-3xl font-extrabold text-[#0F2744] cfa-tabular">
                {attendanceOverview.rate}%
              </span>
            </div>
            <div className="text-right text-xs text-[#475D78] cfa-tabular space-y-0.5">
              <div>
                Hadir penuh: <strong className="text-[#0F2744]">{attendanceOverview.present}</strong>
              </div>
              <div>
                Terlambat: <strong className="text-[#0F2744]">{attendanceOverview.late}</strong>
              </div>
              <div>
                Izin / Absen: <strong className="text-[#0F2744]">{attendanceOverview.absentOrExcused}</strong>
              </div>
            </div>
          </div>

          <div className="space-y-2 text-xs text-[#475D78]">
            <div className="flex items-center justify-between">
              <span>Sesi Selesai</span>
              <strong className="text-[#0F2744] cfa-tabular">{completedSessions.length} sesi</strong>
            </div>
            <div className="flex items-center justify-between">
              <span>Total Catatan Presensi</span>
              <strong className="text-[#0F2744] cfa-tabular">{attendanceOverview.total} catatan</strong>
            </div>
            <div className="flex items-center justify-between">
              <span>Target Kehadiran Akademi</span>
              <strong className="text-[#1D4E89] cfa-tabular">≥ 80%</strong>
            </div>
          </div>
        </EditorialSurface>
      </section>

      {/* 5. PLAYER DEVELOPMENT CARDS & TECHNICAL-TACTICAL BARS */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <EditorialSurface className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                Kurikulum Teknik & Taktik
              </p>
              <h3 className="font-display text-lg font-extrabold text-[#0F2744] flex items-center gap-2 mt-0.5">
                <Target className="w-4 h-4 text-[#1D4E89]" />
                <span>Skor Observasi Lapangan (Skala 1–4)</span>
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('evaluations')}
              className="text-xs font-bold text-[#1D4E89] hover:text-[#163C6B] cursor-pointer"
            >
              + Input Observasi
            </button>
          </div>

          {evalDomainAverages ? (
            <div className="space-y-3.5">
              {[
                { label: 'Dribbling & Ball Mastery', val: evalDomainAverages.dribbling },
                { label: 'Passing & First Touch', val: evalDomainAverages.passing },
                { label: 'Kemampuan 1v1', val: evalDomainAverages.oneVsOne },
                { label: 'Pengambilan Keputusan', val: evalDomainAverages.decision },
                { label: 'Mencari & Menggunakan Ruang', val: evalDomainAverages.space },
                { label: 'Pemahaman Prinsip 7v7', val: evalDomainAverages.understanding7v7 },
              ].map((item) => {
                const num = Number(item.val || 0);
                const pct = (num / 4) * 100;
                return (
                  <div key={item.label} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-[#0F2744]">{item.label}</span>
                      <span className="font-mono font-bold text-[#1D4E89] cfa-tabular">
                        {item.val ? `${item.val} / 4.0` : 'Belum Ada Data'}
                      </span>
                    </div>
                    <div className="w-full bg-[#EEF4FB] rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-[#0F2744] to-[#1D4E89] h-2 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="pt-3 border-t border-[#DCE4EE] text-[11px] text-[#475D78] flex flex-wrap items-center justify-between gap-2">
                <span>1: Perlu Bantuan</span>
                <span>2: Berkembang</span>
                <span>3: Cukup Konsisten</span>
                <span>4: Adaptif & Mandiri</span>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-[#475D78]">
              <Target className="w-10 h-10 mx-auto mb-2 opacity-35 text-[#1D4E89]" />
              <p className="text-xs">Belum ada evaluasi teknik/taktik untuk filter ini.</p>
              <button
                type="button"
                onClick={() => onNavigate('evaluations')}
                className="mt-2 text-xs font-bold text-[#1D4E89] hover:underline cursor-pointer"
              >
                Catat evaluasi latihan pertama
              </button>
            </div>
          )}
        </EditorialSurface>

        {/* Player Development Attention Cards (> 30 Days) */}
        <EditorialSurface className="p-5 sm:p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                  Prioritas Peninjauan
                </p>
                <h3 className="font-display text-lg font-extrabold text-[#0F2744] flex items-center gap-2 mt-0.5">
                  <AlertCircle className="w-4 h-4 text-[#1D4E89]" />
                  <span>Pemain Perlu Peninjauan (&gt;30 Hari)</span>
                </h3>
              </div>
              <span className="text-xs font-bold text-[#0F2744] cfa-tabular shrink-0">
                {pendingEvaluationPlayers.length} Pemain
              </span>
            </div>

            {pendingEvaluationPlayers.length > 0 ? (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {pendingEvaluationPlayers.slice(0, 5).map((p) => {
                  const pEvals = evaluations.filter((e) => e.playerId === p.id);
                  const lastEval = pEvals.length > 0 ? pEvals[pEvals.length - 1].date : null;
                  return (
                    <div
                      key={p.id}
                      className="p-3 rounded-2xl bg-[#F5F7FA] border border-[#DCE4EE] hover:border-[#1D4E89] flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#0F2744] text-white font-bold flex items-center justify-center text-xs shrink-0 overflow-hidden">
                          {p.photoUrl ? (
                            <img src={p.photoUrl} alt={p.fullName} className="w-full h-full object-cover" />
                          ) : (
                            (p.nickname || p.fullName || 'P').charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#0F2744] truncate">{p.fullName}</div>
                          <div className="text-[11px] text-[#475D78] truncate">
                            {p.id} · {p.primaryPosition} · {p.birthYear}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-[10px] block text-[#1D4E89] font-semibold">
                          {lastEval ? `Terakhir ${formatIndonesianDate(lastEval)}` : 'Belum dinilai'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenPlayerDetail) onOpenPlayerDetail(p.id);
                            else onNavigate('evaluations');
                          }}
                          className="text-[11px] font-bold text-[#1D4E89] hover:text-[#0F2744] cursor-pointer"
                        >
                          Evaluasi →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center text-[#1D4E89]">
                <CheckCircle2 className="w-10 h-10 mx-auto mb-2 opacity-70" />
                <p className="text-xs font-semibold text-[#0F2744]">
                  Semua pemain aktif telah dievaluasi dalam 30 hari terakhir.
                </p>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#DCE4EE] flex justify-between items-center text-xs">
            <span className="text-[#475D78]">Siklus review ideal: setiap 4 minggu</span>
            <button
              type="button"
              onClick={() => onNavigate('players')}
              className="font-bold text-[#0F2744] hover:text-[#1D4E89] cursor-pointer"
            >
              Lihat Database Pemain →
            </button>
          </div>
        </EditorialSurface>
      </section>

      {/* 6. RECENT TRAINING SESSIONS & OFFICIAL 7V7 MATCHES */}
      <section className="space-y-6">
        <EditorialSurface className="p-5 sm:p-6 space-y-4">
          <EditorialSectionHeader
            eyebrow="Aktivitas Lapangan"
            title="Sesi Latihan Terkini & Terjadwal"
            subtitle="Agenda pembinaan mingguan lengkap dengan fokus latihan dan status pelaksanaan."
            action={
              <button
                type="button"
                onClick={() => onNavigate('sessions')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D4E89] hover:text-[#0F2744] cursor-pointer"
              >
                <span>Semua Sesi</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />

          {recentSessionsList.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {recentSessionsList.map((s) => {
                const isDone = s.status === 'completed';
                return (
                  <div
                    key={s.id}
                    className="p-4 rounded-2xl bg-[#F5F7FA] border border-[#DCE4EE] flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-[#1D4E89] cfa-tabular">
                          {formatIndonesianDate(s.date)}
                        </span>
                        <span className={isDone ? 'text-[#0F2744]' : 'text-[#1D4E89]'}>
                          {isDone ? 'Selesai' : 'Terjadwal'}
                        </span>
                      </div>
                      <h4 className="font-display text-sm font-bold text-[#0F2744] leading-snug line-clamp-2">
                        {s.focus}
                      </h4>
                      <p className="text-xs text-[#475D78] line-clamp-2">
                        {s.objective || 'Pengembangan teknik & koordinasi'}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-[#DCE4EE] flex items-center justify-between text-[11px] text-[#475D78]">
                      <span className="truncate">{s.coachName}</span>
                      <span className="font-mono shrink-0">{s.time}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-center rounded-2xl bg-[#F5F7FA] border border-dashed border-[#DCE4EE] text-xs text-[#475D78]">
              Belum ada sesi latihan tercatat untuk kelompok tim ini.
            </div>
          )}
        </EditorialSurface>

        {/* Official 7v7 Matches */}
        <EditorialSurface className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DCE4EE]">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                Kompetisi & Uji Tanding
              </p>
              <h3 className="font-display text-lg font-extrabold text-[#0F2744] flex items-center gap-2 mt-0.5">
                <Trophy className="w-4 h-4 text-[#1D4E89]" />
                <span>Pertandingan Resmi (Format 7v7)</span>
              </h3>
            </div>
            <span className="text-xs font-bold text-[#0F2744] cfa-tabular">
              {filteredMatches.length} Laga Tercatat
            </span>
          </div>

          {filteredMatches.length === 0 ? (
            <div className="py-8 text-center text-[#475D78] bg-[#F5F7FA] rounded-2xl border border-dashed border-[#DCE4EE]">
              <Trophy className="w-8 h-8 mx-auto text-[#A6BED8] mb-2 stroke-1" />
              <p className="text-xs font-semibold text-[#0F2744]">Belum Ada Pertandingan Tercatat</p>
              <p className="text-[11px] text-[#475D78] mt-0.5">
                Pertandingan dan uji coba resmi yang dijadwalkan akan muncul di sini.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {filteredMatches.map((m) => {
                const team = teams.find((t) => t.id === m.teamId);
                const isCompleted = m.status === 'completed';
                const isWin = isCompleted && m.homeScore > m.awayScore;
                const isDraw = isCompleted && m.homeScore === m.awayScore;

                return (
                  <div
                    key={m.id}
                    className="bg-[#F5F7FA] border border-[#DCE4EE] rounded-2xl p-4 flex flex-col justify-between hover:border-[#1D4E89] transition-colors space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 text-[10px] font-bold mb-2">
                        <span className="font-mono text-[#1D4E89]">
                          {team?.code === 'TIM_B' ? 'TIM B' : 'TIM A'} · {m.format}
                        </span>
                        <span
                          className={
                            isCompleted
                              ? isWin
                                ? 'text-[#1D4E89]'
                                : isDraw
                                ? 'text-[#1D4E89]'
                                : 'text-rose-700'
                              : 'text-[#1D4E89]'
                          }
                        >
                          {isCompleted ? (isWin ? 'Menang' : isDraw ? 'Seri' : 'Kalah') : 'Terjadwal'}
                        </span>
                      </div>

                      <div className="text-xs font-bold text-[#0F2744] truncate">
                        vs {m.opponentName}
                      </div>
                      <div className="text-[11px] text-[#475D78] truncate mt-0.5">
                        {formatIndonesianDate(m.date, 'full')} · {m.time}
                      </div>

                      <div className="my-3 p-2.5 bg-white rounded-xl border border-[#DCE4EE] flex items-center justify-center gap-3">
                        <span className="font-bold text-xs text-[#0F2744]">CFA</span>
                        <span className="font-mono text-base font-extrabold px-2.5 py-0.5 bg-[#0F2744] text-white rounded-lg cfa-tabular">
                          {isCompleted ? `${m.homeScore} - ${m.awayScore}` : 'VS'}
                        </span>
                        <span className="font-bold text-xs text-[#475D78] truncate max-w-[84px]">
                          {(m.opponentName || 'Lawan').split(' ')[0]}
                        </span>
                      </div>

                      {m.scorers && m.scorers.length > 0 && (
                        <div className="text-[10px] text-[#475D78] space-y-0.5">
                          <span className="font-semibold block">Pencetak Gol CFA:</span>
                          {m.scorers.map((sc, i) => (
                            <div key={i} className="text-[#0F2744] font-medium truncate">
                              {sc}
                            </div>
                          ))}
                        </div>
                      )}

                      {m.teamStats && (
                        <div className="mt-2 pt-2 border-t border-[#DCE4EE] grid grid-cols-2 gap-1 text-[10px] text-[#475D78] cfa-tabular">
                          <div>Shots On Target: <strong className="text-[#0F2744]">{m.teamStats.shotsOnTarget}</strong></div>
                          <div>Penguasaan: <strong className="text-[#0F2744]">{m.teamStats.possession}%</strong></div>
                          <div>Sepak Pojok: <strong className="text-[#0F2744]">{m.teamStats.corners}</strong></div>
                          <div>Penyelamatan: <strong className="text-[#0F2744]">{m.teamStats.saves}</strong></div>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-[#DCE4EE] text-[10px] text-[#475D78]">
                      {m.mvpPlayerName ? (
                        <div>
                          <span className="font-semibold text-[#1D4E89]">MVP:</span>{' '}
                          <span className="text-[#0F2744] font-bold">{m.mvpPlayerName}</span>
                        </div>
                      ) : (
                        <span className="italic truncate block">{m.venue}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </EditorialSurface>
      </section>

      {/* 7.5 KALENDER LATIHAN MINGGUAN/BULANAN & RINGKASAN AKTIVITAS AKADEMI */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Weekly / Monthly Training & Academy Calendar (8 cols) */}
        <EditorialSurface className="lg:col-span-8 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                Kalender Akademi Terintegrasi
              </p>
              <h3 className="font-display text-lg font-extrabold text-[#0F2744] mt-0.5">
                {calendarViewMode === 'weekly'
                  ? 'Jadwal Latihan & Agenda Minggu Ini'
                  : `Kalender Bulanan · ${monthTitleLabel}`}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl">
                <button
                  type="button"
                  onClick={() => setCalendarViewMode('weekly')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    calendarViewMode === 'weekly'
                      ? 'bg-[#0F2744] text-white'
                      : 'text-[#475D78] hover:text-[#0F2744]'
                  }`}
                >
                  Mingguan
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarViewMode('monthly')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    calendarViewMode === 'monthly'
                      ? 'bg-[#0F2744] text-white'
                      : 'text-[#475D78] hover:text-[#0F2744]'
                  }`}
                >
                  Bulanan
                </button>
              </div>

              {calendarViewMode === 'monthly' && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleShiftMonth(-1)}
                    className="p-1.5 rounded-lg border border-[#DCE4EE] hover:bg-[#F5F7FA] text-[#0F2744] cursor-pointer"
                    aria-label="Bulan sebelumnya"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShiftMonth(1)}
                    className="p-1.5 rounded-lg border border-[#DCE4EE] hover:bg-[#F5F7FA] text-[#0F2744] cursor-pointer"
                    aria-label="Bulan berikutnya"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-bold text-[#1D4E89] hover:text-[#0F2744] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Buka Kalender Penuh</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {calendarViewMode === 'weekly' ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
              {weeklyDays.map((day) => {
                const items = calendarItemsByDate.get(day.dateIso) || [];
                const isToday = day.dateIso === wibNow.dateIso;
                const isSelected = day.dateIso === selectedCalDate;
                return (
                  <button
                    key={day.dateIso}
                    type="button"
                    onClick={() => setSelectedCalDate(day.dateIso)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between min-h-24 ${
                      isSelected
                        ? 'bg-[#EEF4FB] border-[#1D4E89]'
                        : 'bg-[#F5F7FA] border-[#DCE4EE] hover:border-[#1D4E89]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold text-[#475D78]">
                        {day.weekdayShort}
                      </span>
                      <span
                        className={`text-xs font-extrabold cfa-tabular px-1.5 py-0.5 rounded-md ${
                          isToday
                            ? 'bg-[#1D4E89] text-white'
                            : 'text-[#0F2744]'
                        }`}
                      >
                        {day.dayNumber}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1">
                      {items.length > 0 ? (
                        <>
                          {items.slice(0, 2).map((it) => (
                            <div
                              key={it.id}
                              className="text-[10px] font-semibold truncate text-[#0F2744]"
                            >
                              {it.kind === 'match' ? 'Match: ' : it.kind === 'event' ? 'Event: ' : ''}
                              {it.title.replace(/^Latihan:\s*/, '')}
                            </div>
                          ))}
                          {items.length > 2 && (
                            <div className="text-[10px] font-bold text-[#1D4E89] cfa-tabular">
                              +{items.length - 2} agenda lagi
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-[10px] text-[#627D98]">Kosong</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[#475D78] pb-1">
                {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {monthlyCells.map((cell) => {
                  const items = calendarItemsByDate.get(cell.dateIso) || [];
                  const isToday = cell.dateIso === wibNow.dateIso;
                  const isSelected = cell.dateIso === selectedCalDate;
                  return (
                    <button
                      key={cell.dateIso}
                      type="button"
                      onClick={() => setSelectedCalDate(cell.dateIso)}
                      className={`p-1.5 sm:p-2 rounded-lg border text-left transition-colors cursor-pointer min-h-12 flex flex-col justify-between ${
                        isSelected
                          ? 'bg-[#EEF4FB] border-[#1D4E89]'
                          : cell.inCurrentMonth
                          ? 'bg-white border-[#DCE4EE] hover:border-[#1D4E89]/60'
                          : 'bg-[#F5F7FA] border-transparent text-[#A6BED8]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-[11px] font-bold cfa-tabular ${
                            isToday
                              ? 'px-1.5 py-0.5 rounded bg-[#1D4E89] text-white'
                              : cell.inCurrentMonth
                              ? 'text-[#0F2744]'
                              : 'text-[#A6BED8]'
                          }`}
                        >
                          {cell.dayNumber}
                        </span>
                        {items.length > 0 && (
                          <span className="text-[10px] font-bold text-[#1D4E89] cfa-tabular">
                            {items.length}
                          </span>
                        )}
                      </div>
                      {items.length > 0 && (
                        <div className="text-[10px] truncate text-[#475D78] hidden sm:block">
                          {items[0].title.replace(/^Latihan:\s*/, '')}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Selected Date Details */}
          <div className="pt-3 border-t border-[#DCE4EE] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#0F2744]">
                Detail Tanggal: {formatIndonesianDate(selectedCalDate, 'full')}
              </span>
              <span className="text-[#475D78] cfa-tabular">{selectedDayItems.length} kegiatan</span>
            </div>
            {selectedDayItems.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {selectedDayItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                      <span className={item.kind === 'match' ? 'text-[#1D4E89]' : 'text-[#1D4E89]'}>
                        {item.kind === 'match'
                          ? 'Pertandingan'
                          : item.kind === 'event'
                          ? 'Agenda Akademi'
                          : 'Sesi Latihan'}
                      </span>
                      <span className="font-mono text-[#475D78] cfa-tabular">{item.time}</span>
                    </div>
                    <div className="font-bold text-[#0F2744] truncate">{item.title}</div>
                    <div className="text-[11px] text-[#475D78] truncate">
                      {item.location}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#475D78]">
                Belum ada latihan, pertandingan, atau event akademi pada tanggal ini.
              </p>
            )}
          </div>
        </EditorialSurface>

        {/* Academy Activity Summary & Quick Portal Links (4 cols) */}
        <EditorialSurface className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
              Ringkasan Aktivitas Akademi
            </p>
            <h3 className="font-display text-lg font-extrabold text-[#0F2744]">
              Operasional & Ekosistem Pembinaan
            </h3>
            <div className="divide-y divide-[#DCE4EE] text-xs cfa-tabular">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-[#475D78]">Sesi Selesai Bulan Ini</span>
                <strong className="text-[#0F2744]">{monthlySessionProgress.completedCount} sesi</strong>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-[#475D78]">Pertandingan Resmi Tercatat</span>
                <strong className="text-[#0F2744]">{filteredMatches.length} laga</strong>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-[#475D78]">Event Akademi Mendatang</span>
                <strong className="text-[#1D4E89]">{activeUpcomingEventsCount} agenda</strong>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-[#475D78]">Target LTAD Berkembang</span>
                <strong className="text-[#1D4E89]">{ltadSummary.inProgress} target</strong>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-[#475D78]">Kandidat Observasi Tim A</span>
                <strong className="text-[#0F2744]">{promotionSummary.readyCount} pemain</strong>
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#DCE4EE]">
            <button
              type="button"
              onClick={() => onNavigate('events')}
              className="w-full py-2 px-3.5 rounded-xl bg-[#0F2744] hover:bg-[#163C6B] text-white text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Trophy className="w-3.5 h-3.5 text-[#1D4E89]" />
                <span>Event & Match Management</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('education')}
              className="w-full py-2 px-3.5 rounded-xl bg-[#EEF4FB] hover:bg-[#E1ECF9] text-[#0F2744] text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-3.5 h-3.5 text-[#1D4E89]" />
                <span>Coach Education Hub</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('how-academy-works')}
              className="w-full py-2 px-3.5 rounded-xl bg-[#F5F7FA] hover:bg-[#EEF4FB] border border-[#DCE4EE] text-[#0F2744] text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Compass className="w-3.5 h-3.5 text-[#1D4E89]" />
                <span>How Academy Works</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </EditorialSurface>
      </section>

      {/* 8. PERFORMANCE INSIGHTS & PROMOTION READINESS REPORTS */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <EditorialSurface className="lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                Rekomendasi Staf & Promosi
              </p>
              <h3 className="font-display text-lg font-extrabold text-[#0F2744] flex items-center gap-2 mt-0.5">
                <Award className="w-4 h-4 text-[#1D4E89]" />
                <span>Kesiapan Promosi ke Tim A</span>
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('promotion')}
              className="text-xs font-bold text-[#1D4E89] hover:text-[#0F2744] flex items-center gap-1 cursor-pointer"
            >
              <span>Panel Promosi</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 bg-[#F5F7FA] rounded-2xl border border-[#DCE4EE]">
              <div className="text-xs text-[#475D78]">Total Direview</div>
              <div className="font-display text-2xl font-extrabold text-[#0F2744] cfa-tabular mt-1">
                {promotionSummary.totalReviewed} pemain
              </div>
            </div>
            <div className="p-3.5 bg-[#EEF4FB] rounded-2xl border border-[#C7D8EC]">
              <div className="text-xs text-[#1D4E89] font-semibold">Siap Observasi Tim A</div>
              <div className="font-display text-2xl font-extrabold text-[#0F2744] cfa-tabular mt-1">
                {promotionSummary.readyCount} pemain
              </div>
            </div>
            <div className="p-3.5 bg-[#EEF4FB] rounded-2xl border border-[#C7D8EC]">
              <div className="text-xs text-[#1D4E89] font-semibold">Bahas dengan Staf</div>
              <div className="font-display text-2xl font-extrabold text-[#0F2744] cfa-tabular mt-1">
                {promotionSummary.discussCount} pemain
              </div>
            </div>
          </div>

          {promotionSummary.recentCandidates.length > 0 ? (
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#475D78]">
                Review Terbaru:
              </span>
              {promotionSummary.recentCandidates.map((r) => {
                const p = players.find((item) => item.id === r.playerId);
                return (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl border border-[#DCE4EE] bg-[#F5F7FA] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-full bg-[#0F2744] text-white font-bold flex items-center justify-center text-[10px] shrink-0">
                        {p?.nickname?.charAt(0) || 'P'}
                      </div>
                      <div className="min-w-0 truncate">
                        <span className="font-bold text-[#0F2744]">{p?.fullName || r.playerId}</span>
                        <span className="text-[#475D78] text-[11px] ml-1.5">({p?.primaryPosition})</span>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-[#1D4E89] truncate max-w-xs">
                      {r.recommendation}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[#475D78] italic">
              Belum ada berkas review kesiapan promosi. Pelatih dapat mendokumentasikan observasi pemain di menu Evaluasi Promosi Tim A.
            </p>
          )}
        </EditorialSurface>

        {/* Quick Reports & LTAD Summary Card */}
        <EditorialSurface tone="navy" className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
              Laporan & Kurikulum
            </p>
            <h3 className="font-display text-lg font-extrabold text-white">
              Rapor & Target Perkembangan
            </h3>
            <p className="text-xs text-[#DCE4EE] leading-relaxed">
              Ekspor laporan komprehensif per pemain ke format cetak resmi atau tinjau pencapaian target LTAD 4–8 minggu.
            </p>

            <div className="pt-2 space-y-2 text-xs text-[#C7DCF2] cfa-tabular">
              <div className="flex justify-between py-1.5 border-b border-white/10">
                <span>Target Tercapai</span>
                <strong className="text-white">{ltadSummary.achieved}</strong>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/10">
                <span>Sedang Berkembang</span>
                <strong className="text-white">{ltadSummary.inProgress}</strong>
              </div>
              <div className="flex justify-between py-1.5">
                <span>Perlu Ditinjau</span>
                <strong className="text-[#1D4E89]">{ltadSummary.needsReview}</strong>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="w-full py-2.5 px-4 rounded-full bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Buka Laporan Perkembangan</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ltad')}
              className="w-full py-2.5 px-4 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Kelola Target LTAD</span>
            </button>
          </div>
        </EditorialSurface>
      </section>
    </div>
  );
};
