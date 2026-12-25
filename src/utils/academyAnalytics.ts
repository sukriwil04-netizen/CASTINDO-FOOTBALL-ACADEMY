import {
  AcademyEvent,
  AttendanceRecord,
  CoachAttendanceRecord,
  MatchRecord,
  Player,
  PlayerCategory,
  Team,
  TrainingSession,
} from '../types/database.ts';
import {
  getCategoryFromId,
  getExplicitPlayerCategory,
  getPlayerCategoryId,
  isValidPlayerCategory,
  resolveSessionCategory,
} from './playerCategories.ts';

function resolveScopeCategory(scope?: string | null): PlayerCategory | null {
  const trimmed = (scope || '').trim();
  if (!trimmed || trimmed === 'all' || trimmed === 'ALL') return null;
  const fromId = getCategoryFromId(trimmed);
  if (fromId && fromId !== 'ALL') return fromId;
  if (isValidPlayerCategory(trimmed)) return trimmed;
  return null;
}

export function isAcademyWideScope(scope?: string | null): boolean {
  const trimmed = (scope || '').trim();
  return !trimmed || trimmed === 'all' || trimmed === 'ALL';
}

export function matchesSessionScope(
  session: Pick<TrainingSession, 'teamId' | 'playerCategory' | 'playerCategoryId'>,
  scope: string,
  options?: { includeAll?: boolean }
): boolean {
  if (isAcademyWideScope(scope)) return true;
  const includeAll = options?.includeAll !== false;
  const scopeCategory = resolveScopeCategory(scope);
  if (scopeCategory) {
    const resolved = resolveSessionCategory(session);
    if (resolved) {
      if (resolved.category === 'ALL') return includeAll;
      return resolved.category === scopeCategory;
    }
    if (includeAll && session.teamId === 'all') return true;
    return session.teamId === getPlayerCategoryId(scopeCategory) || session.teamId === scopeCategory;
  }
  return (includeAll && session.teamId === 'all') || session.teamId === scope;
}

export function matchesPlayerScope(
  player: Pick<Player, 'teamId' | 'playerCategory'>,
  scope: string
): boolean {
  if (isAcademyWideScope(scope)) return true;
  const scopeCategory = resolveScopeCategory(scope);
  if (scopeCategory) {
    return getExplicitPlayerCategory(player) === scopeCategory;
  }
  return player.teamId === scope;
}

function matchesTeamOrCategoryItemScope(teamId: string | undefined, scope: string): boolean {
  if (isAcademyWideScope(scope)) return true;
  const safeTeamId = (teamId || '').trim();
  if (!safeTeamId || safeTeamId === 'all' || safeTeamId === 'ALL') return true;
  const scopeCategory = resolveScopeCategory(scope);
  if (scopeCategory) {
    return safeTeamId === getPlayerCategoryId(scopeCategory) || safeTeamId === scopeCategory;
  }
  return safeTeamId === scope;
}

export interface WibDateTimeParts {
  dateIso: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  year: number;
  month: number; // 1..12
  day: number;
  hour: number;
  hhmm: string; // HH:mm
  timeStr: string; // HH:mm:ss
  dateLabel: string; // Senin, 14 Desember 2026
  greeting: string;
}

export function normalizeDateIso(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const datePart = trimmed.split(/[T\s]/)[0] || '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return datePart;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return getWibNowParts(parsed).dateIso;
  }
  return datePart;
}

export function getWibNowParts(now: Date = new Date()): WibDateTimeParts {
  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const dateParts = dateFmt.formatToParts(now);
  const yearStr = dateParts.find((p) => p.type === 'year')?.value || '2026';
  const monthStr = dateParts.find((p) => p.type === 'month')?.value || '01';
  const dayStr = dateParts.find((p) => p.type === 'day')?.value || '01';
  const dateIso = `${yearStr}-${monthStr}-${dayStr}`;

  const timeFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const timeParts = timeFmt.formatToParts(now);
  const hourStr = timeParts.find((p) => p.type === 'hour')?.value || '00';
  const minStr = timeParts.find((p) => p.type === 'minute')?.value || '00';
  const secStr = timeParts.find((p) => p.type === 'second')?.value || '00';
  const safeHourStr = hourStr === '24' ? '00' : hourStr;
  const hourNum = Number(safeHourStr) || 0;

  const labelFmt = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const greeting =
    hourNum < 11
      ? 'Selamat Pagi'
      : hourNum < 15
      ? 'Selamat Siang'
      : hourNum < 18
      ? 'Selamat Sore'
      : 'Selamat Malam';

  return {
    dateIso,
    monthKey: `${yearStr}-${monthStr}`,
    year: Number(yearStr) || now.getFullYear(),
    month: Number(monthStr) || 1,
    day: Number(dayStr) || 1,
    hour: hourNum,
    hhmm: `${safeHourStr}:${minStr}`,
    timeStr: `${safeHourStr}:${minStr}:${secStr}`,
    dateLabel: labelFmt.format(now),
    greeting,
  };
}

