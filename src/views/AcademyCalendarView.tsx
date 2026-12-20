import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Bell,
  ArrowRight,
  Trophy,
  ClipboardList,
  Calendar,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useData } from '../context/DataContext.tsx';
import { NavTab } from '../components/navigation/Sidebar.tsx';
import {
  buildMonthCalendarGrid,
  CalendarCellItem,
  collectUnifiedCalendarItems,
  getWibNowParts,
} from '../utils/academyAnalytics.ts';
import { formatIndonesianDate } from '../utils/formatters.ts';

interface AcademyCalendarViewProps {
  onNavigate: (tab: NavTab) => void;
}

export const AcademyCalendarView: React.FC<AcademyCalendarViewProps> = ({ onNavigate }) => {
  const { isAdmin, isCoach, currentUser } = useAuth();
  const { sessions, matches, academyEvents, teams, selectedTeamId } = useData();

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

  const wibNow = useMemo(() => getWibNowParts(), []);
  const [cursorYM, setCursorYM] = useState<{ year: number; month: number }>({
    year: wibNow.year,
    month: wibNow.month,
  });
  const [selectedDateIso, setSelectedDateIso] = useState<string>(wibNow.dateIso);
  const [teamFilter, setTeamFilter] = useState<string>(coachScopedTeamId || selectedTeamId || 'all');
  const [kindFilter, setKindFilter] = useState<'all' | 'training' | 'match' | 'event'>('all');

  const allItems = useMemo(() => {
    const scope = coachScopedTeamId || teamFilter;
    const raw = collectUnifiedCalendarItems(sessions, matches, academyEvents, scope);
    if (kindFilter === 'all') return raw;
    return raw.filter((item) => item.kind === kindFilter);
  }, [sessions, matches, academyEvents, coachScopedTeamId, teamFilter, kindFilter]);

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

  const monthLabel = useMemo(() => {
    const names = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
    ];
    return `${names[Math.max(0, cursorYM.month - 1)] || ''} ${cursorYM.year}`;
  }, [cursorYM]);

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

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl">
            {(
              [
                { id: 'all', label: 'Semua Agenda' },
                { id: 'training', label: 'Latihan' },
                { id: 'match', label: 'Pertandingan' },
                { id: 'event', label: 'Event Akademi' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setKindFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  kindFilter === f.id
                    ? 'bg-[#0F2744] text-white'
                    : 'text-[#475D78] hover:text-[#0F2744]'
                }`}
              >
                {f.label}
              </button>
            ))}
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

          <button
            type="button"
            onClick={() => {
              setCursorYM({ year: wibNow.year, month: wibNow.month });
              setSelectedDateIso(wibNow.dateIso);
            }}
            className="px-3.5 py-2 text-xs font-bold bg-[#EEF4FB] hover:bg-[#E1ECF9] text-[#0F2744] rounded-xl cursor-pointer whitespace-nowrap shrink-0"
          >
            Hari Ini ({formatIndonesianDate(wibNow.dateIso)})
          </button>
        </div>
      </div>

      {/* Main Grid: Calendar (8 cols) + Details & Reminders (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#DCE4EE] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0F2744] flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-[#1D4E89]" />
              <span>{monthLabel}</span>
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="p-2 rounded-xl border border-[#DCE4EE] hover:bg-[#F5F7FA] text-[#0F2744] cursor-pointer"
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="p-2 rounded-xl border border-[#DCE4EE] hover:bg-[#F5F7FA] text-[#0F2744] cursor-pointer"
                aria-label="Bulan berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-[#475D78] pb-1">
            {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'].map((day) => (
              <div key={day} className="truncate">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {monthCells.map((cell) => {
              const items = itemsByDate.get(cell.dateIso) || [];
              const isToday = cell.dateIso === wibNow.dateIso;
              const isSelected = cell.dateIso === selectedDateIso;

              return (
                <button
                  key={cell.dateIso}
                  type="button"
                  onClick={() => setSelectedDateIso(cell.dateIso)}
                  className={`min-h-20 sm:min-h-24 p-2 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'bg-[#EEF4FB] border-[#1D4E89]'
                      : cell.inCurrentMonth
                      ? 'bg-white border-[#DCE4EE] hover:border-[#1D4E89]/60'
                      : 'bg-[#F5F7FA] border-transparent text-[#A6BED8]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs font-extrabold cfa-tabular ${
                        isToday
                          ? 'px-1.5 py-0.5 rounded-md bg-[#1D4E89] text-white'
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

                  <div className="mt-1 space-y-0.5 overflow-hidden">
                    {items.slice(0, 2).map((item) => (
                      <div
                        key={item.id}
                        className={`text-[10px] font-semibold truncate ${
                          item.kind === 'match'
                            ? 'text-[#1D4E89]'
                            : item.kind === 'event'
                            ? 'text-[#0F2744]'
                            : 'text-[#1D4E89]'
                        }`}
                      >
                        {item.title.replace(/^Latihan:\s*/, '')}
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

        {/* Right Panel: Selected Date Details + Reminders */}
        <div className="lg:col-span-4 space-y-5">
          {/* Selected Date Card */}
          <div className="bg-white rounded-2xl border border-[#DCE4EE] p-5 space-y-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                Detail Kegiatan Tanggal Dipilih
              </p>
              <h3 className="font-display text-base font-extrabold text-[#0F2744] mt-0.5">
                {formatIndonesianDate(selectedDateIso, 'full')}
              </h3>
            </div>

            {selectedDayItems.length > 0 ? (
              <div className="space-y-3">
                {selectedDayItems.map((item) => {
                  const teamName =
                    item.teamId === 'all'
                      ? 'Seluruh Akademi'
                      : teams.find((t) => t.id === item.teamId)?.name || item.teamId;
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span
                          className={
                            item.kind === 'match'
                              ? 'text-[#1D4E89]'
                              : item.kind === 'event'
                              ? 'text-[#0F2744]'
                              : 'text-[#1D4E89]'
                          }
                        >
                          {item.kind === 'match'
                            ? 'Pertandingan Resmi'
                            : item.kind === 'event'
                            ? 'Agenda Akademi'
                            : 'Sesi Latihan'}
                        </span>
                        <span className="text-[#475D78] cfa-tabular">{teamName}</span>
                      </div>

                      <div className="font-bold text-[#0F2744] text-sm leading-snug">
                        {item.title}
                      </div>

                      <div className="space-y-1 text-[11px] text-[#475D78] cfa-tabular">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#1D4E89]" />
                          <span>{item.time}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#1D4E89]" />
                          <span>{item.location}</span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#DCE4EE] flex items-center justify-between">
                        <span className="text-[11px] text-[#475D78]">
                          Status: <strong className="text-[#0F2744]">{item.status}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate(item.kind === 'training' ? 'sessions' : 'events')
                          }
                          className="text-[11px] font-bold text-[#1D4E89] hover:text-[#0F2744] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Detail Modul</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 rounded-xl bg-[#F5F7FA] border border-dashed border-[#DCE4EE] text-center text-xs text-[#475D78]">
                Tidak ada jadwal latihan, pertandingan, atau event pada tanggal ini.
              </div>
            )}

            <div className="pt-2 border-t border-[#DCE4EE] grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onNavigate('sessions')}
                className="px-3 py-2 rounded-xl bg-[#0F2744] hover:bg-[#163C6B] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Jadwal Latihan</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="px-3 py-2 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>Event & Match</span>
              </button>
            </div>
          </div>

          {/* Upcoming Reminders Card */}
          <div className="bg-white rounded-2xl border border-[#DCE4EE] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#1D4E89]" />
                <span>Pengingat Kegiatan Mendatang</span>
              </h3>
              <span className="text-xs font-bold text-[#1D4E89] cfa-tabular">
                {upcomingReminders.length} Agenda
              </span>
            </div>

            {upcomingReminders.length > 0 ? (
              <div className="divide-y divide-[#DCE4EE]">
                {upcomingReminders.map((rem) => (
                  <button
                    key={`${rem.kind}-${rem.id}`}
                    type="button"
                    onClick={() => setSelectedDateIso(rem.date)}
                    className="w-full py-2.5 text-left hover:bg-[#F5F7FA] transition-colors cursor-pointer flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#0F2744] truncate">{rem.title}</div>
                      <div className="text-[11px] text-[#475D78] truncate">
                        {formatIndonesianDate(rem.date)} · {rem.time} · {rem.location}
                      </div>
                    </div>
                    <Calendar className="w-3.5 h-3.5 text-[#1D4E89] shrink-0 mt-0.5" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#475D78]">
                Belum ada kegiatan terjadwal mulai hari ini ke depan.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
