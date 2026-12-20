import React, { useMemo, useState, useEffect } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Bell,
  Calendar,
  Trophy,
  ClipboardList,
  Sparkles,
  User,
} from 'lucide-react';
import { useData } from '../../context/DataContext.tsx';
import {
  buildMonthCalendarGrid,
  CalendarCellItem,
  collectUnifiedCalendarItems,
  getWibNowParts,
} from '../../utils/academyAnalytics.ts';
import { formatIndonesianDate } from '../../utils/formatters.ts';
import { AcademyEvent, MatchRecord, TrainingSession } from '../../types/database.ts';
import { EditorialSectionHeader, EditorialSurface } from '../ui/EditorialPrimitives.tsx';

interface ParentAcademyCalendarSectionProps {
  /** Team ID of the currently selected linked child (used as initial filter scope). */
  childTeamId?: string | null;
  /** All team IDs linked to the parent's children. */
  linkedTeamIds?: string[];
  /** Display name of the active child's team. */
  childTeamName?: string | null;
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const KIND_LABELS: Record<CalendarCellItem['kind'], string> = {
  training: 'Sesi Latihan',
  match: 'Pertandingan Resmi',
  event: 'Agenda Akademi',
};

const STATUS_LABELS: Record<string, string> = {
  scheduled: 'Terjadwal',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
};

const EVENT_CATEGORY_LABELS: Record<string, string> = {
  match: 'Pertandingan',
  tournament: 'Turnamen',
  festival: 'Festival Sepak Bola',
  coaching_clinic: 'Coaching Clinic',
  meeting: 'Rapat / Pertemuan',
  testing: 'Tes Fisik & Evaluasi',
  other: 'Agenda Lainnya',
};

export const ParentAcademyCalendarSection: React.FC<ParentAcademyCalendarSectionProps> = ({
  childTeamId,
  linkedTeamIds = [],
  childTeamName,
}) => {
  const { sessions, matches, academyEvents, teams } = useData();
  const wibNow = useMemo(() => getWibNowParts(), []);

  const [cursorYM, setCursorYM] = useState<{ year: number; month: number }>({
    year: wibNow.year,
    month: wibNow.month,
  });
  const [selectedDateIso, setSelectedDateIso] = useState<string>(wibNow.dateIso);
  const [kindFilter, setKindFilter] = useState<'all' | 'training' | 'match' | 'event'>('all');

  const linkedTeamSet = useMemo(() => {
    const set = new Set<string>(linkedTeamIds);
    if (childTeamId) set.add(childTeamId);
    return set;
  }, [linkedTeamIds, childTeamId]);

  const hasLinkedTeam = linkedTeamSet.size > 0;

  // Default to child's team when available so parents immediately see relevant schedules,
  // with an option to view all academy teams so no academy-wide agenda is ever missed.
  const [scopeMode, setScopeMode] = useState<'child' | 'all'>(hasLinkedTeam ? 'child' : 'all');

  useEffect(() => {
    if (!hasLinkedTeam && scopeMode === 'child') {
      setScopeMode('all');
    }
  }, [hasLinkedTeam, scopeMode]);

  const allAcademyItems = useMemo(() => {
    const raw = collectUnifiedCalendarItems(sessions, matches, academyEvents, 'all');
    if (kindFilter === 'all') return raw;
    return raw.filter((item) => item.kind === kindFilter);
  }, [sessions, matches, academyEvents, kindFilter]);

  const allItems = useMemo(() => {
    if (scopeMode === 'all' || !hasLinkedTeam) return allAcademyItems;
    return allAcademyItems.filter(
      (item) => item.teamId === 'all' || linkedTeamSet.has(item.teamId)
    );
  }, [allAcademyItems, scopeMode, hasLinkedTeam, linkedTeamSet]);

  const hiddenByTeamCount = useMemo(() => {
    if (scopeMode !== 'child' || !hasLinkedTeam) return 0;
    return allAcademyItems.filter(
      (item) => item.teamId !== 'all' && !linkedTeamSet.has(item.teamId)
    ).length;
  }, [allAcademyItems, scopeMode, hasLinkedTeam, linkedTeamSet]);

  const nearestOtherMonthItem = useMemo(() => {
    const monthKey = `${cursorYM.year}-${String(cursorYM.month).padStart(2, '0')}`;
    const otherMonth = allItems.filter((item) => !item.date.startsWith(monthKey));
    if (otherMonth.length === 0) return null;
    const upcoming = otherMonth.find((item) => item.date >= wibNow.dateIso && item.status !== 'cancelled');
    return upcoming || otherMonth[otherMonth.length - 1];
  }, [allItems, cursorYM, wibNow.dateIso]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, CalendarCellItem[]>();
    allItems.forEach((item) => {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    });
    return map;
  }, [allItems]);