export function calculateMonthlySessionProgress(
  sessions: TrainingSession[],
  teams: Team[],
  selectedTeamId: string,
  monthKey: string
) {
  const scopeCategory = resolveScopeCategory(selectedTeamId);
  const scopedTeams = scopeCategory
    ? []
    : (teams || []).filter(
        (t) => t.active !== false && (isAcademyWideScope(selectedTeamId) || t.id === selectedTeamId)
      );
  const monthlyTarget = scopeCategory
    ? 12
    : scopedTeams.length > 0
    ? scopedTeams.reduce((sum, t) => sum + (Number(t.weeklySessionsCount) || 3) * 4, 0)
    : 12;

  const monthSessions = (sessions || []).filter((s) => {
    const iso = normalizeDateIso(s?.date);
    if (!s || !iso) return false;
    if (!iso.startsWith(monthKey)) return false;
    return matchesSessionScope(s, selectedTeamId, { includeAll: true });
  });

  const completedCount = monthSessions.filter((s) => s.status === 'completed').length;
  const scheduledCount = monthSessions.filter((s) => s.status === 'scheduled').length;
  const cancelledCount = monthSessions.filter((s) => s.status === 'cancelled').length;
  const completionPct =
    monthlyTarget > 0 ? Math.min(100, Math.round((completedCount / monthlyTarget) * 100)) : 0;

  return {
    completedCount,
    scheduledCount,
    cancelledCount,
    totalPlannedInMonth: completedCount + scheduledCount,
    monthlyTarget,
    completionPct,
  };
}

export function calculatePlayerAttendanceSummary(
  sessions: TrainingSession[],
  attendanceRecords: AttendanceRecord[],
  players: Player[],
  selectedTeamId: string,
  monthKey?: string
) {
  const scopeCategory = resolveScopeCategory(selectedTeamId);
  const playerIds = new Set(
    (players || [])
      .filter((p) => p && p.status === 'active' && matchesPlayerScope(p, selectedTeamId))
      .map((p) => p.id)
  );

  const scopedSessionIds = new Set(
    (sessions || [])
      .filter((s) => {
        if (!s || s.status === 'cancelled') return false;
        if (!matchesSessionScope(s, selectedTeamId, { includeAll: Boolean(scopeCategory) })) {
          return false;
        }
        if (monthKey && !(s.date || '').startsWith(monthKey)) return false;
        return true;
      })
      .map((s) => s.id)
  );

  const relevant = (attendanceRecords || []).filter(
    (r) => r && playerIds.has(r.playerId) && scopedSessionIds.has(r.sessionId)
  );

  let present = 0;
  let late = 0;
  let excused = 0;
  let sick = 0;
  let absent = 0;

  relevant.forEach((r) => {
    if (r.status === 'present') present++;
    else if (r.status === 'late') late++;
    else if (r.status === 'excused') excused++;
    else if (r.status === 'sick') sick++;
    else if (r.status === 'absent') absent++;
  });

  const totalRecords = relevant.length;
  const attendanceRate =
    totalRecords > 0 ? Math.round(((present + late) / totalRecords) * 100) : 0;

  return {
    present,
    late,
    excused,
    sick,
    absent,
    lateCount: late,
    absentCount: absent,
    totalRecords,
    attendanceRate,
  };
}

export function calculateCoachAttendanceSummary(
  coachAttendances: CoachAttendanceRecord[],
  options?: { monthKey?: string; dateIso?: string; teamId?: string }
) {
  const filtered = (coachAttendances || []).filter((r) => {
    if (!r) return false;
    if (options?.monthKey && !(r.date || '').startsWith(options.monthKey)) return false;
    if (options?.dateIso && r.date !== options.dateIso) return false;
    if (options?.teamId && options.teamId !== 'all' && r.teamId && r.teamId !== 'all' && r.teamId !== options.teamId) {
      return false;
    }
    return true;
  });

  let present = 0;
  let late = 0;
  let excused = 0;
  let absent = 0;

  filtered.forEach((r) => {
    if (r.status === 'present') present++;
    else if (r.status === 'late') late++;
    else if (r.status === 'excused') excused++;
    else if (r.status === 'absent') absent++;
  });

  const total = filtered.length;
  const attendanceRate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;

  return {
    present,
    late,
    excused,
    absent,
    total,
    attendanceRate,
  };
}

