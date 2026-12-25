import React, { useMemo, useState, useEffect } from 'react';
import {
  CalendarCheck,
  Clock,
  Save,
  Users,
  CheckCircle2,
  Calendar,
  Search,
  RotateCcw,
  Zap,
  AlertTriangle,
  LogIn,
  LogOut,
  UserCheck,
  BarChart3,
  Trash2,
  MapPin,
  Edit3,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Hand,
  Shield,
  Compass,
  Flame,
  Filter,
  X,
} from 'lucide-react';
import {
  AttendanceStatus,
  CoachAttendanceRecord,
  CoachAttendanceStatus,
  PlayerCategory,
} from '../types/database.ts';
import { useData } from '../context/DataContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import {
  clampSessionMinutes,
  formatIndonesianDate,
  ATTENDANCE_BADGES,
} from '../utils/formatters.ts';
import { formatUserErrorMessage } from '../utils/errorFormatter.ts';
import {
  buildMonthlyPlayerRecap,
  calculateCoachAttendanceSummary,
  calculatePlayerAttendanceSummary,
  getWibNowParts,
  matchesSessionScope,
} from '../utils/academyAnalytics.ts';
import {
  POSITION_GROUP_META,
  POSITION_GROUP_ORDER,
  PositionGroupKey,
  classifyPlayerPositionGroup,
  deduplicatePlayersById,
  groupPlayersByPosition,
  playerMatchesAttendanceSearch,
  resolvePlayerBirthYear,
} from '../utils/playerPositionGroups.ts';
import {
  ALL_GROUPS_LABEL,
  PLAYER_CATEGORIES,
  PLAYER_CATEGORY_META,
  formatPlayerCategoryLabel,
  getExplicitPlayerCategory,
  getPlayerCategoryId,
  getPlayersForTrainingSession,
  getSessionCategoryDisplayMeta,
  resolveAttendanceRecordCategory,
  resolveCoachScope,
  resolveSessionCategory,
} from '../utils/playerCategories.ts';
import { ConfirmModal } from '../components/common/ConfirmModal.tsx';

interface AttendanceViewProps {
  initialSessionId?: string | null;
}

const COACH_STATUS_META: Record<
  CoachAttendanceStatus,
  { label: string; colorClass: string }
> = {
  present: { label: 'Hadir', colorClass: 'text-[#1D4E89]' },
  late: { label: 'Terlambat', colorClass: 'text-[#1D4E89]' },
  excused: { label: 'Izin', colorClass: 'text-[#1D4E89]' },
  absent: { label: 'Tidak Hadir', colorClass: 'text-rose-700' },
};

