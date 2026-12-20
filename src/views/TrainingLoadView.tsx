import React, { useMemo, useState } from 'react';
import {
  Activity,
  Save,
  Info,
  AlertTriangle,
  Clock,
  TrendingUp,
  Smile,
  CheckCircle2,
  BarChart3,
  Users,
  Zap,
  Filter,
  ArrowUpRight,
  Edit3,
  History,
  X,
  Lock,
} from 'lucide-react';
import { useData } from '../context/DataContext.tsx';
import { Player, TrainingLoadRecord } from '../types/database.ts';
import {
  clampSessionMinutes,
  formatIndonesianDate,
  formatIndonesianDateTime,
  RPE_DESCRIPTIONS,
} from '../utils/formatters.ts';
import { formatWeekLabelId, getWeekStartIso } from '../utils/academyAnalytics.ts';
import { formatUserErrorMessage } from '../utils/errorFormatter.ts';
import { TssLoadMonitoringCard } from '../components/reports/TssLoadMonitoringCard.tsx';
import { calculateTssMetrics } from '../utils/tssEngine.ts';
import {
  EditorialMetricTile,
  EditorialSectionHeader,
  EditorialSurface,
} from '../components/ui/EditorialPrimitives.tsx';

interface TrainingLoadViewProps {
  initialSessionId?: string | null;
}