export interface CalendarCellItem {
  id: string;
  kind: 'training' | 'match' | 'event';
  title: string;
  date: string;
  time: string;
  location: string;
  teamId: string;
  status: string;
  raw: TrainingSession | MatchRecord | AcademyEvent;
}

export function collectUnifiedCalendarItems(
  sessions: TrainingSession[],
  matches: MatchRecord[],
  academyEvents: AcademyEvent[],
  teamFilter = 'all'
): CalendarCellItem[] {
  const items: CalendarCellItem[] = [];

  (sessions || []).forEach((s) => {
    const iso = normalizeDateIso(s?.date);
    if (!s || !iso) return;
    if (!matchesSessionScope(s, teamFilter, { includeAll: true })) return;
    items.push({
      id: s.id,
      kind: 'training',
      title: `Latihan: ${s.focus}`,
      date: iso,
      time: s.time || '16:00 WIB',
      location: s.location || 'Lapangan Utama Castindo',
      teamId: s.teamId || 'all',
      status: s.status,
      raw: s,
    });
  });

  (matches || []).forEach((m) => {
    const iso = normalizeDateIso(m?.date);
    if (!m || !iso) return;
    if (!matchesTeamOrCategoryItemScope(m.teamId, teamFilter)) return;
    items.push({
      id: m.id,
      kind: 'match',
      title: `Match vs ${m.opponentName}`,
      date: iso,
      time: m.time || '08:30 WIB',
      location: m.venue || 'Lapangan Castindo',
      teamId: m.teamId || 'all',
      status: m.status,
      raw: m,
    });
  });

  (academyEvents || []).forEach((ev) => {
    const iso = normalizeDateIso(ev?.date);
    if (!ev || !iso) return;
    if (!matchesTeamOrCategoryItemScope(ev.teamId, teamFilter)) return;
    items.push({
      id: ev.id,
      kind: 'event',
      title: ev.title,
      date: iso,
      time: ev.time || '08:00 WIB',
      location: ev.location || 'Akademi Castindo',
      teamId: ev.teamId || 'all',
      status: ev.status,
      raw: ev,
    });
  });

  return items.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}

export interface CalendarGridCell {
  dateIso: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

export function buildMonthCalendarGrid(year: number, month1To12: number): CalendarGridCell[] {
  const firstDay = new Date(Date.UTC(year, month1To12 - 1, 1));
  const jsWeekday = firstDay.getUTCDay(); // 0=Sun..6=Sat
  const mondayOffset = (jsWeekday + 6) % 7; // Mon=0..Sun=6
  const start = new Date(firstDay);
  start.setUTCDate(start.getUTCDate() - mondayOffset);

  const cells: CalendarGridCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    cells.push({
      dateIso: `${y}-${m}-${day}`,
      dayNumber: d.getUTCDate(),
      inCurrentMonth: d.getUTCMonth() + 1 === month1To12,
    });
  }
  return cells;
}

export function buildWeeklyCalendarDays(anchorDateIso: string): Array<{
  dateIso: string;
  dayNumber: number;
  weekdayShort: string;
}> {
  const parts = anchorDateIso.split('-').map(Number);
  const anchor =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
      : new Date();
  const mondayOffset = (anchor.getUTCDay() + 6) % 7;
  const monday = new Date(anchor);
  monday.setUTCDate(anchor.getUTCDate() - mondayOffset);

  const names = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  return names.map((weekdayShort, idx) => {
    const d = new Date(monday);
    d.setUTCDate(monday.getUTCDate() + idx);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return {
      dateIso: `${y}-${m}-${day}`,
      dayNumber: d.getUTCDate(),
      weekdayShort,
    };
  });
}