  const monthCells = useMemo(
    () => buildMonthCalendarGrid(cursorYM.year, cursorYM.month),
    [cursorYM.year, cursorYM.month]
  );

  const monthLabel = `${MONTH_NAMES[Math.max(0, cursorYM.month - 1)] || ''} ${cursorYM.year}`;

  const monthItemCount = useMemo(() => {
    const monthKey = `${cursorYM.year}-${String(cursorYM.month).padStart(2, '0')}`;
    return allItems.filter((item) => item.date.startsWith(monthKey)).length;
  }, [allItems, cursorYM]);

  const selectedDayItems = useMemo(
    () => itemsByDate.get(selectedDateIso) || [],
    [itemsByDate, selectedDateIso]
  );

  const upcomingReminders = useMemo(() => {
    return allItems
      .filter((item) => item.date >= wibNow.dateIso && item.status !== 'cancelled')
      .slice(0, 6);
  }, [allItems, wibNow.dateIso]);

  const shiftMonth = (delta: number) => {
    setCursorYM((prev) => {
      const d = new Date(Date.UTC(prev.year, prev.month - 1 + delta, 1));
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
    });
  };

  const jumpToDate = (dateIso: string) => {
    setSelectedDateIso(dateIso);
    const parts = dateIso.split('-').map(Number);
    if (parts.length === 3 && !parts.some(Number.isNaN)) {
      setCursorYM({ year: parts[0], month: parts[1] });
    }
  };

  const getTeamDisplayName = (teamId: string) => {
    if (teamId === 'all') return 'Seluruh Akademi';
    return teams.find((t) => t.id === teamId)?.name || teamId;
  };