export const AttendanceView: React.FC<AttendanceViewProps> = ({ initialSessionId }) => {
  const { isAdmin, currentUser, usersList, isCoach } = useAuth();
  const coachScope = resolveCoachScope(currentUser);
  const canAccessAllTeams = isAdmin || !coachScope.isScoped;
  const coachScopedTeamId = !isAdmin && isCoach ? coachScope.legacyTeamId : null;
  const coachScopedCategory = !isAdmin && isCoach ? coachScope.category : null;

  const {
    sessions,
    activePlayers,
    attendanceRecords,
    coachAttendances,
    coachProfiles,
    teams,
    saveAttendanceBatch,
    saveCoachAttendance,
    deleteCoachAttendance,
  } = useData();

  const [wibNow, setWibNow] = useState(() => getWibNowParts());
  useEffect(() => {
    const timer = window.setInterval(() => setWibNow(getWibNowParts()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Top-level separation: Player Attendance vs Coach Attendance
  const [activeCategory, setActiveCategory] = useState<'players' | 'coaches'>('players');
  const [playerSubTab, setPlayerSubTab] = useState<'input' | 'recap'>('input');

  // ==========================================
  // A. PLAYER ATTENDANCE MODULE STATE
  // ==========================================
  const availableSessions = useMemo(
    () => [...sessions].sort((a, b) => b.date.localeCompare(a.date)),
    [sessions]
  );

  const pickDefaultSessionId = () => {
    if (initialSessionId && sessions.some((s) => s.id === initialSessionId)) {
      return initialSessionId;
    }
    const todayIso = getWibNowParts().dateIso;
    const todaySes = availableSessions.find(
      (s) => s.date === todayIso && s.status !== 'cancelled'
    );
    if (todaySes) return todaySes.id;
    return availableSessions[0]?.id || '';
  };

  const [selectedSessionId, setSelectedSessionId] = useState<string>(() => pickDefaultSessionId());

  useEffect(() => {
    if (initialSessionId && sessions.some((s) => s.id === initialSessionId)) {
      setSelectedSessionId(initialSessionId);
      setActiveCategory('players');
      setPlayerSubTab('input');
    }
  }, [initialSessionId, sessions]);

  useEffect(() => {
    if (availableSessions.length > 0) {
      if (!selectedSessionId || !availableSessions.some((s) => s.id === selectedSessionId)) {
        const nextId = pickDefaultSessionId();
        if (nextId) setSelectedSessionId(nextId);
      }
    }
  }, [availableSessions, initialSessionId, selectedSessionId]);

  const selectedSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) || null,
    [sessions, selectedSessionId]
  );

  const sessionTeam = useMemo(
    () => teams.find((t) => t.id === selectedSession?.teamId),
    [teams, selectedSession]
  );

  const selectedSessionCategoryMeta = useMemo(
    () => getSessionCategoryDisplayMeta(selectedSession, sessionTeam?.name),
    [selectedSession, sessionTeam?.name]
  );

  const [showAllPlayers, setShowAllPlayers] = useState(false);
  const [showUncategorizedList, setShowUncategorizedList] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AttendanceStatus | 'unrecorded'>('all');
  const [positionFilter, setPositionFilter] = useState<'all' | PositionGroupKey>('all');
  const [birthYearFilter, setBirthYearFilter] = useState<string>('all');
  const [openGroups, setOpenGroups] = useState<Record<PositionGroupKey, boolean>>({
    goalkeeper: true,
    defender: true,
    midfielder: true,
    forward: true,
    other: true,
  });
  const [touchedPlayerIds, setTouchedPlayerIds] = useState<Set<string>>(() => new Set());

  // Reset manual override whenever switching sessions so category always auto-follows the schedule
  useEffect(() => {
    setShowAllPlayers(false);
    setShowUncategorizedList(false);
  }, [selectedSession?.id]);

  const sessionMatching = useMemo(() => {
    return getPlayersForTrainingSession(
      activePlayers,
      selectedSession,
      attendanceRecords,
      { includeAllForAdmin: showAllPlayers && canAccessAllTeams }
    );
  }, [activePlayers, selectedSession, attendanceRecords, showAllPlayers, canAccessAllTeams]);

  const sessionPlayers = useMemo(() => {
    return deduplicatePlayersById(sessionMatching.matchedPlayers);
  }, [sessionMatching.matchedPlayers]);

  const uncategorizedPlayers = sessionMatching.uncategorizedPlayers;
  const shouldWarnUncategorized =
    Boolean(selectedSession) &&
    sessionMatching.resolvedCategory !== null &&
    sessionMatching.resolvedCategory.category !== 'ALL' &&
    uncategorizedPlayers.length > 0;

  const savedAttendancePlayerIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedSession) return set;
    attendanceRecords.forEach((a) => {
      if (a.sessionId === selectedSession.id && a.playerId) {
        set.add(a.playerId);
      }
    });
    return set;
  }, [attendanceRecords, selectedSession]);

  const isPlayerRecorded = (playerId: string) =>
    savedAttendancePlayerIds.has(playerId) || touchedPlayerIds.has(playerId);

  const availableBirthYears = useMemo(() => {
    const years = new Set<number>();
    sessionPlayers.forEach((p) => {
      const yr = resolvePlayerBirthYear(p);
      if (yr !== null) years.add(yr);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [sessionPlayers]);

  const availablePositionFilterKeys = useMemo(() => {
    const keys = new Set<PositionGroupKey>();
    sessionPlayers.forEach((p) => keys.add(classifyPlayerPositionGroup(p.primaryPosition)));
    return POSITION_GROUP_ORDER.filter((k) => k !== 'other' || keys.has('other'));
  }, [sessionPlayers]);

  const [formData, setFormData] = useState<
    Record<
      string,
      {
        status: AttendanceStatus;
        actualMinutes: number;
        notes: string;
      }
    >
  >({});

  const [isSaved, setIsSaved] = useState(false);
  const [savedCount, setSavedCount] = useState<number>(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!selectedSession) return;
    const initialMap: Record<
      string,
      { status: AttendanceStatus; actualMinutes: number; notes: string }
    > = {};

    sessionPlayers.forEach((p) => {
      const existing = attendanceRecords.find(
        (a) => a.sessionId === selectedSession.id && a.playerId === p.id
      );

      if (existing) {
        initialMap[p.id] = {
          status: existing.status,
          actualMinutes: existing.actualMinutes,
          notes: existing.notes || '',
        };
      } else {
        initialMap[p.id] = {
          status: 'present',
          actualMinutes: selectedSession.actualDurationMinutes || 75,
          notes: '',
        };
      }
    });

    setFormData(initialMap);
    setTouchedPlayerIds(new Set());
  }, [selectedSession?.id, sessionPlayers.length]);

  const handleStatusChange = (playerId: string, status: AttendanceStatus) => {
    const defaultMins = selectedSession?.actualDurationMinutes || 75;
    let mins = defaultMins;

    if (status === 'absent' || status === 'sick' || status === 'excused') {
      mins = 0;
    } else if (status === 'late') {
      mins = Math.max(15, defaultMins - 20);
    }

    setFormData((prev) => ({
      ...prev,
      [playerId]: {
        ...(prev[playerId] || { notes: '' }),
        status,
        actualMinutes: mins,
      },
    }));
    setTouchedPlayerIds((prev) => {
      if (prev.has(playerId)) return prev;
      const next = new Set(prev);
      next.add(playerId);
      return next;
    });
    setSaveError(null);
  };

  const handleMinutesChange = (playerId: string, minutes: number) => {
    setFormData((prev) => ({
      ...prev,
      [playerId]: {
        ...(prev[playerId] || { status: 'present', notes: '' }),
        actualMinutes: clampSessionMinutes(minutes, 0),
      },
    }));
    setTouchedPlayerIds((prev) => {
      if (prev.has(playerId)) return prev;
      const next = new Set(prev);
      next.add(playerId);
      return next;
    });
    setSaveError(null);
  };

  const handleNotesChange = (playerId: string, notes: string) => {
    setFormData((prev) => ({
      ...prev,
      [playerId]: {
        ...(prev[playerId] || {
          status: 'present',
          actualMinutes: selectedSession?.actualDurationMinutes || 75,
        }),
        notes,
      },
    }));
    setTouchedPlayerIds((prev) => {
      if (prev.has(playerId)) return prev;
      const next = new Set(prev);
      next.add(playerId);
      return next;
    });
    setSaveError(null);
  };

  const handleSetAllPresent = (minutes?: number) => {
    const defaultMins = minutes ?? (selectedSession?.actualDurationMinutes || 75);
    setFormData((prev) => {
      const updated = { ...prev };
      sessionPlayers.forEach((p) => {
        updated[p.id] = {
          ...(prev[p.id] || { notes: '' }),
          status: 'present',
          actualMinutes: defaultMins,
        };
      });
      return updated;
    });
    setTouchedPlayerIds(new Set(sessionPlayers.map((p) => p.id)));
    setSaveError(null);
  };

  const handleResetForm = () => {
    if (!selectedSession) return;
    const initialMap: Record<
      string,
      { status: AttendanceStatus; actualMinutes: number; notes: string }
    > = {};

    sessionPlayers.forEach((p) => {
      const existing = attendanceRecords.find(
        (a) => a.sessionId === selectedSession.id && a.playerId === p.id
      );

      if (existing) {
        initialMap[p.id] = {
          status: existing.status,
          actualMinutes: existing.actualMinutes,
          notes: existing.notes || '',
        };
      } else {
        initialMap[p.id] = {
          status: 'present',
          actualMinutes: selectedSession.actualDurationMinutes || 75,
          notes: '',
        };
      }
    });

    setFormData(initialMap);
    setTouchedPlayerIds(new Set());
    setSaveError(null);
  };

  const handleSave = async () => {
    if (!selectedSession) return;
    setIsSubmitting(true);
    setSaveError(null);

    try {
      const defaultMins = selectedSession.actualDurationMinutes || 75;
      const seenPlayerIds = new Set<string>();
      const recordsToSave = sessionPlayers
        .filter((p) => {
          if (!p?.id || seenPlayerIds.has(p.id)) return false;
          seenPlayerIds.add(p.id);
          return true;
        })
        .map((p) => {
          const entry = formData[p.id] || {
            status: 'present',
            actualMinutes: defaultMins,
            notes: '',
          };

          const isAbsentOrSick =
            entry.status === 'absent' || entry.status === 'sick' || entry.status === 'excused';
          const cleanMinutes = isAbsentOrSick
            ? 0
            : clampSessionMinutes(entry.actualMinutes, defaultMins);

          return {
            playerId: p.id,
            status: entry.status,
            actualMinutes: cleanMinutes,
            notes: (entry.notes || '').trim(),
          };
        });

      await saveAttendanceBatch(selectedSession.id, recordsToSave);
      setTouchedPlayerIds(new Set(recordsToSave.map((r) => r.playerId)));
      setSavedCount(recordsToSave.length);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 5000);
    } catch (err: any) {
      console.error('Error saving attendance batch:', err);
      setSaveError(formatUserErrorMessage(err, 'Gagal menyimpan presensi ke basis data.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentCounts = useMemo(() => {
    const counts = {
      present: 0,
      late: 0,
      excused: 0,
      sick: 0,
      absent: 0,
      recorded: 0,
      unrecorded: 0,
      totalMinutes: 0,
    };
    sessionPlayers.forEach((p) => {
      const val = formData[p.id];
      const recorded = savedAttendancePlayerIds.has(p.id) || touchedPlayerIds.has(p.id);
      if (recorded) counts.recorded++;
      else counts.unrecorded++;

      if (val) {
        if (counts[val.status] !== undefined) counts[val.status]++;
        counts.totalMinutes += Number(val.actualMinutes) || 0;
      } else {
        counts.present++;
        counts.totalMinutes += selectedSession?.actualDurationMinutes || 75;
      }
    });
    return counts;
  }, [formData, sessionPlayers, selectedSession, savedAttendancePlayerIds, touchedPlayerIds]);

  const filteredPlayers = useMemo(() => {
    return sessionPlayers.filter((player) => {
      if (!playerMatchesAttendanceSearch(player, searchQuery)) return false;

      if (positionFilter !== 'all') {
        if (classifyPlayerPositionGroup(player.primaryPosition) !== positionFilter) return false;
      }

      if (birthYearFilter !== 'all') {
        const yr = resolvePlayerBirthYear(player);
        if (String(yr || '') !== birthYearFilter) return false;
      }

      if (statusFilter !== 'all') {
        const recorded = savedAttendancePlayerIds.has(player.id) || touchedPlayerIds.has(player.id);
        if (statusFilter === 'unrecorded') {
          if (recorded) return false;
        } else {
          const st = formData[player.id]?.status || 'present';
          if (st !== statusFilter) return false;
        }
      }

      return true;
    });
  }, [
    sessionPlayers,
    searchQuery,
    positionFilter,
    birthYearFilter,
    statusFilter,
    formData,
    savedAttendancePlayerIds,
    touchedPlayerIds,
  ]);

  const allSquadGroupedCounts = useMemo(() => {
    const counts: Record<PositionGroupKey, number> = {
      goalkeeper: 0,
      defender: 0,
      midfielder: 0,
      forward: 0,
      other: 0,
    };
    sessionPlayers.forEach((p) => {
      counts[classifyPlayerPositionGroup(p.primaryPosition)]++;
    });
    return counts;
  }, [sessionPlayers]);

  const groupedFilteredPlayers = useMemo(
    () => groupPlayersByPosition(filteredPlayers),
    [filteredPlayers]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'all' ||
    positionFilter !== 'all' ||
    birthYearFilter !== 'all';

  const forceExpandMatches =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'all' ||
    positionFilter !== 'all' ||
    birthYearFilter !== 'all';

  const handleToggleGroup = (groupKey: PositionGroupKey) => {
    setOpenGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  };

  const handleExpandAllGroups = () => {
    setOpenGroups({
      goalkeeper: true,
      defender: true,
      midfielder: true,
      forward: true,
      other: true,
    });
  };

  const handleCollapseAllGroups = () => {
    setOpenGroups({
      goalkeeper: false,
      defender: false,
      midfielder: false,
      forward: false,
      other: false,
    });
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setPositionFilter('all');
    setBirthYearFilter('all');
  };

  const getPositionGroupVisual = (key: PositionGroupKey) => {
    if (key === 'goalkeeper') {
      return {
        icon: Hand,
        badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
        accentClass: 'border-l-amber-500',
      };
    }
    if (key === 'defender') {
      return {
        icon: Shield,
        badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
        accentClass: 'border-l-blue-600',
      };
    }
    if (key === 'midfielder') {
      return {
        icon: Compass,
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        accentClass: 'border-l-emerald-600',
      };
    }
    if (key === 'forward') {
      return {
        icon: Flame,
        badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
        accentClass: 'border-l-[#F47721]',
      };
    }
    return {
      icon: Users,
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      accentClass: 'border-l-slate-400',
    };
  };

  const attendancePercentage = useMemo(() => {
    if (sessionPlayers.length === 0) return 0;
    const attended = currentCounts.present + currentCounts.late;
    return Math.round((attended / sessionPlayers.length) * 100);
  }, [sessionPlayers.length, currentCounts]);

  // Player Monthly & Daily Recap Filters (strictly player records)
  const [playerRecapMonth, setPlayerRecapMonth] = useState<string>(() => getWibNowParts().monthKey);
  const [playerRecapDate, setPlayerRecapDate] = useState<string>('');
  const [playerRecapCategory, setPlayerRecapCategory] = useState<'all' | PlayerCategory>(
    coachScopedCategory || 'all'
  );

  useEffect(() => {
    if (coachScopedCategory && playerRecapCategory !== coachScopedCategory) {
      setPlayerRecapCategory(coachScopedCategory);
    }
  }, [coachScopedCategory, playerRecapCategory]);

  const effectiveRecapCategory: 'all' | PlayerCategory =
    coachScopedCategory || playerRecapCategory;

  const visibleTeams = useMemo(
    () => teams.filter((t) => t.active !== false && (!coachScopedTeamId || t.id === coachScopedTeamId)),
    [teams, coachScopedTeamId]
  );

  const playerRecapScopeTeamId = coachScopedCategory
    ? getPlayerCategoryId(coachScopedCategory)
    : coachScopedTeamId || (effectiveRecapCategory !== 'all' ? getPlayerCategoryId(effectiveRecapCategory) : 'all');

  const scopedRecapSessions = useMemo(() => {
    return sessions
      .filter((s) => {
        if (!s || s.status === 'cancelled') return false;
        if (playerRecapMonth && !(s.date || '').startsWith(playerRecapMonth)) return false;
        if (playerRecapDate && s.date !== playerRecapDate) return false;
        if (coachScopedTeamId && s.teamId !== 'all' && s.teamId !== coachScopedTeamId) {
          return false;
        }
        if (effectiveRecapCategory !== 'all') {
          const resolved = resolveSessionCategory(s);
          if (resolved && resolved.category !== 'ALL' && resolved.category !== effectiveRecapCategory) {
            // Also include session if it actually holds attendance snapshots for that category
            const hasMatchingAtt = attendanceRecords.some((a) => {
              if (a.sessionId !== s.id) return false;
              const p = activePlayers.find((pl) => pl.id === a.playerId);
              return resolveAttendanceRecordCategory(a, p) === effectiveRecapCategory;
            });
            if (!hasMatchingAtt) return false;
          }
        }
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [
    sessions,
    attendanceRecords,
    activePlayers,
    playerRecapMonth,
    playerRecapDate,
    coachScopedTeamId,
    effectiveRecapCategory,
  ]);

  const recapByCategory = useMemo(() => {
    const monthSessionIds = new Set(
      sessions
        .filter(
          (s) =>
            s &&
            s.status !== 'cancelled' &&
            (!playerRecapMonth || (s.date || '').startsWith(playerRecapMonth)) &&
            (!playerRecapDate || s.date === playerRecapDate) &&
            matchesSessionScope(s, coachScopedTeamId || 'all', { includeAll: true })
        )
        .map((s) => s.id)
    );

    const playersById = new Map(activePlayers.map((p) => [p.id, p]));
    const stats: Record<
      PlayerCategory,
      { present: number; late: number; excused: number; sick: number; absent: number; total: number; rate: number }
    > = {
      PRO: { present: 0, late: 0, excused: 0, sick: 0, absent: 0, total: 0, rate: 0 },
      RISING: { present: 0, late: 0, excused: 0, sick: 0, absent: 0, total: 0, rate: 0 },
      JUNIOR: { present: 0, late: 0, excused: 0, sick: 0, absent: 0, total: 0, rate: 0 },
      BEGINNER: { present: 0, late: 0, excused: 0, sick: 0, absent: 0, total: 0, rate: 0 },
    };

    attendanceRecords.forEach((rec) => {
      if (!rec || !monthSessionIds.has(rec.sessionId)) return;
      const p = playersById.get(rec.playerId);
      const cat = resolveAttendanceRecordCategory(rec, p);
      if (!cat) return;
      stats[cat][rec.status] += 1;
      stats[cat].total += 1;
    });

    PLAYER_CATEGORIES.forEach((cat) => {
      const s = stats[cat];
      s.rate = s.total > 0 ? Math.round(((s.present + s.late) / s.total) * 100) : 0;
    });

    return stats;
  }, [sessions, attendanceRecords, activePlayers, playerRecapMonth, playerRecapDate, coachScopedTeamId]);

  const playerRecapSummary = useMemo(() => {
    const playersById = new Map(activePlayers.map((p) => [p.id, p]));
    const sessionIds = new Set(scopedRecapSessions.map((s) => s.id));
    let present = 0;
    let late = 0;
    let excused = 0;
    let sick = 0;
    let absent = 0;

    attendanceRecords.forEach((rec) => {
      if (!rec || !sessionIds.has(rec.sessionId)) return;
      const p = playersById.get(rec.playerId);
      if (coachScopedTeamId && p && p.teamId !== coachScopedTeamId) return;
      if (effectiveRecapCategory !== 'all') {
        const recCat = resolveAttendanceRecordCategory(rec, p);
        if (recCat !== effectiveRecapCategory) return;
      }
      if (rec.status === 'present') present++;
      else if (rec.status === 'late') late++;
      else if (rec.status === 'excused') excused++;
      else if (rec.status === 'sick') sick++;
      else if (rec.status === 'absent') absent++;
    });

    const totalRecords = present + late + excused + sick + absent;
    const attendanceRate =
      totalRecords > 0 ? Math.round(((present + late) / totalRecords) * 100) : 0;
    return { present, late, excused, sick, absent, totalRecords, attendanceRate };
  }, [scopedRecapSessions, attendanceRecords, activePlayers, coachScopedTeamId, effectiveRecapCategory]);

  const playerMonthlyRecapRows = useMemo(() => {
    const baseRows = buildMonthlyPlayerRecap(
      sessions,
      attendanceRecords,
      activePlayers,
      playerRecapMonth,
      coachScopedTeamId || playerRecapScopeTeamId
    );
    const sessionIds = new Set(scopedRecapSessions.map((s) => s.id));

    return baseRows
      .map((row) => {
        // Compute historical category stats strictly using saved snapshots when filtered
        const recs = attendanceRecords.filter(
          (r) => r.playerId === row.player.id && sessionIds.has(r.sessionId)
        );
        const filteredRecs =
          playerRecapCategory === 'all'
            ? recs
            : recs.filter(
                (r) => resolveAttendanceRecordCategory(r, row.player) === playerRecapCategory
              );
        const explicitCat = getExplicitPlayerCategory(row.player);
        const hasCatMatch =
          playerRecapCategory === 'all' ||
          explicitCat === playerRecapCategory ||
          filteredRecs.length > 0;
        if (!hasCatMatch) return null;

        if (playerRecapCategory === 'all' && !playerRecapDate) {
          return {
            ...row,
            categoryLabel: explicitCat,
          };
        }

        let present = 0;
        let late = 0;
        let excused = 0;
        let sick = 0;
        let absent = 0;
        let totalMinutes = 0;
        filteredRecs.forEach((r) => {
          totalMinutes += Number(r.actualMinutes) || 0;
          if (r.status === 'present') present++;
          else if (r.status === 'late') late++;
          else if (r.status === 'excused') excused++;
          else if (r.status === 'sick') sick++;
          else if (r.status === 'absent') absent++;
        });
        const total = filteredRecs.length;
        const percentage = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
        return {
          player: row.player,
          present,
          late,
          excused,
          sick,
          absent,
          total,
          totalMinutes,
          percentage,
          categoryLabel:
            playerRecapCategory !== 'all' ? playerRecapCategory : explicitCat,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((a, b) => b.percentage - a.percentage || a.player.fullName.localeCompare(b.player.fullName));
  }, [
    sessions,
    attendanceRecords,
    activePlayers,
    playerRecapMonth,
    playerRecapDate,
    playerRecapScopeTeamId,
    playerRecapCategory,
    scopedRecapSessions,
  ]);

  const playerDailySessionsList = useMemo(() => {
    if (!playerRecapDate) return [];
    return scopedRecapSessions.filter((s) => s.date === playerRecapDate);
  }, [scopedRecapSessions, playerRecapDate]);

  // ==========================================
  // B. COACH ATTENDANCE MODULE STATE (STRICTLY SEPARATED)
  // ==========================================
  const staffOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    if (currentUser) {
      map.set(currentUser.id, { id: currentUser.id, name: currentUser.name });
    }
    (usersList || [])
      .filter(
        (u) =>
          u &&
          (u.role === 'admin' || u.role === 'head_coach' || u.role === 'assistant_coach') &&
          u.status === 'approved'
      )
      .forEach((u) => map.set(u.id, { id: u.id, name: u.name }));
    (coachProfiles || []).forEach((cp) => {
      const targetId = cp.userId || cp.id;
      if (!map.has(targetId)) {
        map.set(targetId, { id: targetId, name: cp.name });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [currentUser, usersList, coachProfiles]);

  const [coachFilterMonth, setCoachFilterMonth] = useState<string>(() => getWibNowParts().monthKey);
  const [coachFilterDate, setCoachFilterDate] = useState<string>('');
  const [coachFilterTeamId, setCoachFilterTeamId] = useState<string>(coachScopedTeamId || 'all');

  const [coachFormCoachId, setCoachFormCoachId] = useState<string>(currentUser?.id || '');
  const [coachFormDate, setCoachFormDate] = useState<string>(() => getWibNowParts().dateIso);
  const [coachFormTeamId, setCoachFormTeamId] = useState<string>(coachScopedTeamId || 'all');
  const [coachFormSessionId, setCoachFormSessionId] = useState<string>('');
  const [coachFormLocation, setCoachFormLocation] = useState<string>('Lapangan Utama Castindo');
  const [coachFormStatus, setCoachFormStatus] = useState<CoachAttendanceStatus>('present');
  const [coachFormCheckIn, setCoachFormCheckIn] = useState<string>(() => getWibNowParts().hhmm);
  const [coachFormCheckOut, setCoachFormCheckOut] = useState<string>('');
  const [coachFormNotes, setCoachFormNotes] = useState<string>('');
  const [editingCoachRecordId, setEditingCoachRecordId] = useState<string | null>(null);
  const [coachFeedback, setCoachFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [isSavingCoachAtt, setIsSavingCoachAtt] = useState(false);
  const [deleteCoachTargetId, setDeleteCoachTargetId] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser?.id && !coachFormCoachId) {
      setCoachFormCoachId(currentUser.id);
    }
  }, [currentUser?.id, coachFormCoachId]);

  const todayOwnCoachRecord = useMemo(
    () =>
      (coachAttendances || []).find(
        (r) => r.coachId === currentUser?.id && r.date === wibNow.dateIso
      ) || null,
    [coachAttendances, currentUser?.id, wibNow.dateIso]
  );

  const coachSummaryKPI = useMemo(
    () =>
      calculateCoachAttendanceSummary(coachAttendances, {
        monthKey: coachFilterDate ? undefined : coachFilterMonth,
        dateIso: coachFilterDate || undefined,
        teamId: coachScopedTeamId || coachFilterTeamId,
      }),
    [coachAttendances, coachFilterMonth, coachFilterDate, coachScopedTeamId, coachFilterTeamId]
  );

  const filteredCoachHistory = useMemo(() => {
    const teamScope = coachScopedTeamId || coachFilterTeamId;
    return (coachAttendances || [])
      .filter((r) => {
        if (!r) return false;
        if (coachFilterDate && r.date !== coachFilterDate) return false;
        if (!coachFilterDate && coachFilterMonth && !(r.date || '').startsWith(coachFilterMonth)) {
          return false;
        }
        if (teamScope !== 'all' && r.teamId && r.teamId !== 'all' && r.teamId !== teamScope) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || (b.checkInTime || '').localeCompare(a.checkInTime || ''));
  }, [coachAttendances, coachFilterDate, coachFilterMonth, coachScopedTeamId, coachFilterTeamId]);

  const coachMonthlyRecapRows = useMemo(() => {
    const byCoach = new Map<
      string,
      {
        coachId: string;
        coachName: string;
        present: number;
        late: number;
        excused: number;
        absent: number;
        total: number;
      }
    >();
    filteredCoachHistory.forEach((r) => {
      const cur = byCoach.get(r.coachId) || {
        coachId: r.coachId,
        coachName: r.coachName,
        present: 0,
        late: 0,
        excused: 0,
        absent: 0,
        total: 0,
      };
      cur.total++;
      if (r.status === 'present') cur.present++;
      else if (r.status === 'late') cur.late++;
      else if (r.status === 'excused') cur.excused++;
      else if (r.status === 'absent') cur.absent++;
      byCoach.set(r.coachId, cur);
    });
    return Array.from(byCoach.values()).map((row) => ({
      ...row,
      percentage: row.total > 0 ? Math.round(((row.present + row.late) / row.total) * 100) : 0,
    }));
  }, [filteredCoachHistory]);

  const handleSaveCoachAttendanceForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setIsSavingCoachAtt(true);
    setCoachFeedback(null);
    try {
      const targetCoachId = isAdmin ? coachFormCoachId || currentUser.id : currentUser.id;
      const targetCoachName =
        staffOptions.find((s) => s.id === targetCoachId)?.name || currentUser.name;
      const recordId = editingCoachRecordId || `ca-${coachFormDate}-${targetCoachId}`;
      const isNonAttend = coachFormStatus === 'excused' || coachFormStatus === 'absent';

      await saveCoachAttendance(
        {
          coachId: targetCoachId,
          coachName: targetCoachName,
          date: coachFormDate,
          teamId: coachScopedTeamId || coachFormTeamId,
          sessionId: coachFormSessionId,
          location: coachFormLocation.trim() || 'Lapangan Utama Castindo',
          status: coachFormStatus,
          checkInTime: isNonAttend ? '-' : coachFormCheckIn || wibNow.hhmm,
          checkOutTime: isNonAttend ? '' : coachFormCheckOut.trim(),
          notes: coachFormNotes.trim(),
        },
        recordId
      );
      setEditingCoachRecordId(null);
      setCoachFormNotes('');
      setCoachFeedback({
        type: 'ok',
        msg: `Presensi pelatih ${targetCoachName} (${formatIndonesianDate(coachFormDate)}) berhasil disimpan.`,
      });
    } catch (err) {
      setCoachFeedback({
        type: 'err',
        msg: formatUserErrorMessage(err, 'Gagal menyimpan presensi pelatih.'),
      });
    } finally {
      setIsSavingCoachAtt(false);
    }
  };

  const handleQuickCoachCheckIn = async (targetAction: 'checkin' | 'checkout') => {
    if (!currentUser) return;
    setIsSavingCoachAtt(true);
    setCoachFeedback(null);
    try {
      if (targetAction === 'checkin') {
        const recordId = `ca-${wibNow.dateIso}-${currentUser.id}`;
        await saveCoachAttendance(
          {
            coachId: currentUser.id,
            coachName: currentUser.name,
            date: wibNow.dateIso,
            teamId: coachScopedTeamId || coachFormTeamId,
            sessionId: coachFormSessionId,
            location: coachFormLocation.trim() || 'Lapangan Utama Castindo',
            status: 'present',
            checkInTime: wibNow.hhmm,
            notes: coachFormNotes.trim() || 'Check-in harian pelatih',
          },
          recordId
        );
        setCoachFeedback({
          type: 'ok',
          msg: `Check-In pelatih berhasil dicatat pada ${wibNow.hhmm} WIB.`,
        });
      } else if (todayOwnCoachRecord) {
        await saveCoachAttendance(
          {
            ...todayOwnCoachRecord,
            checkOutTime: wibNow.hhmm,
          },
          todayOwnCoachRecord.id
        );
        setCoachFeedback({
          type: 'ok',
          msg: `Check-Out pelatih berhasil dicatat pada ${wibNow.hhmm} WIB.`,
        });
      }
    } catch (err) {
      setCoachFeedback({
        type: 'err',
        msg: formatUserErrorMessage(err, 'Gagal memperbarui check-in/check-out pelatih.'),
      });
    } finally {
      setIsSavingCoachAtt(false);
    }
  };

  const handleEditCoachRow = (rec: CoachAttendanceRecord) => {
    setEditingCoachRecordId(rec.id);
    setCoachFormCoachId(rec.coachId);
    setCoachFormDate(rec.date);
    setCoachFormTeamId(rec.teamId || 'all');
    setCoachFormSessionId(rec.sessionId || '');
    setCoachFormLocation(rec.location || 'Lapangan Utama Castindo');
    setCoachFormStatus(rec.status);
    setCoachFormCheckIn(rec.checkInTime === '-' ? wibNow.hhmm : rec.checkInTime);
    setCoachFormCheckOut(rec.checkOutTime || '');
    setCoachFormNotes(rec.notes || '');
  };

  const handleConfirmDeleteCoachAttendance = async () => {
    if (!deleteCoachTargetId) return;
    try {
      await deleteCoachAttendance(deleteCoachTargetId);
      setCoachFeedback({ type: 'ok', msg: 'Catatan presensi pelatih berhasil dihapus.' });
    } catch (err) {
      setCoachFeedback({
        type: 'err',
        msg: formatUserErrorMessage(err, 'Gagal menghapus catatan presensi pelatih.'),
      });
    } finally {
      setDeleteCoachTargetId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Category Switcher: Presensi Pemain vs Presensi Pelatih (Strictly Separated) */}
      <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
            Sistem Presensi Terpisah · WIB {wibNow.timeStr}
          </p>
          <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0F2744]">
            {activeCategory === 'players'
              ? 'Modul Presensi & Rekap Pemain'
              : 'Modul Presensi & Rekap Pelatih'}
          </h2>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveCategory('players')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeCategory === 'players'
                ? 'bg-[#0F2744] text-white'
                : 'text-[#475D78] hover:text-[#0F2744]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Presensi Pemain</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveCategory('coaches')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeCategory === 'coaches'
                ? 'bg-[#0F2744] text-white'
                : 'text-[#475D78] hover:text-[#0F2744]'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Presensi Pelatih</span>
          </button>
        </div>
      </div>

      {/* ====================================================== */}
      {/* CATEGORY 1: PRESENSI PEMAIN                            */}
      {/* ====================================================== */}
      {activeCategory === 'players' && (
        <div className="space-y-6">
          {/* Sub-tab: Input per Sesi vs Rekap Harian & Bulanan */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-white border border-[#DCE4EE] rounded-xl">
              <button
                type="button"
                onClick={() => setPlayerSubTab('input')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  playerSubTab === 'input'
                    ? 'bg-[#1D4E89] text-white'
                    : 'text-[#475D78] hover:text-[#0F2744]'
                }`}
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>Input Presensi Sesi</span>
              </button>
              <button
                type="button"
                onClick={() => setPlayerSubTab('recap')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  playerSubTab === 'recap'
                    ? 'bg-[#1D4E89] text-white'
                    : 'text-[#475D78] hover:text-[#0F2744]'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Rekap Harian & Bulanan</span>
              </button>
            </div>

            <span className="text-xs text-[#475D78]">
              Statistik pemain dihitung eksklusif dari catatan presensi atlet (terpisah dari staf pelatih).
            </span>
          </div>

          {playerSubTab === 'input' ? (
            <>
              {/* Session Selector Card */}
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#DCE4EE]">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#475D78] mb-1.5 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#1D4E89]" />
                      <span>Pilih Sesi Latihan untuk Presensi:</span>
                    </label>
                    <select
                      value={selectedSessionId}
                      onChange={(e) => {
                        setSelectedSessionId(e.target.value);
                        setIsSaved(false);
                        setSaveError(null);
                      }}
                      className="w-full sm:w-auto min-w-72 px-3.5 py-2 text-xs font-bold text-[#0F2744] bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                    >
                      {availableSessions.map((s) => {
                        const sTeam = teams.find((t) => t.id === s.teamId);
                        const sCat = getSessionCategoryDisplayMeta(s, sTeam?.name);
                        return (
                          <option key={s.id} value={s.id}>
                            [{sCat.shortLabel}] {formatIndonesianDate(s.date)} — {s.focus} ({s.time})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {selectedSession && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSetAllPresent()}
                        className="px-3 py-2 text-xs font-bold text-[#0F2744] bg-[#EEF4FB] hover:bg-[#E1ECF9] border border-[#C7D8EC] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        title="Tandai semua pemain hadir dengan durasi penuh"
                      >
                        Set Semua Hadir
                      </button>
                      <button
                        type="button"
                        onClick={handleResetForm}
                        className="p-2 text-[#475D78] hover:text-[#0F2744] hover:bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl transition-colors cursor-pointer"
                        title="Muat ulang data presensi dari server"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleSave}
                        disabled={isSubmitting || sessionPlayers.length === 0}
                        className="inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-bold text-white bg-[#1D4E89] hover:bg-[#163C6B] rounded-xl transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {isSubmitting ? (
                          <>
                            <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            <span>Menyimpan...</span>
                          </>
                        ) : (
                          <>
                            <Save className="w-3.5 h-3.5" />
                            <span>Simpan Presensi ({sessionPlayers.length} Pemain)</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {selectedSession && (
                  <div className="mt-4 pt-3.5 border-t border-[#DCE4EE] flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs text-[#475D78]">
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                      <span
                        title={`Kategori otomatis mengikuti jadwal (ID: ${selectedSessionCategoryMeta.categoryId})`}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-extrabold tracking-wider border ${selectedSessionCategoryMeta.badgeBg} ${selectedSessionCategoryMeta.badgeText} ${selectedSessionCategoryMeta.badgeBorder}`}
                      >
                        <span>{selectedSessionCategoryMeta.shortLabel}</span>
                        {selectedSessionCategoryMeta.category !== 'LEGACY' &&
                          selectedSessionCategoryMeta.category !== 'ALL' && (
                            <span className="font-mono text-[10px] opacity-80">
                              ({selectedSessionCategoryMeta.birthYearLabel})
                            </span>
                          )}
                      </span>
                      <span className="text-[11px] text-[#475D78]">
                        Kategori otomatis dari jadwal ·{' '}
                        <span className="font-mono font-semibold text-[#0F2744]">
                          {selectedSessionCategoryMeta.categoryId}
                        </span>
                      </span>
                      <span>·</span>
                      <span>
                        Fokus:{' '}
                        <strong className="text-[#0F2744] font-bold">
                          {selectedSession.focus}
                        </strong>
                      </span>
                      <span>·</span>
                      <span className="cfa-tabular">
                        Durasi:{' '}
                        <strong className="text-[#0F2744] font-bold">
                          {selectedSession.actualDurationMinutes || 75} Menit
                        </strong>
                      </span>
                      <span>·</span>
                      <span>
                        Pelatih:{' '}
                        <strong className="text-[#0F2744] font-bold">
                          {selectedSession.coachName}
                        </strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs font-bold cfa-tabular">
                      <span className="text-[#1D4E89]">{currentCounts.present} Hadir</span>
                      <span className="text-[#1D4E89]">{currentCounts.late} Terlambat</span>
                      <span className="text-[#1D4E89]">{currentCounts.excused} Izin</span>
                      <span className="text-[#1D4E89]">{currentCounts.sick} Sakit</span>
                      <span className="text-rose-700">{currentCounts.absent} Absen</span>
                      <span className="text-[#0F2744]">({attendancePercentage}%)</span>
                    </div>
                  </div>
                )}
              </div>

              {shouldWarnUncategorized && (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-amber-950 text-xs space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          Peringatan: {uncategorizedPlayers.length} atlet aktif belum memiliki kategori pada profilnya
                        </p>
                        <p className="text-[11px] text-amber-800 mt-0.5">
                          Sesuai aturan integrasi, atlet tanpa kategori tidak dimasukkan otomatis ke kelompok{' '}
                          <strong>{selectedSessionCategoryMeta.shortLabel}</strong>. Tetapkan kategori mereka di menu Database Pemain terlebih dahulu.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowUncategorizedList((prev) => !prev)}
                      className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[11px] cursor-pointer shrink-0"
                    >
                      {showUncategorizedList ? 'Sembunyikan Daftar' : 'Lihat Daftar'}
                    </button>
                  </div>
                  {showUncategorizedList && (
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-amber-200/80">
                      {uncategorizedPlayers.map((up) => (
                        <span
                          key={up.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-amber-200 text-[11px] font-medium text-amber-950"
                        >
                          <span className="font-semibold">{up.fullName}</span>
                          <span className="font-mono text-[10px] text-amber-700">
                            ({up.birthYear || '-'})
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {selectedSession && sessionMatching.extraRecordedCount > 0 && (
                <div className="px-3.5 py-2.5 bg-[#EEF4FB] border border-[#C7D8EC] rounded-xl text-[#0F2744] text-[11px] flex items-center gap-2">
                  <CalendarCheck className="w-3.5 h-3.5 text-[#1D4E89] shrink-0" />
                  <span>
                    Menampilkan <strong>{sessionMatching.extraRecordedCount}</strong> atlet tambahan dari riwayat presensi sesi ini yang telah tersimpan sebelumnya. Perubahan kategori saat ini tidak menghapus riwayat tersebut.
                  </span>
                </div>
              )}

              {isSaved && (
                <div className="p-3.5 bg-[#EEF4FB] border border-[#C7D8EC] text-[#0F2744] text-xs font-bold rounded-xl flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-[#1D4E89] shrink-0" />
                    <div>
                      <span>
                        Presensi untuk <strong>{savedCount} atlet</strong> pada sesi{' '}
                        <strong>{selectedSession?.id}</strong> berhasil disimpan ke basis data!
                      </span>
                      <span className="block text-[11px] text-[#0F2744] font-medium mt-0.5">
                        Menit latihan telah disinkronkan otomatis ke modul Training Load RPE.
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSaved(false)}
                    className="px-2.5 py-1 text-xs font-semibold text-[#0F2744] hover:bg-[#EEF4FB] rounded-lg cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              )}

              {saveError && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-950 text-xs font-bold rounded-xl flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0" />
                    <span>{saveError}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSave}
                      className="px-3 py-1 bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Coba Lagi
                    </button>
                    <button
                      type="button"
                      onClick={() => setSaveError(null)}
                      className="px-2 py-1 text-xs text-rose-800 hover:underline cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              )}

              {selectedSession && (
                <div className="p-3.5 bg-white border border-[#DCE4EE] rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#0F2744] flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-[#1D4E89]" />
                      <span>Aksi Cepat:</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleSetAllPresent(selectedSession.actualDurationMinutes || 75)
                      }
                      className="px-2.5 py-1.5 bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Hadir ({selectedSession.actualDurationMinutes || 75}m)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetAllPresent(60)}
                      className="px-2.5 py-1.5 bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Hadir (60m)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetAllPresent(90)}
                      className="px-2.5 py-1.5 bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Hadir (90m)
                    </button>
                    {canAccessAllTeams && (
                      <button
                        type="button"
                        onClick={() => setShowAllPlayers(!showAllPlayers)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap shrink-0 ${
                          showAllPlayers
                            ? 'bg-[#0F2744] text-white border-[#0F2744]'
                            : 'bg-[#F5F7FA] text-[#475D78] hover:bg-[#EEF4FB] border-[#DCE4EE]'
                        }`}
                      >
                        {showAllPlayers ? 'Tampilkan Tim Ini Saja' : 'Sertakan Seluruh Skuad'}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-[#475D78] cfa-tabular">
                    <span>
                      Persentase Kehadiran:{' '}
                      <strong className="text-[#0F2744] font-extrabold">{attendancePercentage}%</strong>
                    </span>
                    <span className="text-[#C7D8EC]">·</span>
                    <span>
                      Total Menit:{' '}
                      <strong className="text-[#0F2744] font-extrabold">{currentCounts.totalMinutes}m</strong>
                    </span>
                  </div>
                </div>
              )}

              {/* Live Attendance Summary Cards (8 Metrics — clickable quick filters) */}
              {selectedSession && sessionPlayers.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 cfa-tabular">
                  {[
                    {
                      key: 'total' as const,
                      label: 'Total Atlet',
                      value: sessionPlayers.length,
                      targetFilter: 'all' as const,
                      tone: 'bg-[#0F2744] text-white border-[#0F2744]',
                      subTone: 'text-[#C7DCF2]',
                    },
                    {
                      key: 'recorded' as const,
                      label: 'Sudah Diabsen',
                      value: currentCounts.recorded,
                      targetFilter: null,
                      tone: 'bg-[#EEF4FB] text-[#0F2744] border-[#C7D8EC]',
                      subTone: 'text-[#1D4E89]',
                    },
                    {
                      key: 'unrecorded' as const,
                      label: 'Belum Diabsen',
                      value: currentCounts.unrecorded,
                      targetFilter: 'unrecorded' as const,
                      tone:
                        currentCounts.unrecorded > 0
                          ? 'bg-slate-50 text-slate-900 border-slate-300'
                          : 'bg-white text-slate-500 border-[#DCE4EE]',
                      subTone: 'text-slate-600',
                    },
                    {
                      key: 'present' as const,
                      label: 'Hadir',
                      value: currentCounts.present,
                      targetFilter: 'present' as const,
                      tone: 'bg-emerald-50 text-emerald-950 border-emerald-200',
                      subTone: 'text-emerald-700',
                    },
                    {
                      key: 'late' as const,
                      label: 'Terlambat',
                      value: currentCounts.late,
                      targetFilter: 'late' as const,
                      tone: 'bg-amber-50 text-amber-950 border-amber-200',
                      subTone: 'text-amber-700',
                    },
                    {
                      key: 'excused' as const,
                      label: 'Izin',
                      value: currentCounts.excused,
                      targetFilter: 'excused' as const,
                      tone: 'bg-blue-50 text-blue-950 border-blue-200',
                      subTone: 'text-blue-700',
                    },
                    {
                      key: 'sick' as const,
                      label: 'Sakit',
                      value: currentCounts.sick,
                      targetFilter: 'sick' as const,
                      tone: 'bg-purple-50 text-purple-950 border-purple-200',
                      subTone: 'text-purple-700',
                    },
                    {
                      key: 'absent' as const,
                      label: 'Absen',
                      value: currentCounts.absent,
                      targetFilter: 'absent' as const,
                      tone: 'bg-rose-50 text-rose-950 border-rose-200',
                      subTone: 'text-rose-700',
                    },
                  ].map((card) => {
                    const isActive = card.targetFilter !== null && statusFilter === card.targetFilter;
                    const isInteractive = card.targetFilter !== null;
                    return (
                      <button
                        key={card.key}
                        type="button"
                        disabled={!isInteractive}
                        onClick={() => {
                          if (!card.targetFilter) return;
                          setStatusFilter((prev) =>
                            prev === card.targetFilter && card.targetFilter !== 'all'
                              ? 'all'
                              : card.targetFilter!
                          );
                        }}
                        className={`p-3 rounded-xl border text-left transition-all ${card.tone} ${
                          isInteractive ? 'cursor-pointer hover:brightness-[0.98]' : 'cursor-default'
                        } ${isActive ? 'ring-2 ring-[#F47721] ring-offset-1' : ''}`}
                      >
                        <div className={`text-[10px] font-bold uppercase tracking-wider truncate ${card.subTone}`}>
                          {card.label}
                        </div>
                        <div className="font-display text-xl sm:text-2xl font-extrabold leading-tight mt-0.5">
                          {card.value}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Search, Filters & Accordion Controls */}
              {selectedSession && (
                <div className="bg-white rounded-2xl border border-[#DCE4EE] overflow-hidden">
                  <div className="p-4 bg-[#F5F7FA] border-b border-[#DCE4EE] space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#0F2744]">
                        <Users className="w-4 h-4 text-[#1D4E89] shrink-0" />
                        <span>
                          Daftar Pemain ({filteredPlayers.length} dari {sessionPlayers.length} Atlet)
                        </span>
                        <span className="hidden md:inline text-[11px] text-[#475D78] font-normal">
                          · Dikelompokkan berdasarkan posisi & diurutkan alfabetis
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleExpandAllGroups}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0F2744] bg-white hover:bg-[#EEF4FB] border border-[#DCE4EE] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <ChevronsUpDown className="w-3.5 h-3.5 text-[#1D4E89]" />
                          <span>Buka Semua</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCollapseAllGroups}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#475D78] bg-white hover:bg-[#EEF4FB] border border-[#DCE4EE] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>Tutup Semua</span>
                        </button>
                      </div>
                    </div>

                    {/* Search Bar & Dropdown Filters */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                      <div className="relative md:col-span-5">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#627D98]" />
                        <input
                          type="text"
                          placeholder="Cari nama lengkap, panggilan, atau ID atlet..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full pl-9 pr-8 py-2 text-xs font-medium bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] placeholder:text-[#627D98] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Hapus pencarian"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[#627D98] hover:text-[#0F2744] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="md:col-span-3">
                        <select
                          aria-label="Filter posisi"
                          value={positionFilter}
                          onChange={(e) =>
                            setPositionFilter(e.target.value as 'all' | PositionGroupKey)
                          }
                          className="w-full px-3 py-2 text-xs font-semibold bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                        >
                          <option value="all">Semua Posisi</option>
                          {availablePositionFilterKeys.map((key) => (
                            <option key={key} value={key}>
                              {POSITION_GROUP_META[key].label} ({allSquadGroupedCounts[key]})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <select
                          aria-label="Filter tahun kelahiran"
                          value={birthYearFilter}
                          onChange={(e) => setBirthYearFilter(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-semibold bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                        >
                          <option value="all">Semua Usia</option>
                          {availableBirthYears.map((yr) => {
                            const refYear = Number.parseInt(
                              (selectedSession?.date || String(new Date().getFullYear())).slice(0, 4),
                              10
                            );
                            const approxAge = Number.isFinite(refYear) ? refYear - yr : null;
                            return (
                              <option key={yr} value={String(yr)}>
                                {yr}
                                {approxAge !== null && approxAge > 0 && approxAge < 30
                                  ? ` (U-${approxAge})`
                                  : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <select
                          aria-label="Filter status kehadiran"
                          value={statusFilter}
                          onChange={(e) =>
                            setStatusFilter(e.target.value as 'all' | AttendanceStatus | 'unrecorded')
                          }
                          className="w-full px-3 py-2 text-xs font-semibold bg-white border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                        >
                          <option value="all">Semua Status</option>
                          <option value="present">Hadir ({currentCounts.present})</option>
                          <option value="late">Terlambat ({currentCounts.late})</option>
                          <option value="excused">Izin ({currentCounts.excused})</option>
                          <option value="sick">Sakit ({currentCounts.sick})</option>
                          <option value="absent">Absen ({currentCounts.absent})</option>
                          <option value="unrecorded">
                            Belum Diabsen ({currentCounts.unrecorded})
                          </option>
                        </select>
                      </div>
                    </div>

                    {/* Quick Status Filter Pills */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-[#475D78] inline-flex items-center gap-1 mr-1">
                          <Filter className="w-3 h-3 text-[#1D4E89]" />
                          <span>Filter Cepat:</span>
                        </span>
                        {(
                          [
                            { id: 'all', label: 'Semua Pemain', count: sessionPlayers.length },
                            { id: 'present', label: 'Hadir', count: currentCounts.present },
                            { id: 'late', label: 'Terlambat', count: currentCounts.late },
                            { id: 'excused', label: 'Izin', count: currentCounts.excused },
                            { id: 'sick', label: 'Sakit', count: currentCounts.sick },
                            { id: 'absent', label: 'Absen', count: currentCounts.absent },
                            { id: 'unrecorded', label: 'Belum Diabsen', count: currentCounts.unrecorded },
                          ] as const
                        ).map((pill) => {
                          const active = statusFilter === pill.id;
                          return (
                            <button
                              key={pill.id}
                              type="button"
                              onClick={() => setStatusFilter(pill.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 cfa-tabular ${
                                active
                                  ? 'bg-[#0F2744] text-white border-[#0F2744]'
                                  : 'bg-white text-[#475D78] border-[#DCE4EE] hover:bg-[#EEF4FB] hover:text-[#0F2744]'
                              }`}
                            >
                              {pill.label} ({pill.count})
                            </button>
                          );
                        })}
                      </div>

                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={handleResetFilters}
                          className="text-[11px] font-bold text-[#C2540A] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Reset Semua Filter
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Position-Grouped Accordion Body */}
                  {groupedFilteredPlayers.length > 0 ? (
                    <div className="p-3 sm:p-4 space-y-3 bg-[#F8FAFC]">
                      {groupedFilteredPlayers.map((bucket) => {
                        const visual = getPositionGroupVisual(bucket.key);
                        const GroupIcon = visual.icon;
                        const isOpen = forceExpandMatches || Boolean(openGroups[bucket.key]);
                        const totalInSquadGroup = allSquadGroupedCounts[bucket.key] || bucket.players.length;
                        const groupStatusCounts = bucket.players.reduce(
                          (acc, p) => {
                            const st = formData[p.id]?.status || 'present';
                            acc[st]++;
                            return acc;
                          },
                          { present: 0, late: 0, excused: 0, sick: 0, absent: 0 } as Record<
                            AttendanceStatus,
                            number
                          >
                        );

                        return (
                          <section
                            key={bucket.key}
                            className={`bg-white rounded-2xl border border-[#DCE4EE] border-l-4 ${visual.accentClass} overflow-hidden shadow-2xs`}
                          >
                            {/* Group Header (Accordion Toggle) */}
                            <button
                              type="button"
                              aria-expanded={isOpen}
                              onClick={() => handleToggleGroup(bucket.key)}
                              className="w-full px-4 py-3.5 bg-white hover:bg-[#F5F7FA] transition-colors flex flex-wrap items-center justify-between gap-3 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${visual.badgeClass}`}
                                >
                                  <GroupIcon className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="font-display font-extrabold text-sm text-[#0F2744]">
                                      {bucket.meta.label}
                                    </h3>
                                    <span className="px-2 py-0.5 rounded-md bg-[#EEF4FB] border border-[#C7D8EC] text-[#0F2744] text-[11px] font-bold cfa-tabular">
                                      {hasActiveFilters
                                        ? `${bucket.players.length} / ${totalInSquadGroup} Atlet`
                                        : `${bucket.players.length} Atlet`}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#475D78] mt-0.5 cfa-tabular">
                                    <span className="text-emerald-700 font-semibold">
                                      {groupStatusCounts.present} Hadir
                                    </span>
                                    {groupStatusCounts.late > 0 && (
                                      <span className="text-amber-700 font-semibold">
                                        · {groupStatusCounts.late} Terlambat
                                      </span>
                                    )}
                                    {groupStatusCounts.excused > 0 && (
                                      <span className="text-blue-700 font-semibold">
                                        · {groupStatusCounts.excused} Izin
                                      </span>
                                    )}
                                    {groupStatusCounts.sick > 0 && (
                                      <span className="text-purple-700 font-semibold">
                                        · {groupStatusCounts.sick} Sakit
                                      </span>
                                    )}
                                    {groupStatusCounts.absent > 0 && (
                                      <span className="text-rose-700 font-semibold">
                                        · {groupStatusCounts.absent} Absen
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F5F7FA] border border-[#DCE4EE] text-[11px] font-bold text-[#0F2744] shrink-0">
                                <span>{isOpen ? 'Tutup' : 'Buka'}</span>
                                {isOpen ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </span>
                            </button>

                            {/* Group Athlete Rows */}
                            {isOpen && (
                              <div className="divide-y divide-[#E6ECF3] border-t border-[#DCE4EE]">
                                {bucket.players.map((player) => {
                                  const current = formData[player.id] || {
                                    status: 'present',
                                    actualMinutes: selectedSession.actualDurationMinutes || 75,
                                    notes: '',
                                  };
                                  const recorded = isPlayerRecorded(player.id);
                                  const birthYr = resolvePlayerBirthYear(player);

                                  return (
                                    <div
                                      key={player.id}
                                      className="p-4 hover:bg-[#F8FAFC] transition-colors flex flex-col xl:flex-row xl:items-center justify-between gap-3.5 text-xs"
                                    >
                                      {/* Athlete Identity */}
                                      <div className="flex items-start sm:items-center gap-3 min-w-0 xl:w-[300px] xl:shrink-0">
                                        <div className="w-10 h-10 rounded-xl bg-[#0F2744] text-white font-display font-extrabold flex items-center justify-center text-sm shrink-0">
                                          {(player.nickname || player.fullName || '?')
                                            .charAt(0)
                                            .toUpperCase()}
                                        </div>
                                        <div className="min-w-0 space-y-0.5">
                                          <div className="font-bold text-[#0F2744] text-sm leading-snug">
                                            {player.fullName}{' '}
                                            {player.nickname && (
                                              <span className="text-xs text-[#627D98] font-normal">
                                                ({player.nickname})
                                              </span>
                                            )}
                                          </div>
                                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#475D78]">
                                            <span className="font-mono">{player.id}</span>
                                            {(() => {
                                              const savedRec = attendanceRecords.find(
                                                (a) =>
                                                  a.sessionId === selectedSession.id &&
                                                  a.playerId === player.id
                                              );
                                              const rowCat = resolveAttendanceRecordCategory(
                                                savedRec,
                                                player
                                              );
                                              if (!rowCat) {
                                                return (
                                                  <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9px] font-bold">
                                                    Tanpa Kategori
                                                  </span>
                                                );
                                              }
                                              const cMeta = PLAYER_CATEGORY_META[rowCat];
                                              return (
                                                <span
                                                  className={`px-1.5 py-0.5 rounded border text-[9px] font-extrabold tracking-wider ${cMeta.badgeBg} ${cMeta.badgeText} ${cMeta.badgeBorder}`}
                                                >
                                                  {cMeta.label}
                                                </span>
                                              );
                                            })()}
                                            <span>·</span>
                                            <span>{player.primaryPosition || 'Belum diisi'}</span>
                                            {birthYr && (
                                              <>
                                                <span>·</span>
                                                <span className="cfa-tabular">Lahir {birthYr}</span>
                                              </>
                                            )}
                                            {!recorded && (
                                              <span className="ml-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-semibold">
                                                Belum diabsen
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      </div>

                                      {/* Attendance Status Buttons */}
                                      <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5">
                                        {(
                                          [
                                            'present',
                                            'late',
                                            'excused',
                                            'sick',
                                            'absent',
                                          ] as AttendanceStatus[]
                                        ).map((st) => {
                                          const isSelected = current.status === st;
                                          const badge = ATTENDANCE_BADGES[st];
                                          return (
                                            <button
                                              key={st}
                                              type="button"
                                              onClick={() => handleStatusChange(player.id, st)}
                                              className={`px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-[34px] text-xs font-bold rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                                                isSelected
                                                  ? `${badge.bg} ring-2 ring-[#0F2744]`
                                                  : 'bg-[#F5F7FA] text-[#475D78] hover:bg-[#EEF4FB] border-[#DCE4EE]'
                                              }`}
                                            >
                                              {badge.label}
                                            </button>
                                          );
                                        })}
                                      </div>

                                      {/* Actual Minutes & Optional Notes */}
                                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-0.5 xl:pt-0 xl:shrink-0">
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <label
                                            htmlFor={`att-mins-${player.id}`}
                                            className="text-[11px] font-semibold text-[#475D78] whitespace-nowrap"
                                          >
                                            Menit:
                                          </label>
                                          <input
                                            id={`att-mins-${player.id}`}
                                            type="number"
                                            min="0"
                                            max="180"
                                            value={current.actualMinutes}
                                            onChange={(e) =>
                                              handleMinutesChange(player.id, Number(e.target.value))
                                            }
                                            disabled={
                                              current.status === 'absent' ||
                                              current.status === 'sick' ||
                                              current.status === 'excused'
                                            }
                                            className="w-20 px-2.5 py-2 sm:py-1.5 border border-[#DCE4EE] rounded-lg text-center font-bold text-[#0F2744] bg-white cfa-tabular focus:ring-2 focus:ring-[#1D4E89] disabled:bg-gray-100 disabled:text-gray-400"
                                          />
                                        </div>

                                        <input
                                          type="text"
                                          placeholder="Catatan kehadiran (opsional)..."
                                          value={current.notes}
                                          onChange={(e) =>
                                            handleNotesChange(player.id, e.target.value)
                                          }
                                          className="flex-1 sm:w-52 px-3 py-2 sm:py-1.5 text-xs bg-white border border-[#DCE4EE] rounded-lg text-[#0F2744] focus:ring-2 focus:ring-[#1D4E89] placeholder:text-[#627D98]"
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </section>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-8 text-center text-xs text-[#475D78] bg-white">
                      {hasActiveFilters ? (
                        <div className="space-y-2">
                          <p className="font-bold text-[#0F2744]">
                            Tidak ada atlet yang cocok dengan pencarian atau filter yang dipilih.
                          </p>
                          <button
                            type="button"
                            onClick={handleResetFilters}
                            className="px-4 py-2 rounded-xl bg-[#EEF4FB] hover:bg-[#DCE9F7] text-[#1D4E89] font-bold cursor-pointer"
                          >
                            Reset Semua Filter
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <p className="font-bold text-[#0F2744]">
                            {coachScopedCategory
                              ? `Belum ada atlet aktif yang ditetapkan pada kategori ${formatPlayerCategoryLabel(coachScopedCategory)}.`
                              : 'Belum ada atlet aktif terdaftar pada kategori sesi ini.'}
                          </p>
                          <p className="text-[11px] text-[#475D78]">
                            {coachScopedCategory
                              ? 'Pastikan profil pemain sudah memiliki kategori pembinaan yang sesuai di menu Database Pemain.'
                              : 'Tetapkan kategori pemain di menu Database Pemain agar daftar hadir muncul otomatis.'}
                          </p>
                          {canAccessAllTeams && (
                            <button
                              type="button"
                              onClick={() => setShowAllPlayers(true)}
                              className="text-xs text-[#1D4E89] hover:underline cursor-pointer font-semibold"
                            >
                              Tampilkan Seluruh Skuad Akademi
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Footer Save Bar */}
                  <div className="p-4 bg-[#F5F7FA] border-t border-[#DCE4EE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-[#475D78] cfa-tabular">
                      <span>
                        Total Menit Partisipasi Skuad:{' '}
                        <strong className="text-[#0F2744]">
                          {currentCounts.totalMinutes} Menit
                        </strong>
                      </span>
                      <span className="hidden sm:inline">
                        {' '}
                        · Sudah diabsen:{' '}
                        <strong className="text-[#0F2744]">
                          {currentCounts.recorded}/{sessionPlayers.length}
                        </strong>
                        {' '}· Tersinkronisasi langsung ke analitik Foster RPE.
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={isSubmitting || sessionPlayers.length === 0}
                      className="inline-flex items-center justify-center space-x-1.5 px-6 py-2.5 text-xs font-bold text-white bg-[#1D4E89] hover:bg-[#163C6B] rounded-xl transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {isSubmitting ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Menyimpan Presensi...</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4" />
                          <span>Simpan Seluruh Presensi ({sessionPlayers.length} Pemain)</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {!selectedSession && (
                <div className="bg-white p-12 rounded-2xl border border-[#DCE4EE] text-center text-[#475D78]">
                  <CalendarCheck className="w-12 h-12 mx-auto mb-2 opacity-40" />
                  <p className="text-xs">
                    Belum ada sesi latihan yang dibuat. Buat sesi latihan terlebih dahulu di menu
                    Jadwal & Sesi Latihan.
                  </p>
                </div>
              )}
            </>
          ) : (
            /* PLAYER MONTHLY & DAILY RECAP */
            <div className="space-y-5">
              {/* Filter Bar */}
              <div className="bg-white p-4 rounded-2xl border border-[#DCE4EE] flex flex-wrap items-end gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                    Bulan Rekap
                  </label>
                  <input
                    type="month"
                    value={playerRecapMonth}
                    onChange={(e) => setPlayerRecapMonth(e.target.value)}
                    className="px-3 py-1.5 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-semibold text-[#0F2744]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                    Filter Tanggal Harian (Opsional)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={playerRecapDate}
                      onChange={(e) => setPlayerRecapDate(e.target.value)}
                      className="px-3 py-1.5 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-semibold text-[#0F2744]"
                    />
                    {playerRecapDate && (
                      <button
                        type="button"
                        onClick={() => setPlayerRecapDate('')}
                        className="px-2.5 py-1.5 text-xs font-bold text-[#1D4E89] hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                    Kategori Kelompok Pembinaan
                  </label>
                  <select
                    aria-label="Filter kategori kelompok rekap"
                    value={effectiveRecapCategory}
                    onChange={(e) => {
                      if (coachScopedCategory) return;
                      setPlayerRecapCategory(e.target.value as 'all' | PlayerCategory);
                    }}
                    disabled={Boolean(coachScopedCategory)}
                    className="px-3 py-1.5 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-bold text-[#0F2744] disabled:opacity-80"
                  >
                    {!coachScopedCategory && <option value="all">{ALL_GROUPS_LABEL}</option>}
                    {(coachScopedCategory ? [coachScopedCategory] : PLAYER_CATEGORIES).map((cat) => (
                      <option key={cat} value={cat}>
                        {formatPlayerCategoryLabel(cat)}
                      </option>
                    ))}
                  </select>
                </div>
                {coachScopedTeamId && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                      Cakupan Tim Lama
                    </label>
                    <select
                      value={coachScopedTeamId}
                      disabled
                      className="px-3 py-1.5 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-semibold text-[#0F2744] opacity-80"
                    >
                      {visibleTeams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} (Tim Lama)
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* 4-Category Attendance Recap Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {PLAYER_CATEGORIES.map((cat) => {
                  const meta = PLAYER_CATEGORY_META[cat];
                  const stat = recapByCategory[cat];
                  const isActive = effectiveRecapCategory === cat;
                  const isDisabledCat = Boolean(coachScopedCategory && coachScopedCategory !== cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      disabled={isDisabledCat}
                      onClick={() => {
                        if (coachScopedCategory) return;
                        setPlayerRecapCategory((prev) => (prev === cat ? 'all' : cat));
                      }}
                      aria-pressed={isActive}
                      className={`relative overflow-hidden rounded-2xl border p-4 text-left transition-all ${
                        isDisabledCat
                          ? 'bg-[#F5F7FA] border-[#DCE4EE] text-[#627D98] opacity-55 cursor-not-allowed'
                          : isActive
                          ? 'bg-[#0F2744] border-[#0F2744] text-white cursor-pointer'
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
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wider border ${
                              isActive
                                ? `${meta.onDarkBg} ${meta.onDarkText} ${meta.onDarkBorder}`
                                : `${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`
                            }`}
                          >
                            {meta.label}
                          </span>
                          <div
                            className={`text-[10px] mt-1 font-medium ${
                              isActive ? 'text-[#DCE8F8]' : 'text-[#627D98]'
                            }`}
                          >
                            {meta.birthYearLabel}
                          </div>
                        </div>
                        <div className="text-right cfa-tabular">
                          <div className="font-display text-2xl font-extrabold leading-none">
                            {stat.rate}%
                          </div>
                          <div
                            className={`text-[10px] mt-0.5 ${
                              isActive ? 'text-[#BFDBFE]' : 'text-[#627D98]'
                            }`}
                          >
                            {stat.total} catatan
                          </div>
                        </div>
                      </div>
                      <div
                        className={`mt-2.5 pt-2 border-t text-[10px] flex flex-wrap gap-x-2 gap-y-0.5 cfa-tabular font-semibold ${
                          isActive
                            ? 'border-white/15 text-[#DCE8F8]'
                            : 'border-[#E6ECF3] text-[#475D78]'
                        }`}
                      >
                        <span>H:{stat.present}</span>
                        <span>T:{stat.late}</span>
                        <span>I:{stat.excused}</span>
                        <span>S:{stat.sick}</span>
                        <span className={isActive ? 'text-rose-200' : 'text-rose-700'}>
                          A:{stat.absent}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Player KPI Row (Strictly Player Stats) */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
                  <div className="text-[11px] font-bold uppercase text-[#475D78]">
                    Kehadiran
                  </div>
                  <div className="font-display text-2xl font-extrabold text-[#0F2744] cfa-tabular mt-1">
                    {playerRecapSummary.attendanceRate}%
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
                  <div className="text-[11px] font-bold uppercase text-[#475D78]">Hadir</div>
                  <div className="font-display text-2xl font-extrabold text-emerald-700 cfa-tabular mt-1">
                    {playerRecapSummary.present}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
                  <div className="text-[11px] font-bold uppercase text-[#475D78]">Terlambat</div>
                  <div className="font-display text-2xl font-extrabold text-amber-700 cfa-tabular mt-1">
                    {playerRecapSummary.late}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
                  <div className="text-[11px] font-bold uppercase text-[#475D78]">Izin</div>
                  <div className="font-display text-2xl font-extrabold text-blue-700 cfa-tabular mt-1">
                    {playerRecapSummary.excused}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
                  <div className="text-[11px] font-bold uppercase text-[#475D78]">Sakit</div>
                  <div className="font-display text-2xl font-extrabold text-purple-700 cfa-tabular mt-1">
                    {playerRecapSummary.sick}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
                  <div className="text-[11px] font-bold uppercase text-[#475D78]">Tidak Hadir</div>
                  <div className="font-display text-2xl font-extrabold text-rose-700 cfa-tabular mt-1">
                    {playerRecapSummary.absent}
                  </div>
                </div>
              </div>

              {/* Riwayat Presensi Berdasarkan Tanggal & Sesi Latihan */}
              <div className="bg-white rounded-2xl border border-[#DCE4EE] overflow-hidden">
                <div className="px-4 py-3 bg-[#F5F7FA] border-b border-[#DCE4EE] flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#0F2744]">
                  <span>
                    Riwayat Presensi Berdasarkan Tanggal & Sesi{' '}
                    {playerRecapDate
                      ? `(${formatIndonesianDate(playerRecapDate, 'full')})`
                      : `(${playerRecapMonth})`}
                  </span>
                  <span className="cfa-tabular text-[#475D78]">
                    {scopedRecapSessions.length} Sesi
                  </span>
                </div>
                {scopedRecapSessions.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#F5F7FA] text-[#475D78] border-b border-[#DCE4EE]">
                        <tr>
                          <th className="py-2.5 px-4 font-bold">Tanggal & Jam</th>
                          <th className="py-2.5 px-3 font-bold">Sesi / Fokus</th>
                          <th className="py-2.5 px-3 font-bold">Kategori</th>
                          <th className="py-2.5 px-3 font-bold text-right">Hadir</th>
                          <th className="py-2.5 px-3 font-bold text-right">Izin</th>
                          <th className="py-2.5 px-3 font-bold text-right">Sakit</th>
                          <th className="py-2.5 px-3 font-bold text-right">Absen</th>
                          <th className="py-2.5 px-4 font-bold text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DCE4EE]">
                        {scopedRecapSessions.map((ses) => {
                          const sTeam = teams.find((t) => t.id === ses.teamId);
                          const sCat = getSessionCategoryDisplayMeta(ses, sTeam?.name);
                          const recs = attendanceRecords.filter((a) => a.sessionId === ses.id);
                          const hCount = recs.filter(
                            (r) => r.status === 'present' || r.status === 'late'
                          ).length;
                          const iCount = recs.filter((r) => r.status === 'excused').length;
                          const sCount = recs.filter((r) => r.status === 'sick').length;
                          const aCount = recs.filter((r) => r.status === 'absent').length;
                          return (
                            <tr key={ses.id} className="hover:bg-[#F5F7FA]">
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                <div className="font-bold text-[#0F2744]">
                                  {formatIndonesianDate(ses.date)}
                                </div>
                                <div className="text-[11px] text-[#627D98]">{ses.time}</div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-bold text-[#0F2744]">{ses.focus}</div>
                                <div className="text-[10px] font-mono text-[#627D98]">{ses.id}</div>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wider border ${sCat.badgeBg} ${sCat.badgeText} ${sCat.badgeBorder}`}
                                >
                                  {sCat.shortLabel}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right cfa-tabular font-bold text-emerald-700">
                                {hCount}
                              </td>
                              <td className="py-2.5 px-3 text-right cfa-tabular text-blue-700">
                                {iCount}
                              </td>
                              <td className="py-2.5 px-3 text-right cfa-tabular text-purple-700">
                                {sCount}
                              </td>
                              <td className="py-2.5 px-3 text-right cfa-tabular font-bold text-rose-700">
                                {aCount}
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedSessionId(ses.id);
                                    setPlayerSubTab('input');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-[#EEF4FB] hover:bg-[#DCE9F7] text-[#1D4E89] font-bold text-[11px] cursor-pointer"
                                >
                                  Buka Presensi
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="p-5 text-center text-xs text-[#475D78]">
                    Tidak ada sesi latihan yang cocok dengan filter periode dan kategori saat ini.
                  </p>
                )}
              </div>

              {/* Monthly Per-Player Recap Table */}
              <div className="bg-white rounded-2xl border border-[#DCE4EE] overflow-hidden">
                <div className="px-4 py-3 bg-[#F5F7FA] border-b border-[#DCE4EE] flex items-center justify-between text-xs font-bold text-[#0F2744]">
                  <span>
                    Rekap Kehadiran Bulanan Per Pemain ({playerRecapMonth})
                    {playerRecapCategory !== 'all' ? ` · Kategori ${playerRecapCategory}` : ''}
                  </span>
                  <span className="cfa-tabular text-[#475D78]">
                    {playerMonthlyRecapRows.length} Atlet
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#F5F7FA] text-[#475D78] border-b border-[#DCE4EE]">
                      <tr>
                        <th className="py-2.5 px-4 font-bold">Pemain</th>
                        <th className="py-2.5 px-3 font-bold">Kategori</th>
                        <th className="py-2.5 px-3 font-bold text-right">Hadir</th>
                        <th className="py-2.5 px-3 font-bold text-right">Terlambat</th>
                        <th className="py-2.5 px-3 font-bold text-right">Izin</th>
                        <th className="py-2.5 px-3 font-bold text-right">Sakit</th>
                        <th className="py-2.5 px-3 font-bold text-right">Absen</th>
                        <th className="py-2.5 px-3 font-bold text-right">Menit</th>
                        <th className="py-2.5 px-4 font-bold text-right">% Kehadiran</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE4EE]">
                      {playerMonthlyRecapRows.map((row) => {
                        const rowCat = row.categoryLabel;
                        const rowCatMeta = rowCat ? PLAYER_CATEGORY_META[rowCat] : null;
                        return (
                          <tr key={row.player.id} className="hover:bg-[#F5F7FA]">
                            <td className="py-2.5 px-4 font-bold text-[#0F2744]">
                              {row.player.fullName}{' '}
                              <span className="font-mono text-[11px] font-normal text-[#475D78]">
                                ({row.player.id})
                              </span>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {rowCatMeta ? (
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wider border ${rowCatMeta.badgeBg} ${rowCatMeta.badgeText} ${rowCatMeta.badgeBorder}`}
                                >
                                  {rowCatMeta.label}
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  Belum Diatur
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right cfa-tabular font-semibold text-emerald-700">
                              {row.present}
                            </td>
                            <td className="py-2.5 px-3 text-right cfa-tabular font-semibold text-amber-700">
                              {row.late}
                            </td>
                            <td className="py-2.5 px-3 text-right cfa-tabular text-blue-700">
                              {row.excused}
                            </td>
                            <td className="py-2.5 px-3 text-right cfa-tabular text-purple-700">
                              {row.sick}
                            </td>
                            <td className="py-2.5 px-3 text-right cfa-tabular font-semibold text-rose-700">
                              {row.absent}
                            </td>
                            <td className="py-2.5 px-3 text-right cfa-tabular text-[#475D78]">
                              {row.totalMinutes} mnt
                            </td>
                            <td className="py-2.5 px-4 text-right cfa-tabular font-extrabold text-[#0F2744]">
                              {row.percentage}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ====================================================== */}
      {/* CATEGORY 2: PRESENSI PELATIH                           */}
      {/* ====================================================== */}
      {activeCategory === 'coaches' && (
        <div className="space-y-6">
          {/* Quick WIB Check-In / Check-Out Panel */}
          <div className="bg-white rounded-2xl border border-[#DCE4EE] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                Check-In & Check-Out Harian Pelatih · {wibNow.dateLabel}
              </p>
              <h3 className="font-display text-lg font-extrabold text-[#0F2744]">
                {currentUser?.name || 'Pelatih'}{' '}
                <span className="font-mono text-sm font-bold text-[#1D4E89] cfa-tabular ml-2">
                  {wibNow.timeStr} WIB
                </span>
              </h3>
              <p className="text-xs text-[#475D78]">
                {todayOwnCoachRecord
                  ? `Status hari ini: ${
                      COACH_STATUS_META[todayOwnCoachRecord.status]?.label
                    } · Masuk ${todayOwnCoachRecord.checkInTime}${
                      todayOwnCoachRecord.checkOutTime
                        ? ` · Keluar ${todayOwnCoachRecord.checkOutTime}`
                        : ' (Belum Check-Out)'
                    }`
                  : 'Anda belum melakukan check-in kehadiran pelatih hari ini.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleQuickCoachCheckIn('checkin')}
                disabled={isSavingCoachAtt}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {todayOwnCoachRecord ? 'Perbarui Check-In (WIB)' : 'Check-In Sekarang (WIB)'}
                </span>
              </button>

              {todayOwnCoachRecord && (
                <button
                  type="button"
                  onClick={() => handleQuickCoachCheckIn('checkout')}
                  disabled={isSavingCoachAtt}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2744] hover:bg-[#163C6B] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Check-Out Sekarang (WIB)</span>
                </button>
              )}
            </div>
          </div>

          {coachFeedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
                coachFeedback.type === 'ok'
                  ? 'bg-[#EEF4FB] border-[#C7D8EC] text-[#0F2744]'
                  : 'bg-rose-50 border-rose-200 text-rose-950'
              }`}
            >
              <span>{coachFeedback.msg}</span>
              <button
                type="button"
                onClick={() => setCoachFeedback(null)}
                className="text-[11px] underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Coach-Only KPI Cards (Never mixed with Player stats) */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
              <div className="text-[11px] font-bold uppercase text-[#475D78]">
                % Kehadiran Pelatih
              </div>
              <div className="font-display text-2xl font-extrabold text-[#0F2744] cfa-tabular mt-1">
                {coachSummaryKPI.attendanceRate}%
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
              <div className="text-[11px] font-bold uppercase text-[#475D78]">Hadir</div>
              <div className="font-display text-2xl font-extrabold text-[#1D4E89] cfa-tabular mt-1">
                {coachSummaryKPI.present}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
              <div className="text-[11px] font-bold uppercase text-[#475D78]">Terlambat</div>
              <div className="font-display text-2xl font-extrabold text-[#1D4E89] cfa-tabular mt-1">
                {coachSummaryKPI.late}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4">
              <div className="text-[11px] font-bold uppercase text-[#475D78]">Izin</div>
              <div className="font-display text-2xl font-extrabold text-[#1D4E89] cfa-tabular mt-1">
                {coachSummaryKPI.excused}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4 col-span-2 sm:col-span-1">
              <div className="text-[11px] font-bold uppercase text-[#475D78]">Tidak Hadir</div>
              <div className="font-display text-2xl font-extrabold text-rose-700 cfa-tabular mt-1">
                {coachSummaryKPI.absent}
              </div>
            </div>
          </div>

          {/* Manual / Detailed Coach Attendance Form */}
          <form
            onSubmit={handleSaveCoachAttendanceForm}
            className="bg-white rounded-2xl border border-[#DCE4EE] p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-extrabold text-[#0F2744]">
                {editingCoachRecordId
                  ? 'Perbarui Catatan Presensi Pelatih'
                  : 'Formulir Presensi / Izin / Koreksi Jam Pelatih'}
              </h3>
              {editingCoachRecordId && (
                <button
                  type="button"
                  onClick={() => setEditingCoachRecordId(null)}
                  className="text-xs font-bold text-[#1D4E89] hover:underline cursor-pointer"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {isAdmin && (
                <div>
                  <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                    Nama Pelatih
                  </label>
                  <select
                    value={coachFormCoachId}
                    onChange={(e) => setCoachFormCoachId(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-semibold text-[#0F2744]"
                  >
                    {staffOptions.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-[#475D78] mb-1">Tanggal</label>
                <input
                  type="date"
                  value={coachFormDate}
                  onChange={(e) => setCoachFormDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-semibold text-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                  Kelompok Usia / Tim
                </label>
                <select
                  value={coachScopedTeamId || coachFormTeamId}
                  onChange={(e) => setCoachFormTeamId(e.target.value)}
                  disabled={Boolean(coachScopedTeamId)}
                  className="w-full px-3 py-2 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-semibold text-[#0F2744]"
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
                <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                  Status Kehadiran
                </label>
                <select
                  value={coachFormStatus}
                  onChange={(e) => setCoachFormStatus(e.target.value as CoachAttendanceStatus)}
                  className="w-full px-3 py-2 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-semibold text-[#0F2744]"
                >
                  <option value="present">Hadir</option>
                  <option value="late">Terlambat</option>
                  <option value="excused">Izin</option>
                  <option value="absent">Tidak Hadir</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                  Jam Masuk (WIB)
                </label>
                <input
                  type="time"
                  value={coachFormCheckIn}
                  onChange={(e) => setCoachFormCheckIn(e.target.value)}
                  disabled={coachFormStatus === 'excused' || coachFormStatus === 'absent'}
                  className="w-full px-3 py-2 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-semibold text-[#0F2744] disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                  Jam Keluar (WIB)
                </label>
                <input
                  type="time"
                  value={coachFormCheckOut}
                  onChange={(e) => setCoachFormCheckOut(e.target.value)}
                  disabled={coachFormStatus === 'excused' || coachFormStatus === 'absent'}
                  className="w-full px-3 py-2 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-semibold text-[#0F2744] disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                  Lokasi Lapangan
                </label>
                <input
                  type="text"
                  value={coachFormLocation}
                  onChange={(e) => setCoachFormLocation(e.target.value)}
                  placeholder="Lapangan Utama Castindo"
                  className="w-full px-3 py-2 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                  Terkait Sesi (Opsional)
                </label>
                <select
                  value={coachFormSessionId}
                  onChange={(e) => {
                    const sid = e.target.value;
                    setCoachFormSessionId(sid);
                    const found = sessions.find((s) => s.id === sid);
                    if (found?.location) setCoachFormLocation(found.location);
                    if (found?.teamId) setCoachFormTeamId(found.teamId);
                  }}
                  className="w-full px-3 py-2 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744]"
                >
                  <option value="">Umum / Non-Sesi</option>
                  {availableSessions.slice(0, 20).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.date} — {s.focus}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <input
                type="text"
                placeholder="Catatan presensi atau alasan izin..."
                value={coachFormNotes}
                onChange={(e) => setCoachFormNotes(e.target.value)}
                className="flex-1 px-3 py-2 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744]"
              />
              <button
                type="submit"
                disabled={isSavingCoachAtt}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{editingCoachRecordId ? 'Simpan Perubahan' : 'Simpan Presensi Pelatih'}</span>
              </button>
            </div>
          </form>

          {/* Filter & Monthly Coach Recap */}
          <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4 flex flex-wrap items-end gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                Filter Bulan
              </label>
              <input
                type="month"
                value={coachFilterMonth}
                onChange={(e) => setCoachFilterMonth(e.target.value)}
                className="px-3 py-1.5 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-semibold text-[#0F2744]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                Filter Tanggal (Opsional)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={coachFilterDate}
                  onChange={(e) => setCoachFilterDate(e.target.value)}
                  className="px-3 py-1.5 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-semibold text-[#0F2744]"
                />
                {coachFilterDate && (
                  <button
                    type="button"
                    onClick={() => setCoachFilterDate('')}
                    className="text-xs font-bold text-[#1D4E89] hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475D78] mb-1">
                Filter Kelompok Usia / Tim
              </label>
              <select
                value={coachScopedTeamId || coachFilterTeamId}
                onChange={(e) => setCoachFilterTeamId(e.target.value)}
                disabled={Boolean(coachScopedTeamId)}
                className="px-3 py-1.5 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-semibold text-[#0F2744]"
              >
                {!coachScopedTeamId && <option value="all">Semua Kelompok Tim</option>}
                {visibleTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Monthly Coach Summary Table */}
          {coachMonthlyRecapRows.length > 0 && (
            <div className="bg-white rounded-2xl border border-[#DCE4EE] overflow-hidden">
              <div className="px-4 py-3 bg-[#F5F7FA] border-b border-[#DCE4EE] text-xs font-bold text-[#0F2744]">
                Rekap Kehadiran Staf Pelatih
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5F7FA] text-[#475D78] border-b border-[#DCE4EE]">
                    <tr>
                      <th className="py-2.5 px-4 font-bold">Nama Pelatih</th>
                      <th className="py-2.5 px-3 font-bold text-right">Hadir</th>
                      <th className="py-2.5 px-3 font-bold text-right">Terlambat</th>
                      <th className="py-2.5 px-3 font-bold text-right">Izin</th>
                      <th className="py-2.5 px-3 font-bold text-right">Tidak Hadir</th>
                      <th className="py-2.5 px-4 font-bold text-right">% Kehadiran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE4EE]">
                    {coachMonthlyRecapRows.map((row) => (
                      <tr key={row.coachId} className="hover:bg-[#F5F7FA]">
                        <td className="py-2.5 px-4 font-bold text-[#0F2744]">{row.coachName}</td>
                        <td className="py-2.5 px-3 text-right cfa-tabular text-[#1D4E89] font-semibold">
                          {row.present}
                        </td>
                        <td className="py-2.5 px-3 text-right cfa-tabular text-[#1D4E89] font-semibold">
                          {row.late}
                        </td>
                        <td className="py-2.5 px-3 text-right cfa-tabular text-[#1D4E89]">
                          {row.excused}
                        </td>
                        <td className="py-2.5 px-3 text-right cfa-tabular text-rose-700 font-semibold">
                          {row.absent}
                        </td>
                        <td className="py-2.5 px-4 text-right cfa-tabular font-extrabold text-[#0F2744]">
                          {row.percentage}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Coach Attendance History List */}
          <div className="bg-white rounded-2xl border border-[#DCE4EE] overflow-hidden">
            <div className="px-4 py-3 bg-[#F5F7FA] border-b border-[#DCE4EE] flex items-center justify-between text-xs font-bold text-[#0F2744]">
              <span>Riwayat Presensi Pelatih</span>
              <span className="cfa-tabular text-[#475D78]">
                {filteredCoachHistory.length} Catatan
              </span>
            </div>

            {filteredCoachHistory.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5F7FA] text-[#475D78] border-b border-[#DCE4EE]">
                    <tr>
                      <th className="py-2.5 px-4 font-bold">Tanggal</th>
                      <th className="py-2.5 px-3 font-bold">Pelatih</th>
                      <th className="py-2.5 px-3 font-bold">Lokasi / Tim</th>
                      <th className="py-2.5 px-3 font-bold">Jam (WIB)</th>
                      <th className="py-2.5 px-3 font-bold">Status</th>
                      <th className="py-2.5 px-3 font-bold">Catatan</th>
                      <th className="py-2.5 px-4 font-bold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE4EE]">
                    {filteredCoachHistory.map((rec) => {
                      const stMeta = COACH_STATUS_META[rec.status] || COACH_STATUS_META.present;
                      const teamLabel =
                        rec.teamId && rec.teamId !== 'all'
                          ? teams.find((t) => t.id === rec.teamId)?.name || rec.teamId
                          : 'Seluruh Akademi';
                      const canEdit = isAdmin || rec.coachId === currentUser?.id;

                      return (
                        <tr key={rec.id} className="hover:bg-[#F5F7FA]">
                          <td className="py-2.5 px-4 font-semibold text-[#0F2744] cfa-tabular whitespace-nowrap">
                            {formatIndonesianDate(rec.date)}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-[#0F2744]">{rec.coachName}</td>
                          <td className="py-2.5 px-3 text-[#475D78]">
                            <div className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#1D4E89] shrink-0" />
                              <span>{rec.location || 'Lapangan Utama Castindo'}</span>
                            </div>
                            <div className="text-[11px] text-[#627D98]">{teamLabel}</div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#0F2744] cfa-tabular whitespace-nowrap">
                            {rec.checkInTime}
                            {rec.checkOutTime ? ` – ${rec.checkOutTime}` : ''}
                          </td>
                          <td className={`py-2.5 px-3 font-bold ${stMeta.colorClass}`}>
                            {stMeta.label}
                          </td>
                          <td className="py-2.5 px-3 text-[#475D78] max-w-52 truncate">
                            {rec.notes || '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => handleEditCoachRow(rec)}
                                className="p-1.5 text-[#1D4E89] hover:bg-[#EEF4FB] rounded-lg mr-1 cursor-pointer"
                                title="Edit presensi"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setDeleteCoachTargetId(rec.id)}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                title="Hapus presensi"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-10 text-center text-xs text-[#475D78]">
                Belum ada riwayat presensi pelatih untuk filter bulan/tanggal ini.
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteCoachTargetId)}
        title="Hapus Catatan Presensi Pelatih?"
        message="Catatan kehadiran pelatih ini akan dihapus permanen dari basis data akademi."
        confirmText="Ya, Hapus"
        cancelText="Batal"
        onConfirm={handleConfirmDeleteCoachAttendance}
        onClose={() => setDeleteCoachTargetId(null)}
        variant="danger"
      />
    </div>
  );
};