export function buildMonthlyPlayerRecap(
  sessions: TrainingSession[],
  attendanceRecords: AttendanceRecord[],
  players: Player[],
  monthKey: string,
  teamIdFilter: string
) {
  const scopedPlayers = (players || []).filter(
    (p) => p && p.status === 'active' && matchesPlayerScope(p, teamIdFilter)
  );
  const monthSessionIds = new Set(
    (sessions || [])
      .filter(
        (s) =>
          s &&
          s.status !== 'cancelled' &&
          normalizeDateIso(s.date).startsWith(monthKey) &&
          matchesSessionScope(s, teamIdFilter, { includeAll: true })
      )
      .map((s) => s.id)
  );

  return scopedPlayers
    .map((p) => {
      const recs = (attendanceRecords || []).filter(
        (r) => r.playerId === p.id && monthSessionIds.has(r.sessionId)
      );
      let present = 0;
      let late = 0;
      let excused = 0;
      let sick = 0;
      let absent = 0;
      let totalMinutes = 0;

      recs.forEach((r) => {
        totalMinutes += Number(r.actualMinutes) || 0;
        if (r.status === 'present') present++;
        else if (r.status === 'late') late++;
        else if (r.status === 'excused') excused++;
        else if (r.status === 'sick') sick++;
        else if (r.status === 'absent') absent++;
      });

      const total = recs.length;
      const percentage = total > 0 ? Math.round(((present + late) / total) * 100) : 0;

      return {
        player: p,
        present,
        late,
        excused,
        sick,
        absent,
        total,
        totalMinutes,
        percentage,
      };
    })
    .sort((a, b) => b.percentage - a.percentage || a.player.fullName.localeCompare(b.player.fullName));
}

export function parseSessionTimeRangeMinutes(
  timeStr?: string | null
): { startMinutes: number; endMinutes: number } | null {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const matches = Array.from(timeStr.matchAll(/(\d{1,2})[:.](\d{2})/g));
  if (matches.length === 0) return null;

  const toMinutes = (m: RegExpMatchArray) => {
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
      return null;
    }
    return h * 60 + min;
  };

  const startMinutes = toMinutes(matches[0]);
  if (startMinutes === null) return null;
  const endMinutes = matches.length > 1 ? toMinutes(matches[1]) ?? startMinutes : startMinutes;
  return { startMinutes, endMinutes };
}

export function isSessionEligibleForParentRpe(
  session: Pick<TrainingSession, 'date' | 'time' | 'status'>,
  now: Date = new Date()
): { eligible: boolean; reason?: string; availableAtLabel?: string } {
  if (!session) {
    return { eligible: false, reason: 'Sesi tidak ditemukan.' };
  }
  if (session.status === 'cancelled') {
    return { eligible: false, reason: 'Sesi latihan dibatalkan.' };
  }
  if (session.status === 'completed') {
    return { eligible: true };
  }

  const wib = getWibNowParts(now);
  const sessionIso = normalizeDateIso(session.date);
  if (!sessionIso) {
    return { eligible: false, reason: 'Tanggal sesi belum valid.' };
  }
  if (sessionIso < wib.dateIso) {
    return { eligible: true };
  }
  if (sessionIso > wib.dateIso) {
    return { eligible: false, reason: 'Sesi latihan belum berlangsung.' };
  }

  // Same day (WIB): require current time >= end time (or start time if single timestamp)
  const range = parseSessionTimeRangeMinutes(session.time);
  const [curH, curM] = wib.hhmm.split(':').map(Number);
  const currentMinutes = (curH || 0) * 60 + (curM || 0);
  if (!range) {
    return {
      eligible: false,
      reason: 'Menunggu sesi ditandai selesai oleh pelatih.',
    };
  }
  if (currentMinutes >= range.endMinutes) {
    return { eligible: true };
  }
  const endH = String(Math.floor(range.endMinutes / 60)).padStart(2, '0');
  const endM = String(range.endMinutes % 60).padStart(2, '0');
  return {
    eligible: false,
    availableAtLabel: `${endH}:${endM} WIB`,
    reason: `Tersedia setelah sesi selesai (${endH}:${endM} WIB).`,
  };
}

export function getWeekStartIso(dateIso: string): string {
  const clean = normalizeDateIso(dateIso);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return clean;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const mondayOffset = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - mondayOffset);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatWeekLabelId(weekStartIso: string): string {
  const clean = normalizeDateIso(weekStartIso);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return weekStartIso;
  const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const start = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  const sDay = start.getUTCDate();
  const sMonth = shortMonths[start.getUTCMonth()] || '';
  const eDay = end.getUTCDate();
  const eMonth = shortMonths[end.getUTCMonth()] || '';
  return start.getUTCMonth() === end.getUTCMonth()
    ? `${sDay}–${eDay} ${sMonth}`
    : `${sDay} ${sMonth}–${eDay} ${eMonth}`;
}