const RPE_SCALE_0_TO_10 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export const TrainingLoadView: React.FC<TrainingLoadViewProps> = ({ initialSessionId }) => {
  const {
    sessions,
    players,
    activePlayers,
    trainingLoads,
    attendanceRecords,
    teams,
    saveTrainingLoadBatch,
    reviseTrainingLoadRecord,
    getPlayerTrainingLoadStats,
  } = useData();

  const [activeTab, setActiveTab] = useState<'input' | 'charts' | 'tss_pmc'>('input');
  const [chartTeamFilter, setChartTeamFilter] = useState<string>('all');
  const [selectedTssPlayerId, setSelectedTssPlayerId] = useState<string>(() => activePlayers[0]?.id || '');

  React.useEffect(() => {
    if (activePlayers.length > 0 && (!selectedTssPlayerId || !players.some((p) => p.id === selectedTssPlayerId))) {
      setSelectedTssPlayerId(activePlayers[0].id);
    }
  }, [activePlayers, players, selectedTssPlayerId]);

  const availableSessions = useMemo(
    () => [...sessions].sort((a, b) => b.date.localeCompare(a.date)),
    [sessions]
  );

  const [selectedSessionId, setSelectedSessionId] = useState<string>(() => {
    if (initialSessionId && sessions.some((s) => s.id === initialSessionId)) {
      return initialSessionId;
    }
    return availableSessions[0]?.id || '';
  });

  // Auto-select valid session when sessions load or change
  React.useEffect(() => {
    if (availableSessions.length > 0) {
      if (!selectedSessionId || !availableSessions.some((s) => s.id === selectedSessionId)) {
        if (initialSessionId && availableSessions.some((s) => s.id === initialSessionId)) {
          setSelectedSessionId(initialSessionId);
        } else {
          setSelectedSessionId(availableSessions[0].id);
        }
      }
    }
  }, [availableSessions, initialSessionId, selectedSessionId]);

  const selectedSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) || null,
    [sessions, selectedSessionId]
  );

  // Players in this session's team who attended or were enrolled
  const sessionPlayers = useMemo(() => {
    if (!selectedSession) return [];
    const attendingPlayerIds = new Set(
      attendanceRecords.filter((a) => a.sessionId === selectedSession.id).map((a) => a.playerId)
    );
    if (!selectedSession.teamId || selectedSession.teamId === 'all') {
      return activePlayers;
    }
    const teamFiltered = activePlayers.filter((p) => p.teamId === selectedSession.teamId);
    const extraAttending = activePlayers.filter(
      (p) => attendingPlayerIds.has(p.id) && p.teamId !== selectedSession.teamId
    );
    return [...teamFiltered, ...extraAttending];
  }, [activePlayers, selectedSession, attendanceRecords]);

  // Local form state for RPE inputs in this session
  const [formData, setFormData] = useState<
    Record<
      string,
      {
        actualDurationMinutes: number;
        rpe: number | null;
        playerResponseNotes: string;
      }
    >
  >({});

  const [isSaved, setIsSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [drilldownPlayerId, setDrilldownPlayerId] = useState<string | null>(null);
  const [revisionTarget, setRevisionTarget] = useState<{
    player: Player;
    record: TrainingLoadRecord;
  } | null>(null);
  const [revRpe, setRevRpe] = useState<number>(5);
  const [revDuration, setRevDuration] = useState<number>(75);
  const [revNotes, setRevNotes] = useState<string>('');
  const [revReason, setRevReason] = useState<string>('');
  const [isRevising, setIsRevising] = useState<boolean>(false);
  const [revError, setRevError] = useState<string | null>(null);
  const dirtyPlayerIdsRef = React.useRef<Set<string>>(new Set());
  const prevSessionIdRef = React.useRef<string>('');

  const openRevisionModal = (player: Player, record: TrainingLoadRecord) => {
    setRevisionTarget({ player, record });
    setRevRpe(record.rpe !== null && record.rpe !== undefined ? record.rpe : 5);
    setRevDuration(record.actualDurationMinutes || 75);
    setRevNotes(record.playerResponseNotes || '');
    setRevReason('');
    setRevError(null);
  };

  const handleConfirmRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisionTarget) return;
    setIsRevising(true);
    setRevError(null);
    try {
      await reviseTrainingLoadRecord({
        recordId: revisionTarget.record.id,
        newRpe: revRpe,
        newDurationMinutes: revDuration,
        playerResponseNotes: revNotes.trim(),
        reason: revReason.trim(),
      });
      dirtyPlayerIdsRef.current.delete(revisionTarget.player.id);
      setRevisionTarget(null);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 4000);
    } catch (err) {
      setRevError(formatUserErrorMessage(err, 'Gagal menyimpan revisi beban latihan.'));
    } finally {
      setIsRevising(false);
    }
  };

  // Sync formData when selectedSession, sessionPlayers, or live trainingLoads change
  React.useEffect(() => {
    if (!selectedSession) return;
    const isSessionSwitch = prevSessionIdRef.current !== selectedSession.id;
    if (isSessionSwitch) {
      dirtyPlayerIdsRef.current.clear();
      prevSessionIdRef.current = selectedSession.id;
    }

    setFormData((prev) => {
      const next: typeof formData = isSessionSwitch ? {} : { ...prev };

      sessionPlayers.forEach((p) => {
        if (!isSessionSwitch && dirtyPlayerIdsRef.current.has(p.id) && next[p.id]) {
          return;
        }
        const existingTl = trainingLoads.find(
          (tl) => tl.sessionId === selectedSession.id && tl.playerId === p.id
        );

        // Get actual minutes from attendance if available
        const att = attendanceRecords.find(
          (a) => a.sessionId === selectedSession.id && a.playerId === p.id
        );

        const actualMins = att
          ? att.status === 'absent' || att.status === 'sick' || att.status === 'excused'
            ? 0
            : att.actualMinutes
          : selectedSession.actualDurationMinutes || 75;

        next[p.id] = {
          actualDurationMinutes:
            existingTl && existingTl.actualDurationMinutes !== undefined
              ? existingTl.actualDurationMinutes
              : actualMins,
          rpe: existingTl ? existingTl.rpe : null,
          playerResponseNotes: existingTl?.playerResponseNotes || '',
        };
      });

      return next;
    });
  }, [selectedSession?.id, sessionPlayers, trainingLoads, attendanceRecords]);

  const handleRpeSelect = (playerId: string, rpeVal: number | null) => {
    dirtyPlayerIdsRef.current.add(playerId);
    setFormData((prev) => ({
      ...prev,
      [playerId]: {
        ...prev[playerId],
        rpe: rpeVal,
      },
    }));
    setSaveError(null);
  };

  const handleMinutesChange = (playerId: string, mins: number) => {
    dirtyPlayerIdsRef.current.add(playerId);
    setFormData((prev) => ({
      ...prev,
      [playerId]: {
        ...prev[playerId],
        actualDurationMinutes: clampSessionMinutes(mins, 0),
      },
    }));
    setSaveError(null);
  };

  const handleNotesChange = (playerId: string, notes: string) => {
    dirtyPlayerIdsRef.current.add(playerId);
    setFormData((prev) => ({
      ...prev,
      [playerId]: {
        ...prev[playerId],
        playerResponseNotes: notes,
      },
    }));
    setSaveError(null);
  };

  // Bulk quick-actions for the entire squad (skips parent-submitted rows so original parent data is preserved)
  const handleBulkSetRpe = (rpeVal: number | null) => {
    setFormData((prev) => {
      const next = { ...prev };
      sessionPlayers.forEach((p) => {
        const existingTl = selectedSession
          ? trainingLoads.find((tl) => tl.sessionId === selectedSession.id && tl.playerId === p.id)
          : undefined;
        if (existingTl && existingTl.rpe !== null && existingTl.rpe !== undefined && existingTl.rpeSubmittedByRole === 'parent') {
          return;
        }
        dirtyPlayerIdsRef.current.add(p.id);
        next[p.id] = {
          ...(next[p.id] || {
            actualDurationMinutes: selectedSession?.actualDurationMinutes || 75,
            playerResponseNotes: '',
          }),
          rpe: rpeVal,
        };
      });
      return next;
    });
    setSaveError(null);
  };

  const handleBulkSetMinutes = (mins: number) => {
    const clamped = clampSessionMinutes(mins, 0);
    setFormData((prev) => {
      const next = { ...prev };
      sessionPlayers.forEach((p) => {
        const existingTl = selectedSession
          ? trainingLoads.find((tl) => tl.sessionId === selectedSession.id && tl.playerId === p.id)
          : undefined;
        if (existingTl && existingTl.rpe !== null && existingTl.rpe !== undefined && existingTl.rpeSubmittedByRole === 'parent') {
          return;
        }
        dirtyPlayerIdsRef.current.add(p.id);
        next[p.id] = {
          ...(next[p.id] || {
            rpe: null,
            playerResponseNotes: '',
          }),
          actualDurationMinutes: clamped,
        };
      });
      return next;
    });
    setSaveError(null);
  };

  const handleSave = async () => {
    if (!selectedSession) return;
    setIsSubmitting(true);
    setSaveError(null);
    try {
      const recordsToSave = sessionPlayers
        .filter((p) => {
          if (!dirtyPlayerIdsRef.current.has(p.id)) return false;
          const existingTl = trainingLoads.find(
            (tl) => tl.sessionId === selectedSession.id && tl.playerId === p.id
          );
          // Protect parent-submitted rows from batch overwrite — use Revisi modal instead
          if (existingTl && existingTl.rpe !== null && existingTl.rpe !== undefined && existingTl.rpeSubmittedByRole === 'parent') {
            return false;
          }
          return true;
        })
        .map((p) => {
          const item = formData[p.id] || {
            actualDurationMinutes: selectedSession.actualDurationMinutes || 75,
            rpe: null,
            playerResponseNotes: '',
          };
          return {
            playerId: p.id,
            actualDurationMinutes: clampSessionMinutes(item.actualDurationMinutes, 0),
            rpe: item.rpe,
            playerResponseNotes: item.playerResponseNotes || '',
          };
        });

      if (recordsToSave.length === 0) {
        setSaveError(
          'Tidak ada perubahan baru yang perlu disimpan. Untuk mengoreksi RPE yang sudah diisi wali, gunakan tombol Revisi.'
        );
        setIsSubmitting(false);
        return;
      }

      await saveTrainingLoadBatch(selectedSession.id, recordsToSave);
      dirtyPlayerIdsRef.current.clear();
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 4000);
    } catch (err: any) {
      console.error('Error saving training load batch:', err);
      setSaveError(formatUserErrorMessage(err, 'Gagal menyimpan beban latihan ke basis data'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Stats for the active drilldown player
  const drilldownStats = useMemo(() => {
    if (!drilldownPlayerId) return null;
    return getPlayerTrainingLoadStats(drilldownPlayerId);
  }, [drilldownPlayerId, getPlayerTrainingLoadStats]);

  const drilldownPlayer = useMemo(
    () => players.find((p) => p.id === drilldownPlayerId),
    [drilldownPlayerId, players]
  );

  const drilldownPlayerLoads = useMemo(() => {
    if (!drilldownPlayerId) return [];
    return trainingLoads.filter((l) => l.playerId === drilldownPlayerId);
  }, [drilldownPlayerId, trainingLoads]);

  const drilldownTss = useMemo(() => {
    if (!drilldownPlayerLoads || drilldownPlayerLoads.length === 0) return null;
    return calculateTssMetrics(drilldownPlayerLoads, { days: 42 });
  }, [drilldownPlayerLoads]);

  // Selected player for TSS PMC tab
  const selectedTssPlayer = useMemo(() => {
    return players.find((p) => p.id === selectedTssPlayerId) || activePlayers[0] || null;
  }, [players, activePlayers, selectedTssPlayerId]);

  const selectedTssLoads = useMemo(() => {
    if (!selectedTssPlayer) return [];
    return trainingLoads.filter((l) => l.playerId === selectedTssPlayer.id);
  }, [selectedTssPlayer, trainingLoads]);

  // Live session statistics (includes RPE 0 = Istirahat)
  const filledRpeCount = useMemo(() => {
    return sessionPlayers.filter((p) => {
      const val = formData[p.id]?.rpe;
      return typeof val === 'number' && val >= 0;
    }).length;
  }, [sessionPlayers, formData]);

  const totalSessionAu = useMemo(() => {
    return sessionPlayers.reduce((sum, p) => {
      const item = formData[p.id];
      if (item && item.rpe !== null && item.rpe !== undefined && item.actualDurationMinutes > 0) {
        return sum + item.rpe * item.actualDurationMinutes;
      }
      return sum;
    }, 0);
  }, [sessionPlayers, formData]);

  const avgSessionRpe = useMemo(() => {
    if (filledRpeCount === 0) return '-';
    const total = sessionPlayers.reduce((sum, p) => {
      const val = formData[p.id]?.rpe;
      return sum + (typeof val === 'number' && val >= 0 ? val : 0);
    }, 0);
    return (total / filledRpeCount).toFixed(1);
  }, [sessionPlayers, formData, filledRpeCount]);

  // ==========================================
  // AGGREGATED REPORT ANALYTICS FOR GRAPH TAB
  // ==========================================
  const filteredSessions = useMemo(() => {
    return sessions
      .filter((s) => chartTeamFilter === 'all' || s.teamId === chartTeamFilter)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [sessions, chartTeamFilter]);

  const reportAnalytics = useMemo(() => {
    const relevantSessionIds = new Set(filteredSessions.map((s) => s.id));
    const validLoads = trainingLoads.filter(
      (tl) =>
        relevantSessionIds.has(tl.sessionId) &&
        tl.rpe !== null &&
        tl.rpe !== undefined &&
        tl.rpe >= 0 &&
        tl.trainingLoad !== null &&
        tl.trainingLoad !== undefined
    );

    const totalAu = validLoads.reduce((sum, tl) => sum + (tl.trainingLoad || 0), 0);
    const avgAuPerRecord = validLoads.length > 0 ? Math.round(totalAu / validLoads.length) : 0;

    // RPE Average (0-10)
    const totalRpe = validLoads.reduce((sum, tl) => sum + (tl.rpe ?? 0), 0);
    const avgRpe = validLoads.length > 0 ? (totalRpe / validLoads.length).toFixed(1) : '0';

    // RPE Distribution 0-10
    const rpeDistribution: Record<number, number> = {
      0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0,
    };
    validLoads.forEach((tl) => {
      if (tl.rpe !== null && tl.rpe !== undefined && tl.rpe >= 0 && tl.rpe <= 10) {
        rpeDistribution[tl.rpe] = (rpeDistribution[tl.rpe] || 0) + 1;
      }
    });

    // Weekly Load Aggregation (Monday-Sunday)
    const weeklyMap = new Map<string, { totalAu: number; count: number; rpeSum: number }>();
    validLoads.forEach((tl) => {
      if (!tl.sessionDate) return;
      const weekStart = getWeekStartIso(tl.sessionDate);
      const prev = weeklyMap.get(weekStart) || { totalAu: 0, count: 0, rpeSum: 0 };
      weeklyMap.set(weekStart, {
        totalAu: prev.totalAu + (tl.trainingLoad || 0),
        count: prev.count + 1,
        rpeSum: prev.rpeSum + (tl.rpe ?? 0),
      });
    });
    const weeklyWorkloads = Array.from(weeklyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8)
      .map(([weekStartIso, val]) => ({
        weekStartIso,
        weekLabel: formatWeekLabelId(weekStartIso),
        totalAu: val.totalAu,
        avgAu: val.count > 0 ? Math.round(val.totalAu / val.count) : 0,
        avgRpe: val.count > 0 ? Number((val.rpeSum / val.count).toFixed(1)) : 0,
        recordsCount: val.count,
      }));

    // Session by session data points for timeline graph
    const sessionDataPoints = filteredSessions.map((s) => {
      const sLoads = validLoads.filter((tl) => tl.sessionId === s.id);
      const sTotalAu = sLoads.reduce((sum, tl) => sum + (tl.trainingLoad || 0), 0);
      const sAvgAu = sLoads.length > 0 ? Math.round(sTotalAu / sLoads.length) : 0;
      const sAvgRpe =
        sLoads.length > 0
          ? (sLoads.reduce((sum, tl) => sum + (tl.rpe ?? 0), 0) / sLoads.length).toFixed(1)
          : '0';

      return {
        sessionId: s.id,
        date: s.date,
        focus: s.focus,
        teamId: s.teamId,
        teamName: teams.find((t) => t.id === s.teamId)?.name || s.teamId,
        playerCount: sLoads.length,
        totalAu: sTotalAu,
        avgAu: sAvgAu,
        avgRpe: Number(sAvgRpe),
        duration: s.actualDurationMinutes || 75,
      };
    });

    // Player Workload Rankings
    const relevantPlayers = activePlayers.filter(
      (p) => chartTeamFilter === 'all' || p.teamId === chartTeamFilter
    );

    const playerWorkloads = relevantPlayers
      .map((p) => {
        const pLoads = validLoads.filter((tl) => tl.playerId === p.id);
        const pTotalAu = pLoads.reduce((sum, tl) => sum + (tl.trainingLoad || 0), 0);
        const pAvgAu = pLoads.length > 0 ? Math.round(pTotalAu / pLoads.length) : 0;
        const pAvgRpe =
          pLoads.length > 0
            ? (pLoads.reduce((sum, tl) => sum + (tl.rpe ?? 0), 0) / pLoads.length).toFixed(1)
            : '0';

        return {
          player: p,
          totalAu: pTotalAu,
          avgAu: pAvgAu,
          avgRpe: Number(pAvgRpe),
          sessionCount: pLoads.length,
        };
      })
      .sort((a, b) => b.totalAu - a.totalAu);

    return {
      totalAu,
      avgAuPerRecord,
      avgRpe,
      totalRecordedRecords: validLoads.length,
      rpeDistribution,
      weeklyWorkloads,
      sessionDataPoints,
      playerWorkloads,
    };
  }, [filteredSessions, trainingLoads, teams, activePlayers, chartTeamFilter]);

  return (
    <div className="space-y-6 sm:space-y-7">
      {/* 1. TRAINING LOAD OVERVIEW */}
      <section className="rounded-3xl bg-[#0F2744] text-white border border-[#1C3D63] p-5 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
              <Info className="w-3.5 h-3.5" />
              <span>Borg / Foster Modified CR-10 Engine</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              Monitoring Beban Latihan & Kesiapan Atlet
            </h2>
            <p className="text-xs sm:text-[13px] text-[#DCE4EE] leading-relaxed">
              Rumus resmi:{' '}
              <strong className="text-white">
                Beban Latihan (AU) = Durasi Aktual (Menit) × Session-RPE (Skala 0–10)
              </strong>
              . Terintegrasi otomatis dengan input RPE dari Orang Tua/Wali dan fitur revisi pelatih.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 shrink-0 bg-[#0A1B30] border border-white/10 rounded-2xl p-3 text-center cfa-tabular">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#A6BED8] block">Terisi</span>
              <strong className="font-display text-lg font-extrabold text-white">
                {filledRpeCount}/{sessionPlayers.length}
              </strong>
            </div>
            <div className="border-x border-white/10 px-3">
              <span className="text-[10px] uppercase tracking-wider text-[#A6BED8] block">Total AU</span>
              <strong className="font-display text-lg font-extrabold text-[#1D4E89]">
                {totalSessionAu}
              </strong>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#A6BED8] block">Avg RPE</span>
              <strong className="font-display text-lg font-extrabold text-[#C7DCF2]">
                {avgSessionRpe}
              </strong>
            </div>
          </div>
        </div>

        {/* View Switcher Tabs & Context Filter */}
        <div className="pt-3 border-t border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('input')}
              className={`px-4 py-2 text-xs font-bold rounded-full transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === 'input'
                  ? 'bg-[#1D4E89] text-white'
                  : 'bg-white/10 text-[#DCE4EE] hover:bg-white/15 hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Input Beban Sesi (RPE 0–10)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('charts')}
              className={`px-4 py-2 text-xs font-bold rounded-full transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === 'charts'
                  ? 'bg-[#1D4E89] text-white'
                  : 'bg-white/10 text-[#DCE4EE] hover:bg-white/15 hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Grafik Skuad Foster (AU)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('tss_pmc')}
              className={`px-4 py-2 text-xs font-bold rounded-full transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === 'tss_pmc'
                  ? 'bg-[#1D4E89] text-white'
                  : 'bg-white/10 text-[#DCE4EE] hover:bg-white/15 hover:text-white'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Monitoring TSS (CTL, ATL, TSB)</span>
            </button>
          </div>

          {activeTab === 'charts' && (
            <div className="flex items-center gap-2 text-xs">
              <Filter className="w-3.5 h-3.5 text-[#C7DCF2]" />
              <select
                value={chartTeamFilter}
                onChange={(e) => setChartTeamFilter(e.target.value)}
                aria-label="Filter tim grafik beban"
                className="px-3 py-1.5 rounded-xl bg-[#0A1B30] border border-white/20 font-semibold text-white text-xs focus:outline-hidden"
              >
                <option value="all">Semua Kelompok Tim</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.ageGroup})
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeTab === 'tss_pmc' && (
            <div className="flex items-center gap-2 text-xs">
              <Users className="w-3.5 h-3.5 text-[#C7DCF2]" />
              <select
                value={selectedTssPlayerId}
                onChange={(e) => setSelectedTssPlayerId(e.target.value)}
                aria-label="Pilih atlet kurva PMC"
                className="px-3 py-1.5 rounded-xl bg-[#0A1B30] border border-white/20 font-semibold text-white text-xs focus:outline-hidden max-w-full"
              >
                {activePlayers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.primaryPosition})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {/* ============================================================ */}
      {/* TAB 1: INPUT BEBAN SESI (SKALA 1-10)                          */}
      {/* ============================================================ */}
      {activeTab === 'input' && (
        <div className="space-y-6">
          {/* 2. SESSION SELECTION & PRIMARY SAVE */}
          <EditorialSurface className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1.5">
              <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#475D78]">
                Pilih Sesi Latihan
              </label>
              <select
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="w-full sm:max-w-lg px-3.5 py-2 text-xs font-bold text-[#0F2744] bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
              >
                {availableSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatIndonesianDate(s.date)} — {s.focus} ({s.time})
                  </option>
                ))}
              </select>
            </div>

            {selectedSession && (
              <button
                type="button"
                onClick={handleSave}
                disabled={isSubmitting || sessionPlayers.length === 0}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-[#1D4E89] hover:bg-[#163C6B] rounded-full transition-colors disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Menyimpan...' : 'Simpan Data Beban (AU)'}</span>
              </button>
            )}
          </EditorialSurface>

          {saveError && (
            <div className="p-3.5 bg-rose-50 border border-rose-300 text-rose-900 text-xs font-semibold rounded-2xl flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{saveError}</span>
              </div>
              <button
                type="button"
                onClick={handleSave}
                className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-full text-[11px] font-bold cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {isSaved && (
            <div className="p-3.5 bg-[#EEF4FB] border border-[#1D4E89]/40 text-[#0F2744] text-xs font-bold rounded-2xl flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#1D4E89]" />
                <span>Beban latihan (Session-RPE 0–10 & AU) berhasil disimpan ke basis data!</span>
            </div>
          )}

          {/* 3. RPE (0–10) QUICK CONTROLS & BORG SCALE */}
          {selectedSession && sessionPlayers.length > 0 && (
            <EditorialSurface tone="ice" className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#0F2744] text-[#1D4E89] flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-[#0F2744] block">Aksi Cepat Beban Seluruh Skuad</span>
                  <span className="text-[11px] text-[#475D78]">
                    Terapkan ke pemain yang belum diisi wali (data wali terlindungi)
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#0F2744] mr-1">RPE Semua:</span>
                {[0, 2, 3, 4, 5, 6, 7].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleBulkSetRpe(num)}
                    className="px-2.5 py-1 bg-white hover:bg-[#0F2744] hover:text-white text-[#0F2744] border border-[#C7D8EC] rounded-lg font-bold text-[11px] transition-colors cursor-pointer cfa-tabular"
                    title={`Terapkan RPE ${num} (${RPE_DESCRIPTIONS[num]?.label}) ke pemain yang belum diisi wali`}
                  >
                    {RPE_DESCRIPTIONS[num]?.emoji} {num}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleBulkSetMinutes(selectedSession.actualDurationMinutes || 75)}
                  className="px-3 py-1 bg-white hover:bg-[#0F2744] hover:text-white text-[#0F2744] border border-[#C7D8EC] rounded-lg font-bold text-[11px] transition-colors cursor-pointer ml-1 cfa-tabular"
                  title="Samakan durasi menit ke pemain yang belum diisi wali"
                >
                  <Clock className="w-3 h-3 inline mr-1 text-[#1D4E89]" />
                  {selectedSession.actualDurationMinutes || 75}m Semua
                </button>
              </div>
            </EditorialSurface>
          )}

          {/* Modified Borg CR-10 Visual Scale (0-10) */}
          <EditorialSurface className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-2">
                <Smile className="w-4 h-4 text-[#1D4E89]" />
                <span>Panduan Skala Session-RPE 0–10 (Modified Borg CR-10)</span>
              </h3>
              <span className="text-[11px] text-[#475D78]">
                0 Istirahat · 1–2 Ringan · 3–4 Sedang/Agak Berat · 5–6 Berat · 7–8 Sangat Berat · 9–10 Maksimal
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-11 gap-2">
              {RPE_SCALE_0_TO_10.map((score) => {
                const desc = RPE_DESCRIPTIONS[score];
                return (
                  <div
                    key={score}
                    className={`p-2 rounded-xl border ${desc.color} text-xs flex flex-col justify-between`}
                  >
                    <div>
                      <div className="flex items-center justify-between font-black mb-1">
                        <span className="text-base">{desc.emoji}</span>
                        <span className="text-xs px-1.5 bg-white/80 rounded-md font-extrabold cfa-tabular">
                          {score}
                        </span>
                      </div>
                      <div className="font-bold text-[10px] leading-tight truncate">{desc.label}</div>
                    </div>
                    <div className="text-[9px] opacity-85 mt-1 line-clamp-2">{desc.childDesc}</div>
                  </div>
                );
              })}
            </div>
          </EditorialSurface>

          {/* 4. PLAYER MONITORING LIST */}
          {selectedSession ? (
            <EditorialSurface className="overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 bg-[#F5F7FA] border-b border-[#DCE4EE] flex flex-wrap justify-between items-center gap-2 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="font-display font-extrabold text-[#0F2744] uppercase tracking-wide">
                    Daftar Input Beban Pemain ({sessionPlayers.length})
                  </span>
                  <span className="text-[11px] font-bold text-[#1D4E89] cfa-tabular">
                    {filledRpeCount}/{sessionPlayers.length} terisi
                  </span>
                </div>
                <div className="flex items-center gap-4 text-[11px] font-semibold text-[#475D78] cfa-tabular">
                  <span>
                    Total Beban: <strong className="text-[#0F2744] font-mono text-xs">{totalSessionAu} AU</strong>
                  </span>
                  <span>
                    Rata-rata: <strong className="text-[#1D4E89] font-mono text-xs">{avgSessionRpe}/10</strong>
                  </span>
                </div>
              </div>

              <div className="divide-y divide-[#DCE4EE]/70">
                {sessionPlayers.map((player) => {
                  const current = formData[player.id] || {
                    actualDurationMinutes: selectedSession.actualDurationMinutes || 75,
                    rpe: null,
                    playerResponseNotes: '',
                  };
                  const existingTl = trainingLoads.find(
                    (tl) => tl.sessionId === selectedSession.id && tl.playerId === player.id
                  );
                  const isSubmitted =
                    existingTl !== undefined &&
                    existingTl.rpe !== null &&
                    existingTl.rpe !== undefined &&
                    existingTl.rpe >= 0;
                  const isParentSubmitted = isSubmitted && existingTl?.rpeSubmittedByRole === 'parent';
                  const isRevised = Boolean(
                    isSubmitted &&
                      (existingTl?.revisedAt ||
                        (Array.isArray(existingTl?.revisionHistory) &&
                          existingTl!.revisionHistory.length > 0))
                  );

                  const calcLoad =
                    current.rpe !== null && current.rpe !== undefined && current.rpe >= 0 && current.actualDurationMinutes > 0
                      ? current.actualDurationMinutes * current.rpe
                      : null;

                  return (
                    <div
                      key={player.id}
                      className="p-4 sm:p-5 hover:bg-[#F5F7FA]/80 transition-colors flex flex-col xl:flex-row xl:items-center justify-between gap-4 text-xs"
                    >
                      {/* Player info, status badge, attribution & drilldown trigger */}
                      <div className="flex items-start gap-3 min-w-0 xl:w-72 shrink-0">
                        <div className="w-10 h-10 rounded-xl bg-[#0F2744] text-white font-bold flex items-center justify-center text-xs shrink-0 overflow-hidden mt-0.5">
                          {player.photoUrl ? (
                            <img
                              src={player.photoUrl}
                              alt={player.nickname || player.fullName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            (player.nickname || player.fullName || 'P').charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="font-bold text-[#0F2744] text-sm truncate">
                            {player.fullName}
                          </div>
                          <div className="text-[11px] text-[#475D78] truncate">
                            {player.id} · {player.primaryPosition}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {isSubmitted ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-full">
                                <CheckCircle2 className="w-3 h-3" />
                                Sudah Diisi
                              </span>
                            ) : (
                              <span className="inline-block text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full">
                                Belum Diisi
                              </span>
                            )}
                            {isParentSubmitted ? (
                              <span className="inline-block text-[10px] font-bold text-[#C2540A] bg-[#FFF7F1] border border-[#F8D7BF] px-2 py-0.5 rounded-full">
                                Diisi Wali{existingTl?.rpeSubmittedByName ? `: ${existingTl.rpeSubmittedByName}` : ''}
                              </span>
                            ) : isSubmitted ? (
                              <span className="inline-block text-[10px] font-semibold text-[#1D4E89] bg-[#EEF4FB] border border-[#C7D8EC] px-2 py-0.5 rounded-full">
                                Diisi Pelatih{existingTl?.rpeSubmittedByName ? `: ${existingTl.rpeSubmittedByName}` : ''}
                              </span>
                            ) : null}
                            {isRevised && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#1D4E89] bg-[#EEF4FB] border border-[#1D4E89]/30 px-2 py-0.5 rounded-full">
                                <History className="w-2.5 h-2.5" />
                                Direvisi Pelatih
                              </span>
                            )}
                          </div>

                          {isSubmitted && existingTl && (
                            <div className="text-[10px] text-[#627D98] space-y-0.5">
                              <div>Dikirim: {formatIndonesianDateTime(existingTl.submittedAt || existingTl.recordedAt)}</div>
                              {isRevised && existingTl.originalRpe !== undefined && existingTl.originalRpe !== null && (
                                <div className="text-[#1D4E89] font-semibold">
                                  Data Asli ({existingTl.originalSubmittedByRole === 'parent' ? 'Wali' : 'Pelatih'}): RPE {existingTl.originalRpe}/10 (
                                  {(existingTl.originalDurationMinutes ?? existingTl.actualDurationMinutes) * existingTl.originalRpe} AU)
                                </div>
                              )}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-3 pt-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                setDrilldownPlayerId(drilldownPlayerId === player.id ? null : player.id)
                              }
                              className="text-[11px] font-bold text-[#1D4E89] hover:text-[#0F2744] flex items-center gap-1 cursor-pointer"
                            >
                              <TrendingUp className="w-3 h-3" />
                              <span>
                                {drilldownPlayerId === player.id ? 'Tutup Riwayat' : 'Lihat Riwayat'}
                              </span>
                            </button>
                            {isSubmitted && existingTl && (
                              <button
                                type="button"
                                onClick={() => openRevisionModal(player, existingTl)}
                                className="text-[11px] font-bold text-[#C2540A] hover:text-[#0F2744] flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Revisi</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* RPE 0-10 Selectors */}
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-[#475D78] flex items-center gap-1.5">
                            <span>Respons Anak (Skala RPE 0–10)</span>
                            {isParentSubmitted && (
                              <span className="inline-flex items-center gap-1 text-[#C2540A] normal-case font-semibold">
                                <Lock className="w-3 h-3" />
                                Gunakan Revisi untuk koreksi
                              </span>
                            )}
                          </label>
                          {current.rpe !== null && current.rpe !== undefined && (
                            <span className="text-[11px] font-bold text-[#1D4E89]">
                              {RPE_DESCRIPTIONS[current.rpe]?.label} · {RPE_DESCRIPTIONS[current.rpe]?.zone}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 flex-wrap">
                          {RPE_SCALE_0_TO_10.map((num) => {
                            const isSelected = current.rpe === num;
                            const rpeInfo = RPE_DESCRIPTIONS[num];
                            return (
                              <button
                                key={num}
                                type="button"
                                disabled={isParentSubmitted}
                                onClick={() => handleRpeSelect(player.id, num)}
                                className={`w-8 h-9 rounded-xl font-bold text-xs flex flex-col items-center justify-center transition-all cfa-tabular ${
                                  isSelected
                                    ? 'bg-[#0F2744] text-white ring-2 ring-[#1D4E89] font-extrabold scale-105'
                                    : isParentSubmitted
                                    ? 'bg-[#F5F7FA] border border-[#DCE4EE] text-[#9FB3C8] cursor-not-allowed'
                                    : 'bg-[#F5F7FA] border border-[#DCE4EE] text-[#0F2744] hover:bg-[#EEF4FB] cursor-pointer'
                                }`}
                                title={`RPE ${num}: ${rpeInfo.label} - ${rpeInfo.childDesc}`}
                              >
                                <span className="text-[10px] leading-none">{rpeInfo.emoji}</span>
                                <span className="leading-none mt-0.5">{num}</span>
                              </button>
                            );
                          })}

                          {current.rpe !== null && !isParentSubmitted && (
                            <button
                              type="button"
                              onClick={() => handleRpeSelect(player.id, null)}
                              className="px-2 py-1 text-[11px] text-[#475D78] hover:text-rose-600 font-semibold ml-1 cursor-pointer"
                              title="Kosongkan nilai RPE"
                            >
                              Kosongkan
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Minutes, Calculated AU & Notes */}
                      <div className="flex flex-wrap sm:flex-nowrap items-end gap-3 shrink-0">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-[#475D78] block">
                            Durasi (m)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="300"
                            disabled={isParentSubmitted}
                            value={current.actualDurationMinutes}
                            onChange={(e) => handleMinutesChange(player.id, Number(e.target.value))}
                            className="w-16 px-2 py-1.5 border border-[#DCE4EE] bg-[#F5F7FA] disabled:opacity-60 rounded-xl text-center font-bold text-[#0F2744] cfa-tabular"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-[#475D78] block">
                            Hasil Beban
                          </label>
                          <div
                            className={`px-3 py-1.5 rounded-xl font-bold text-center border min-w-20 cfa-tabular ${
                              calcLoad === null
                                ? 'bg-[#F5F7FA] text-[#627D98] border-[#DCE4EE]'
                                : calcLoad > 600
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-[#EEF4FB] text-[#0F2744] border-[#1D4E89]/40'
                            }`}
                          >
                            {calcLoad !== null ? `${calcLoad} AU` : '-'}
                          </div>
                        </div>

                        <div className="space-y-1 w-full sm:w-44">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-[#475D78] block">
                            Catatan Respons
                          </label>
                          <input
                            type="text"
                            disabled={isParentSubmitted}
                            placeholder="Kondisi, capek, riang..."
                            value={current.playerResponseNotes}
                            onChange={(e) => handleNotesChange(player.id, e.target.value)}
                            className="w-full px-3 py-1.5 text-xs border border-[#DCE4EE] bg-[#F5F7FA] focus:bg-white disabled:opacity-60 rounded-xl text-[#0F2744] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-4 sm:p-5 bg-[#F5F7FA] border-t border-[#DCE4EE] flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#475D78] cfa-tabular">
                  <strong className="text-[#0F2744]">{filledRpeCount} dari {sessionPlayers.length}</strong> pemain terisi skor RPE · Total beban:{' '}
                  <strong className="text-[#0F2744] font-mono text-sm">{totalSessionAu} AU</strong> · Rata-rata:{' '}
                  <strong className="text-[#1D4E89]">{avgSessionRpe}/10</strong>
                </div>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSubmitting || sessionPlayers.length === 0}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-[#1D4E89] hover:bg-[#163C6B] rounded-full transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSubmitting ? 'Menyimpan...' : 'Simpan Seluruh Beban Latihan'}</span>
                </button>
              </div>
            </EditorialSurface>
          ) : (
            <EditorialSurface className="p-12 text-center text-[#475D78]">
              <Activity className="w-12 h-12 mx-auto mb-2 opacity-40 text-[#1D4E89]" />
              <p className="text-xs">Belum ada sesi latihan. Buat sesi latihan terlebih dahulu.</p>
            </EditorialSurface>
          )}

          {/* 6A. INDIVIDUAL PLAYER DRILLDOWN PANEL */}
          {drilldownPlayer && drilldownStats && (
            <EditorialSurface className="p-5 sm:p-6 border-[#1D4E89] space-y-5">
              <div className="flex items-center justify-between border-b border-[#DCE4EE] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EEF4FB] text-[#1D4E89] flex items-center justify-center shrink-0">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-sm sm:text-base text-[#0F2744]">
                      Riwayat & Tren Beban: {drilldownPlayer.fullName} ({drilldownPlayer.id})
                    </h3>
                    <p className="text-[11px] text-[#475D78]">
                      Pemantauan beban latihan individual (Session-RPE 1–10)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrilldownPlayerId(null)}
                  className="text-xs font-bold text-[#475D78] hover:text-[#0F2744] cursor-pointer"
                >
                  Tutup
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs cfa-tabular">
                <div className="p-3.5 bg-[#F5F7FA] rounded-2xl border border-[#DCE4EE]">
                  <span className="text-[#475D78] block text-[10px] uppercase font-bold">Total Beban Kumulatif</span>
                  <span className="font-display text-xl font-extrabold text-[#0F2744]">{drilldownStats.totalLoad} AU</span>
                </div>
                <div className="p-3.5 bg-[#EEF4FB] rounded-2xl border border-[#C7D8EC]">
                  <span className="text-[#1D4E89] block text-[10px] uppercase font-bold">Rata-Rata per Sesi</span>
                  <span className="font-display text-xl font-extrabold text-[#0F2744]">{drilldownStats.averageLoad} AU</span>
                </div>
                <div className="p-3.5 bg-[#EEF4FB] rounded-2xl border border-[#C7D8EC]">
                  <span className="text-[#1D4E89] block text-[10px] uppercase font-bold">Sesi Terekam</span>
                  <span className="font-display text-xl font-extrabold text-[#0F2744]">{drilldownStats.completedSessionsCount} Sesi</span>
                </div>
              </div>

              {drilldownTss && (
                <div className="p-4 bg-[#EEF4FB]/70 border border-[#C7D8EC] rounded-2xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-extrabold text-[#0F2744] flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-[#1D4E89]" />
                      Sports Science Engine: TSS & Form (TSB)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTssPlayerId(drilldownPlayer.id);
                        setActiveTab('tss_pmc');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-[#0F2744] hover:bg-[#1D4E89] text-white rounded-full text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      <span>Buka Kurva PMC Lengkap</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center text-xs cfa-tabular">
                    <div className="p-2.5 bg-white rounded-xl border border-[#DCE4EE]">
                      <span className="text-[10px] font-bold text-[#475D78] uppercase block">Daily TSS</span>
                      <span className="text-base font-extrabold text-[#0F2744]">{drilldownTss.currentTSS}</span>
                    </div>
                    <div className="p-2.5 bg-white rounded-xl border border-[#DCE4EE]">
                      <span className="text-[10px] font-bold text-[#475D78] uppercase block">CTL (Fitness)</span>
                      <span className="text-base font-extrabold text-[#1D4E89]">{drilldownTss.currentCTL}</span>
                    </div>
                    <div className="p-2.5 bg-white rounded-xl border border-[#DCE4EE]">
                      <span className="text-[10px] font-bold text-[#475D78] uppercase block">ATL (Fatigue)</span>
                      <span className="text-base font-extrabold text-[#1D4E89]">{drilldownTss.currentATL}</span>
                    </div>
                    <div className="p-2.5 bg-white rounded-xl border border-[#DCE4EE]">
                      <span className="text-[10px] font-bold text-[#475D78] uppercase block">TSB (Form)</span>
                      <span className={`text-base font-extrabold ${drilldownTss.currentTSB >= 0 ? 'text-[#1D4E89]' : 'text-rose-700'}`}>
                        {drilldownTss.currentTSB > 0 ? `+${drilldownTss.currentTSB}` : drilldownTss.currentTSB}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between text-[11px] pt-0.5 px-1">
                    <span className="text-[#475D78] font-medium">Status Kesiapan:</span>
                    <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] ${drilldownTss.status.badgeBg} ${drilldownTss.status.badgeText} border ${drilldownTss.status.badgeBorder}`}>
                      {drilldownTss.status.label}
                    </span>
                  </div>
                </div>
              )}

              {drilldownStats.recentLoads.length > 0 ? (
                <div className="space-y-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#475D78]">
                    Riwayat Pengisian & Revisi RPE:
                  </span>
                  <div className="space-y-3">
                    {drilldownStats.recentLoads.map((item, idx) => {
                      const maxVisual = 700;
                      const pct = Math.min(100, Math.round((item.load / maxVisual) * 100));
                      return (
                        <div key={item.id || idx} className="space-y-1 text-xs p-3 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE]">
                          <div className="flex flex-wrap justify-between items-center gap-1 text-[11px] cfa-tabular">
                            <span className="font-semibold text-[#0F2744]">
                              {formatIndonesianDate(item.date)} ({item.minutes}m)
                            </span>
                            <span className="font-bold text-[#1D4E89]">
                              {item.load} AU (RPE {item.rpe}/10 ·{' '}
                              {item.rpe !== null && item.rpe !== undefined ? RPE_DESCRIPTIONS[item.rpe]?.label : '-'})
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[#627D98]">
                            <span>
                              {item.rpeSubmittedByRole === 'parent'
                                ? `Diisi Wali${item.rpeSubmittedByName ? `: ${item.rpeSubmittedByName}` : ''}`
                                : `Diisi Pelatih${item.rpeSubmittedByName ? `: ${item.rpeSubmittedByName}` : ''}`}
                            </span>
                            <span>· {formatIndonesianDateTime(item.submittedAt || item.recordedAt)}</span>
                            {item.revisedAt && (
                              <span className="text-[#1D4E89] font-bold">
                                · Direvisi {item.revisedByCoachName || 'Pelatih'}
                                {item.originalRpe !== undefined && item.originalRpe !== null
                                  ? ` (Asli: RPE ${item.originalRpe})`
                                  : ''}
                              </span>
                            )}
                          </div>
                          <div className="w-full bg-[#EEF4FB] rounded-full h-2 overflow-hidden">
                            <div
                              className={`h-2 rounded-full ${
                                item.load > 550
                                  ? 'bg-[#1D4E89]'
                                  : item.load >= 300
                                  ? 'bg-[#1D4E89]'
                                  : 'bg-[#0F2744]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#475D78] italic py-2">
                  Belum ada riwayat beban tersimpan untuk pemain ini.
                </p>
              )}
            </EditorialSurface>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* 5. TAB 2: TRAINING LOAD ANALYTICS (FOSTER AU CHARTS)         */}
      {/* ============================================================ */}
      {activeTab === 'charts' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <EditorialMetricTile
              label="Total Akumulasi Beban"
              value={reportAnalytics.totalAu.toLocaleString('id-ID')}
              unit="AU"
              tone="white"
              footnote={`${reportAnalytics.totalRecordedRecords} catatan sesi terekam`}
            />
            <EditorialMetricTile
              label="Rata-Rata Beban / Sesi"
              value={reportAnalytics.avgAuPerRecord}
              unit="AU"
              tone="ice"
              footnote="Zona Target: 250–500 AU"
            />
            <EditorialMetricTile
              label="Rata-Rata RPE Skuad"
              value={reportAnalytics.avgRpe}
              unit="/ 10"
              tone="warm"
              footnote={RPE_DESCRIPTIONS[Math.round(Number(reportAnalytics.avgRpe)) || 5]?.label || 'Sedang'}
            />
            <EditorialMetricTile
              label="Status Kebugaran Skuad"
              value="Adaptasi Baik"
              tone="navy"
              icon={<CheckCircle2 className="w-4 h-4" />}
              footnote="Format 7v7 berintensitas terukur"
            />
          </div>

          {/* GRAFIK 1: Tren Beban Latihan Sesi ke Sesi (Timeline Capsule Bars) */}
          <EditorialSurface className="p-5 sm:p-6 space-y-4">
            <EditorialSectionHeader
              eyebrow="Timeline Beban"
              title="Grafik Tren Beban Latihan Sesi ke Sesi (AU)"
              subtitle="Perkembangan intensitas rata-rata pemain per sesi latihan terhadap zona adaptasi target."
              action={
                <div className="flex items-center gap-3 text-[11px] font-semibold text-[#475D78] flex-wrap">
                  <span>Ringan (&lt;250 AU)</span>
                  <span>·</span>
                  <span className="text-[#1D4E89]">Optimal (250–500 AU)</span>
                  <span>·</span>
                  <span className="text-[#1D4E89]">Tinggi (&gt;500 AU)</span>
                </div>
              }
            />

            {reportAnalytics.sessionDataPoints.length > 0 ? (
              <div className="space-y-2">
                <div className="h-64 w-full flex items-end gap-2 pt-6 pb-2 px-3 bg-[#F5F7FA] rounded-2xl border border-[#DCE4EE]">
                  {reportAnalytics.sessionDataPoints.map((item, idx) => {
                    const maxChartAu = 650;
                    const heightPct = Math.min(100, Math.max(12, Math.round((item.avgAu / maxChartAu) * 100)));
                    const isHigh = item.avgAu > 500;
                    const isOptimal = item.avgAu >= 250 && item.avgAu <= 500;

                    const barColor = isHigh
                      ? 'bg-[#1D4E89] hover:bg-[#163C6B]'
                      : isOptimal
                      ? 'bg-[#1D4E89] hover:bg-[#0F2744]'
                      : 'bg-[#A6BED8] hover:bg-[#475D78]';

                    return (
                      <div key={idx} className="flex-1 flex flex-col items-center justify-end h-full group relative min-w-0">
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full mb-2 z-20 pointer-events-none bg-[#0F2744] text-white text-[10px] rounded-xl p-2.5 shadow-lg w-44">
                          <div className="font-bold text-[#1D4E89]">{formatIndonesianDate(item.date)}</div>
                          <div className="text-[#DCE4EE] truncate font-medium">{item.focus}</div>
                          <div className="mt-1 border-t border-white/15 pt-1 flex justify-between cfa-tabular">
                            <span>Rata-rata Beban:</span>
                            <span className="font-bold text-white">{item.avgAu} AU</span>
                          </div>
                          <div className="flex justify-between text-[#C7DCF2] cfa-tabular">
                            <span>Avg RPE:</span>
                            <span>{item.avgRpe} / 10</span>
                          </div>
                          <div className="flex justify-between text-[#C7DCF2] cfa-tabular">
                            <span>Durasi / Pemain:</span>
                            <span>{item.duration}m ({item.playerCount} anak)</span>
                          </div>
                        </div>

                        <span className="text-[10px] font-bold text-[#0F2744] mb-1 cfa-tabular">
                          {item.avgAu > 0 ? `${item.avgAu}` : '0'}
                        </span>

                        <div
                          className={`w-full max-w-10 rounded-t-full transition-all duration-300 ${barColor}`}
                          style={{ height: `${heightPct}%` }}
                        />

                        <span className="text-[9px] text-[#475D78] font-mono mt-1.5 truncate max-w-full">
                          {item.date.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-between text-[10px] text-[#475D78] font-medium px-2">
                  <span>← Sesi Lampau</span>
                  <span>Sesi Terkini →</span>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-[#475D78] text-xs italic bg-[#F5F7FA] rounded-2xl border border-dashed border-[#DCE4EE]">
                Belum ada data beban latihan untuk rentang filter saat ini.
              </div>
            )}
          </EditorialSurface>

          {/* GRAFIK 1B: Analisis Beban Latihan Mingguan (Senin–Minggu) */}
          <EditorialSurface className="p-5 sm:p-6 space-y-4">
            <EditorialSectionHeader
              eyebrow="Mingguan (Senin–Minggu)"
              title="Analisis Beban Latihan Mingguan (AU)"
              subtitle="Akumulasi total dan rata-rata beban latihan skuad per minggu kalender, otomatis terhubung dari input RPE orang tua maupun pelatih."
            />
            {reportAnalytics.weeklyWorkloads.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {reportAnalytics.weeklyWorkloads.map((w) => {
                  const maxWeek = Math.max(...reportAnalytics.weeklyWorkloads.map((x) => x.totalAu), 600);
                  const pct = Math.min(100, Math.max(8, Math.round((w.totalAu / maxWeek) * 100)));
                  return (
                    <div key={w.weekStartIso} className="p-3.5 rounded-2xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#0F2744]">
                        <span className="truncate">{w.weekLabel}</span>
                        <span className="text-[#1D4E89] font-mono cfa-tabular">{w.recordsCount} input</span>
                      </div>
                      <div className="font-display text-lg font-extrabold text-[#0F2744] font-mono cfa-tabular">
                        {w.totalAu.toLocaleString('id-ID')} <span className="text-[11px] font-sans text-[#475D78]">AU</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#DCE4EE] overflow-hidden">
                        <div className="h-2 rounded-full bg-[#1D4E89]" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="text-[10px] text-[#627D98] cfa-tabular">
                        Avg: {w.avgAu} AU · RPE {w.avgRpe}/10
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 text-center text-[#475D78] text-xs italic bg-[#F5F7FA] rounded-2xl border border-dashed border-[#DCE4EE]">
                Belum ada akumulasi beban mingguan untuk filter tim saat ini.
              </div>
            )}
          </EditorialSurface>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* GRAFIK 2: Distribusi Frekuensi RPE 0–10 */}
            <EditorialSurface className="p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="font-display font-extrabold text-base text-[#0F2744] flex items-center gap-2">
                  <Smile className="w-4 h-4 text-[#1D4E89]" />
                  <span>Distribusi Frekuensi Skala RPE (0–10)</span>
                </h3>
                <p className="text-xs text-[#475D78]">
                  Sebaran sensasi kelelahan yang dirasakan pemain pada seluruh sesi pembinaan.
                </p>
              </div>

              <div className="space-y-2.5">
                {RPE_SCALE_0_TO_10.map((score) => {
                  const count = reportAnalytics.rpeDistribution[score] || 0;
                  const total = reportAnalytics.totalRecordedRecords || 1;
                  const pct = Math.round((count / total) * 100);
                  const desc = RPE_DESCRIPTIONS[score];

                  return (
                    <div key={score} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[#0F2744] flex items-center gap-1.5">
                          <span>{desc.emoji}</span>
                          <span>RPE {score}</span>
                          <span className="text-[#475D78] font-normal">({desc.label})</span>
                        </span>
                        <span className="font-mono font-bold text-[#0F2744] cfa-tabular">
                          {count} input ({pct}%)
                        </span>
                      </div>
                      <div className="w-full bg-[#EEF4FB] rounded-full h-2 overflow-hidden">
                        <div
                          className={`h-2 rounded-full transition-all duration-500 ${
                            score <= 4
                              ? 'bg-[#627D98]'
                              : score <= 6
                              ? 'bg-[#1D4E89]'
                              : score <= 8
                              ? 'bg-[#1D4E89]'
                              : 'bg-rose-600'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </EditorialSurface>

            {/* GRAFIK 3: Top Workload Player Balance */}
            <EditorialSurface className="p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="font-display font-extrabold text-base text-[#0F2744] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#1D4E89]" />
                  <span>Keseimbangan Beban Pemain (Top Workload)</span>
                </h3>
                <p className="text-xs text-[#475D78]">
                  Perbandingan total beban (AU) dan rata-rata RPE per anak untuk mencegah ketimpangan menit bermain.
                </p>
              </div>

              <div className="space-y-3 max-h-88 overflow-y-auto pr-1">
                {reportAnalytics.playerWorkloads.slice(0, 10).map((item, idx) => {
                  const maxAu = Math.max(...reportAnalytics.playerWorkloads.map((pw) => pw.totalAu), 400);
                  const barPct = Math.min(100, Math.round((item.totalAu / maxAu) * 100));

                  return (
                    <div key={item.player.id} className="p-3 bg-[#F5F7FA] rounded-2xl border border-[#DCE4EE] text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-full bg-[#0F2744] text-white font-bold flex items-center justify-center text-[10px] shrink-0 cfa-tabular">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-[#0F2744] truncate">{item.player.fullName}</span>
                          <span className="text-[10px] text-[#475D78] font-mono shrink-0">({item.player.primaryPosition})</span>
                        </div>
                        <span className="font-mono font-extrabold text-[#0F2744] cfa-tabular shrink-0">
                          {item.totalAu} AU
                        </span>
                      </div>

                      <div className="w-full bg-[#EEF4FB] rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-gradient-to-r from-[#0F2744] to-[#1D4E89] h-2 rounded-full"
                          style={{ width: `${barPct}%` }}
                        />
                      </div>

                      <div className="flex justify-between text-[10px] text-[#475D78] cfa-tabular">
                        <span>{item.sessionCount} Sesi Terekam</span>
                        <span>
                          Avg RPE: <strong className="text-[#1D4E89]">{item.avgRpe}/10</strong> ({item.avgAu} AU/sesi)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </EditorialSurface>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 6B. TAB 3: INDIVIDUAL PLAYER ANALYSIS (TSS / CTL / ATL / TSB) */}
      {/* ============================================================ */}
      {activeTab === 'tss_pmc' && (
        <div className="space-y-6">
          <EditorialSurface className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#475D78]">
                Pilih Atlet untuk Analisis TSS & Kurva PMC
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={selectedTssPlayerId}
                  onChange={(e) => setSelectedTssPlayerId(e.target.value)}
                  className="w-full sm:w-auto sm:min-w-72 px-3.5 py-2 text-xs font-bold text-[#0F2744] bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                >
                  {activePlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.id}) — Posisi {p.primaryPosition}
                    </option>
                  ))}
                </select>
                {selectedTssPlayer && (
                  <span className="text-xs font-semibold text-[#1D4E89] cfa-tabular">
                    Kelahiran {selectedTssPlayer.birthYear || selectedTssPlayer.birthDate?.slice(0, 4) || '2016/2017'}
                  </span>
                )}
              </div>
            </div>

            <div className="text-xs text-[#475D78] font-semibold cfa-tabular shrink-0">
              Total Sesi: <strong className="text-[#0F2744]">{selectedTssLoads.length} Sesi</strong>
            </div>
          </EditorialSurface>

          <TssLoadMonitoringCard
            loads={selectedTssLoads}
            playerName={selectedTssPlayer?.fullName}
          />
        </div>
      )}

      {/* COACH REVISION MODAL (Preserves original parent data & full revision trail) */}
      {revisionTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#0F2744]/65 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isRevising) setRevisionTarget(null);
          }}
        >
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white border border-[#DCE4EE] shadow-2xl">
            <div className="sticky top-0 z-10 bg-[#0F2744] text-white px-5 py-4 flex items-start justify-between gap-3 border-b border-[#1C3D63]">
              <div className="min-w-0 space-y-0.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#F47721] flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  <span>Revisi Data RPE & Training Load</span>
                </div>
                <h3 className="font-display text-lg font-extrabold truncate">
                  {revisionTarget.player.fullName}
                </h3>
                <p className="text-[11px] text-[#C7DCF2]">
                  {formatIndonesianDate(revisionTarget.record.sessionDate, 'full')} · Data asli tetap tersimpan permanen
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRevisionTarget(null)}
                disabled={isRevising}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                aria-label="Tutup modal revisi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmRevision} className="p-5 space-y-4 text-xs">
              {/* Immutable Original Snapshot */}
              <div className="p-3.5 rounded-2xl bg-[#EEF4FB] border border-[#C7D8EC] space-y-1">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#1D4E89]">
                  Data Asli (Tidak Akan Terhapus)
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[#0F2744] font-semibold">
                  <span>
                    {(revisionTarget.record.originalSubmittedByRole || revisionTarget.record.rpeSubmittedByRole) === 'parent'
                      ? `Wali: ${revisionTarget.record.originalSubmittedByName || revisionTarget.record.rpeSubmittedByName || '-'}`
                      : `Pelatih: ${revisionTarget.record.originalSubmittedByName || revisionTarget.record.rpeSubmittedByName || '-'}`}
                  </span>
                  <span className="font-mono font-bold cfa-tabular">
                    RPE {revisionTarget.record.originalRpe ?? revisionTarget.record.rpe}/10 ·{' '}
                    {revisionTarget.record.originalDurationMinutes ?? revisionTarget.record.actualDurationMinutes}m ·{' '}
                    {(revisionTarget.record.originalDurationMinutes ?? revisionTarget.record.actualDurationMinutes) *
                      (revisionTarget.record.originalRpe ?? revisionTarget.record.rpe ?? 0)}{' '}
                    AU
                  </span>
                </div>
              </div>

              {/* New RPE 0-10 */}
              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-[#475D78] block">
                  Nilai RPE Koreksi (0–10)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {RPE_SCALE_0_TO_10.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setRevRpe(num)}
                      className={`w-9 h-9 rounded-xl font-bold text-xs flex flex-col items-center justify-center cursor-pointer cfa-tabular ${
                        revRpe === num
                          ? 'bg-[#0F2744] text-white ring-2 ring-[#F47721]'
                          : 'bg-[#F5F7FA] border border-[#DCE4EE] text-[#0F2744] hover:bg-[#EEF4FB]'
                      }`}
                    >
                      <span className="text-[10px] leading-none">{RPE_DESCRIPTIONS[num]?.emoji}</span>
                      <span className="leading-none mt-0.5">{num}</span>
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[#1D4E89] font-semibold">
                  RPE {revRpe}/10 · {RPE_DESCRIPTIONS[revRpe]?.label} ({RPE_DESCRIPTIONS[revRpe]?.zone})
                </p>
              </div>

              {/* Duration & Preview AU */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="rev-duration" className="text-[11px] font-bold uppercase tracking-wider text-[#475D78] block">
                    Durasi Aktual (Menit)
                  </label>
                  <input
                    id="rev-duration"
                    type="number"
                    min={0}
                    max={300}
                    value={revDuration}
                    onChange={(e) => setRevDuration(clampSessionMinutes(Number(e.target.value), 0))}
                    className="w-full px-3 py-2 rounded-xl border border-[#DCE4EE] bg-[#F5F7FA] font-mono font-bold text-[#0F2744] cfa-tabular"
                  />
                </div>
                <div className="p-2.5 rounded-xl bg-[#0F2744] text-white flex flex-col justify-center items-center cfa-tabular">
                  <span className="text-[10px] uppercase text-[#C7DCF2]">Hasil Revisi</span>
                  <span className="font-mono font-extrabold text-xl">
                    {revDuration * revRpe} <span className="text-xs text-[#F47721]">AU</span>
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="rev-reason" className="text-[11px] font-bold uppercase tracking-wider text-[#475D78] block">
                  Alasan Revisi (Opsional)
                </label>
                <input
                  id="rev-reason"
                  type="text"
                  maxLength={300}
                  value={revReason}
                  onChange={(e) => setRevReason(e.target.value)}
                  placeholder="Contoh: Koreksi durasi aktual setelah konfirmasi dengan orang tua"
                  className="w-full px-3 py-2 rounded-xl border border-[#DCE4EE] bg-[#F5F7FA] focus:bg-white text-[#0F2744]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="rev-notes" className="text-[11px] font-bold uppercase tracking-wider text-[#475D78] block">
                  Catatan Respons Pemain
                </label>
                <textarea
                  id="rev-notes"
                  rows={2}
                  maxLength={400}
                  value={revNotes}
                  onChange={(e) => setRevNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DCE4EE] bg-[#F5F7FA] focus:bg-white text-[#0F2744]"
                />
              </div>

              {Array.isArray(revisionTarget.record.revisionHistory) &&
                revisionTarget.record.revisionHistory.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-1.5">
                    <div className="text-[10px] font-extrabold uppercase text-[#475D78]">
                      Riwayat Revisi Sebelumnya ({revisionTarget.record.revisionHistory.length})
                    </div>
                    {revisionTarget.record.revisionHistory.map((h, i) => (
                      <div key={i} className="text-[11px] text-[#334E68] border-t border-[#DCE4EE]/60 pt-1 first:border-0 first:pt-0">
                        <span className="font-semibold">{h.revisedByName}:</span> RPE {h.previousRpe ?? '-'} → {h.newRpe} ({h.newDurationMinutes}m)
                        <span className="text-[#627D98] ml-1">· {formatIndonesianDateTime(h.revisedAt)}</span>
                        {h.reason && <div className="italic text-[#627D98]">“{h.reason}”</div>}
                      </div>
                    ))}
                  </div>
                )}

              {revError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
                  {revError}
                </div>
              )}

              <div className="pt-2 border-t border-[#DCE4EE] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRevisionTarget(null)}
                  disabled={isRevising}
                  className="px-4 py-2 rounded-full bg-[#F5F7FA] border border-[#DCE4EE] font-bold text-[#0F2744] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isRevising}
                  className="px-5 py-2 rounded-full bg-[#1D4E89] hover:bg-[#163C6B] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {isRevising ? 'Menyimpan...' : 'Simpan Revisi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