  return (
    <EditorialSurface className="p-4 sm:p-6 space-y-5">
      <EditorialSectionHeader
        eyebrow="Kalender Akademi"
        title="Agenda Latihan, Pertandingan & Kegiatan Akademi"
        subtitle="Otomatis tersinkronisasi setiap kali pelatih atau admin menambahkan jadwal baru di Kalender Akademi."
        action={
          <span className="text-xs font-bold text-[#1D4E89] cfa-tabular whitespace-nowrap">
            {monthItemCount} Agenda di {monthLabel}
          </span>
        }
      />

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl w-fit max-w-full">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'training', label: 'Latihan' },
              { id: 'match', label: 'Pertandingan' },
              { id: 'event', label: 'Event Akademi' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setKindFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                kindFilter === tab.id
                  ? 'bg-[#0F2744] text-white'
                  : 'text-[#475D78] hover:text-[#0F2744]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasLinkedTeam && (
            <div className="flex items-center gap-1 p-1 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl">
              <button
                type="button"
                onClick={() => setScopeMode('child')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  scopeMode === 'child'
                    ? 'bg-[#1D4E89] text-white'
                    : 'text-[#475D78] hover:text-[#0F2744]'
                }`}
              >
                {linkedTeamSet.size > 1 ? 'Tim Anak-Anak' : (childTeamName || 'Tim Ananda')}
              </button>
              <button
                type="button"
                onClick={() => setScopeMode('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  scopeMode === 'all'
                    ? 'bg-[#1D4E89] text-white'
                    : 'text-[#475D78] hover:text-[#0F2744]'
                }`}
              >
                Semua Tim
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => jumpToDate(wibNow.dateIso)}
            className="px-3.5 py-2 text-xs font-bold bg-[#EEF4FB] hover:bg-[#E1ECF9] text-[#0F2744] border border-[#C7D8EC] rounded-xl cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            Hari Ini ({formatIndonesianDate(wibNow.dateIso)})
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] font-semibold text-[#475D78]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#1D4E89]" aria-hidden="true" />
          <span>Sesi Latihan</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#F47721]" aria-hidden="true" />
          <span>Pertandingan Resmi</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E]" aria-hidden="true" />
          <span>Event & Agenda Akademi</span>
        </span>
      </div>

      {/* Helpful sync visibility notices when filters hide existing schedules */}
      {hiddenByTeamCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#EEF4FB] border border-[#C7D8EC] text-xs text-[#0F2744]">
          <span>
            Ada <strong>{hiddenByTeamCount}</strong> jadwal/agenda lain di kelompok tim berbeda yang sedang disembunyikan oleh filter{' '}
            <strong>{childTeamName || 'Tim Ananda'}</strong>.
          </span>
          <button
            type="button"
            onClick={() => setScopeMode('all')}
            className="px-3 py-1 rounded-lg bg-[#1D4E89] hover:bg-[#0F2744] text-white font-bold cursor-pointer whitespace-nowrap transition-colors"
          >
            Tampilkan Semua Tim
          </button>
        </div>
      )}

      {monthItemCount === 0 && nearestOtherMonthItem && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#FFF7F1] border border-[#F8D7BF] text-xs text-[#0F2744]">
          <span>
            Belum ada agenda pada <strong>{monthLabel}</strong>. Agenda terdekat tersedia pada{' '}
            <strong>{formatIndonesianDate(nearestOtherMonthItem.date, 'full')}</strong>.
          </span>
          <button
            type="button"
            onClick={() => jumpToDate(nearestOtherMonthItem.date)}
            className="px-3 py-1 rounded-lg bg-[#F47721] hover:bg-[#D96312] text-white font-bold cursor-pointer whitespace-nowrap transition-colors"
          >
            Lihat Tanggal Ini
          </button>
        </div>
      )}

      {/* Calendar Grid (8 cols) + Selected Date Detail & Upcoming Reminders (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 bg-[#F8FAFC] rounded-2xl border border-[#DCE4EE] p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base sm:text-lg font-extrabold text-[#0F2744] flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-[#1D4E89]" />
              <span>{monthLabel}</span>
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="p-2 rounded-xl bg-white border border-[#DCE4EE] hover:bg-[#EEF4FB] text-[#0F2744] cursor-pointer transition-colors"
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="p-2 rounded-xl bg-white border border-[#DCE4EE] hover:bg-[#EEF4FB] text-[#0F2744] cursor-pointer transition-colors"
                aria-label="Bulan berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center text-[10px] sm:text-[11px] font-bold text-[#475D78] pb-0.5">
            {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((day) => (
              <div key={day} className="truncate">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {monthCells.map((cell) => {
              const items = itemsByDate.get(cell.dateIso) || [];
              const isToday = cell.dateIso === wibNow.dateIso;
              const isSelected = cell.dateIso === selectedDateIso;

              return (
                <button
                  key={cell.dateIso}
                  type="button"
                  onClick={() => setSelectedDateIso(cell.dateIso)}
                  className={`min-h-14 sm:min-h-20 p-1.5 sm:p-2 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'bg-[#EEF4FB] border-[#1D4E89] ring-1 ring-[#1D4E89]/30'
                      : cell.inCurrentMonth
                      ? 'bg-white border-[#DCE4EE] hover:border-[#1D4E89]/60'
                      : 'bg-[#F1F5F9]/70 border-transparent text-[#A6BED8]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[11px] sm:text-xs font-extrabold cfa-tabular leading-none ${
                        isToday
                          ? 'px-1.5 py-0.5 rounded-md bg-[#F47721] text-white'
                          : cell.inCurrentMonth
                          ? 'text-[#0F2744]'
                          : 'text-[#A6BED8]'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    {items.length > 0 && (
                      <span className="hidden sm:inline text-[10px] font-bold text-[#1D4E89] cfa-tabular">
                        {items.length}
                      </span>
                    )}
                  </div>

                  {/* Mobile compact dots */}
                  {items.length > 0 && (
                    <div className="flex sm:hidden flex-wrap items-center gap-0.5 mt-1">
                      {items.slice(0, 4).map((item) => (
                        <span
                          key={`${item.kind}-${item.id}`}
                          className={`w-1.5 h-1.5 rounded-full ${
                            item.status === 'cancelled'
                              ? 'bg-[#94A3B8]'
                              : item.kind === 'match'
                              ? 'bg-[#F47721]'
                              : item.kind === 'event'
                              ? 'bg-[#0F766E]'
                              : 'bg-[#1D4E89]'
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  {/* Desktop compact titles */}
                  <div className="hidden sm:block mt-1 space-y-0.5 overflow-hidden">
                    {items.slice(0, 2).map((item) => (
                      <div
                        key={`${item.kind}-${item.id}`}
                        className={`flex items-center gap-1 text-[10px] font-semibold truncate ${
                          item.status === 'cancelled'
                            ? 'text-[#94A3B8] line-through'
                            : item.kind === 'match'
                            ? 'text-[#C2540A]'
                            : item.kind === 'event'
                            ? 'text-[#0F766E]'
                            : 'text-[#1D4E89]'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            item.status === 'cancelled'
                              ? 'bg-[#94A3B8]'
                              : item.kind === 'match'
                              ? 'bg-[#F47721]'
                              : item.kind === 'event'
                              ? 'bg-[#0F766E]'
                              : 'bg-[#1D4E89]'
                          }`}
                        />
                        <span className="truncate">{item.title.replace(/^Latihan:\s*/, '')}</span>
                      </div>
                    ))}
                    {items.length > 2 && (
                      <div className="text-[10px] text-[#475D78] cfa-tabular">
                        +{items.length - 2} lainnya
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Side: Selected Date Details & Upcoming Reminders */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl bg-[#F8FAFC] border border-[#DCE4EE] p-4 space-y-3">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#1D4E89]">
                Agenda Tanggal Dipilih
              </p>
              <h4 className="font-display text-sm sm:text-base font-extrabold text-[#0F2744] mt-0.5">
                {formatIndonesianDate(selectedDateIso, 'full')}
              </h4>
            </div>

            {selectedDayItems.length > 0 ? (
              <div className="space-y-2.5">
                {selectedDayItems.map((item) => {
                  const isCancelled = item.status === 'cancelled';
                  const isChildTeam =
                    item.teamId === 'all' || linkedTeamSet.has(item.teamId);
                  const sessionRaw = item.kind === 'training' ? (item.raw as TrainingSession) : null;
                  const matchRaw = item.kind === 'match' ? (item.raw as MatchRecord) : null;
                  const eventRaw = item.kind === 'event' ? (item.raw as AcademyEvent) : null;

                  return (
                    <div
                      key={`${item.kind}-${item.id}`}
                      className={`p-3.5 rounded-xl bg-white border space-y-2 text-xs ${
                        isCancelled
                          ? 'border-[#CBD5E1] opacity-80'
                          : item.kind === 'match'
                          ? 'border-[#F47721]/50'
                          : item.kind === 'event'
                          ? 'border-[#0F766E]/40'
                          : 'border-[#C7D8EC]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider ${
                            isCancelled
                              ? 'text-[#64748B]'
                              : item.kind === 'match'
                              ? 'text-[#C2540A]'
                              : item.kind === 'event'
                              ? 'text-[#0F766E]'
                              : 'text-[#1D4E89]'
                          }`}
                        >
                          {item.kind === 'match' ? (
                            <Trophy className="w-3 h-3 shrink-0" />
                          ) : item.kind === 'event' ? (
                            <Sparkles className="w-3 h-3 shrink-0" />
                          ) : (
                            <ClipboardList className="w-3 h-3 shrink-0" />
                          )}
                          <span>
                            {eventRaw?.category
                              ? EVENT_CATEGORY_LABELS[eventRaw.category] || KIND_LABELS.event
                              : KIND_LABELS[item.kind]}
                          </span>
                        </span>
                        <span
                          className={`text-[10px] font-bold shrink-0 ${
                            isChildTeam ? 'text-[#0F2744]' : 'text-[#64748B]'
                          }`}
                        >
                          {getTeamDisplayName(item.teamId)}
                        </span>
                      </div>

                      <div className="font-display font-extrabold text-[#0F2744] text-sm leading-snug">
                        {item.title}
                      </div>

                      <div className="space-y-1 text-[11px] text-[#475D78] cfa-tabular">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#1D4E89] shrink-0" />
                          <span>{item.time}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#1D4E89] shrink-0" />
                          <span>{item.location}</span>
                        </div>
                        {sessionRaw?.coachName && (
                          <div className="flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-[#1D4E89] shrink-0" />
                            <span>Pelatih: {sessionRaw.coachName}</span>
                          </div>
                        )}
                      </div>

                      {sessionRaw?.objective && (
                        <p className="text-[11px] text-[#334E68] bg-[#F5F7FA] px-2.5 py-1.5 rounded-lg border border-[#DCE4EE]">
                          Fokus: {sessionRaw.objective}
                        </p>
                      )}

                      {sessionRaw?.equipment && (
                        <p className="text-[11px] text-[#334E68] bg-[#EEF4FB] px-2.5 py-1.5 rounded-lg border border-[#C7D8EC]">
                          Perlengkapan: <strong>{sessionRaw.equipment}</strong>
                        </p>
                      )}

                      {matchRaw?.status === 'completed' &&
                        matchRaw.homeScore !== undefined &&
                        matchRaw.awayScore !== undefined && (
                          <div className="text-[11px] font-bold text-[#0F2744] bg-[#FFF7F1] px-2.5 py-1.5 rounded-lg border border-[#F8D7BF] cfa-tabular">
                            Skor Akhir: {matchRaw.homeScore} – {matchRaw.awayScore}
                          </div>
                        )}

                      {eventRaw?.resultSummary && (
                        <p className="text-[11px] text-[#0F2744] bg-[#F0FDFA] px-2.5 py-1.5 rounded-lg border border-[#99F6E4]">
                          Ringkasan: {eventRaw.resultSummary}
                        </p>
                      )}

                      <div className="pt-1.5 border-t border-[#EEF2F7] flex items-center justify-between text-[11px] text-[#64748B]">
                        <span>
                          Status:{' '}
                          <strong
                            className={
                              isCancelled ? 'text-rose-700' : 'text-[#0F2744]'
                            }
                          >
                            {STATUS_LABELS[item.status] || item.status}
                          </strong>
                        </span>
                        {matchRaw?.format && (
                          <span className="font-mono font-bold text-[#1D4E89]">
                            {matchRaw.format}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-5 rounded-xl bg-white border border-dashed border-[#DCE4EE] text-center text-xs text-[#64748B]">
                Tidak ada agenda latihan, pertandingan, atau event akademi pada tanggal ini.
              </div>
            )}
          </div>

          {/* Upcoming Agenda List */}
          <div className="rounded-2xl bg-white border border-[#DCE4EE] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-[#F47721] shrink-0" />
                <span>Agenda Mendatang</span>
              </h4>
              <span className="text-[11px] font-bold text-[#1D4E89] cfa-tabular">
                {upcomingReminders.length} terdekat
              </span>
            </div>

            {upcomingReminders.length > 0 ? (
              <div className="divide-y divide-[#EEF2F7]">
                {upcomingReminders.map((rem) => {
                  const isToday = rem.date === wibNow.dateIso;
                  return (
                    <button
                      key={`${rem.kind}-${rem.id}`}
                      type="button"
                      onClick={() => jumpToDate(rem.date)}
                      className="w-full py-2.5 px-1.5 rounded-lg text-left hover:bg-[#F5F7FA] transition-colors cursor-pointer flex items-start justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              rem.kind === 'match'
                                ? 'bg-[#F47721]'
                                : rem.kind === 'event'
                                ? 'bg-[#0F766E]'
                                : 'bg-[#1D4E89]'
                            }`}
                          />
                          <span className="font-bold text-[#0F2744] truncate">{rem.title}</span>
                        </div>
                        <div className="text-[11px] text-[#475D78] truncate pl-3.5 mt-0.5">
                          {isToday ? 'Hari Ini' : formatIndonesianDate(rem.date)} · {rem.time} ·{' '}
                          {rem.location}
                        </div>
                      </div>
                      <Calendar className="w-3.5 h-3.5 text-[#1D4E89] shrink-0 mt-0.5" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#64748B]">
                Belum ada agenda terjadwal mulai hari ini ke depan.
              </p>
            )}
          </div>
        </div>
      </div>
    </EditorialSurface>
  );
};
