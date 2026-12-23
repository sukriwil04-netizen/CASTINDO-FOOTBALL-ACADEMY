import type {
  AttendanceRecord,
  CoachBoard,
  CoachLogbook,
  CoachLogbookActivityType,
  CoachLogbookStatus,
  Team,
  TrainingLoadRecord,
  TrainingSession,
} from '../types/database.ts';
import { resolveTeamLabel } from './coachBoardSessionLink.ts';

export const COACH_LOGBOOK_STATUSES: CoachLogbookStatus[] = [
  'Belum diisi',
  'Draft',
  'Menunggu evaluasi',
  'Lengkap',
  'Perlu revisi',
];

export const COACH_LOGBOOK_ACTIVITY_TYPES: CoachLogbookActivityType[] = [
  'Sesi Latihan',
  'Pertandingan',
  'Recovery',
  'Tactical Review',
  'Evaluasi Individu',
];

export interface SessionMetricsForLogbook {
  presentCount: number;
  lateCount: number;
  excusedCount: number;
  sickCount: number;
  absentCount: number;
  totalCount: number;
  rpeCount: number;
  avgRpe: number | null;
  avgLoad: number | null;
}

/**
 * Computes attendance and RPE load summaries directly from live session records
 * without duplicating individual attendance or RPE documents inside CoachLogbook.
 */
export function computeSessionMetricsForLogbook(
  sessionId: string | undefined,
  attendanceRecords: AttendanceRecord[],
  trainingLoadRecords: TrainingLoadRecord[]
): SessionMetricsForLogbook {
  const sid = (sessionId || '').trim();
  if (!sid) {
    return {
      presentCount: 0,
      lateCount: 0,
      excusedCount: 0,
      sickCount: 0,
      absentCount: 0,
      totalCount: 0,
      rpeCount: 0,
      avgRpe: null,
      avgLoad: null,
    };
  }

  const sessionAtt = attendanceRecords.filter((r) => r.sessionId === sid);
  let presentCount = 0;
  let lateCount = 0;
  let excusedCount = 0;
  let sickCount = 0;
  let absentCount = 0;

  for (const r of sessionAtt) {
    if (r.status === 'present') presentCount += 1;
    else if (r.status === 'late') lateCount += 1;
    else if (r.status === 'excused') excusedCount += 1;
    else if (r.status === 'sick') sickCount += 1;
    else if (r.status === 'absent') absentCount += 1;
  }

  const sessionLoad = trainingLoadRecords.filter((r) => r.sessionId === sid && Number.isFinite(r.rpe));
  const rpeCount = sessionLoad.length;
  const avgRpe =
    rpeCount > 0
      ? Number((sessionLoad.reduce((sum, r) => sum + Number(r.rpe || 0), 0) / rpeCount).toFixed(1))
      : null;
  const avgLoad =
    rpeCount > 0
      ? Math.round(
          sessionLoad.reduce((sum, r) => sum + Number(r.trainingLoad || 0), 0) / rpeCount
        )
      : null;

  return {
    presentCount,
    lateCount,
    excusedCount,
    sickCount,
    absentCount,
    totalCount: sessionAtt.length,
    rpeCount,
    avgRpe,
    avgLoad,
  };
}

/**
 * Builds a read-only planned summary reference string from a linked TrainingSession
 * and its attached Coach Boards. Never copied automatically into realizationSummary.
 */
export function buildPlannedSummaryReference(
  session: TrainingSession | null,
  linkedBoards: CoachBoard[]
): string {
  const parts: string[] = [];
  if (session) {
    parts.push(`Fokus: ${session.focus} (${session.plannedDurationMinutes} menit)`);
    if (session.objective?.trim()) parts.push(`Tujuan: ${session.objective.trim()}`);
    if (session.drillDescription?.trim()) parts.push(`Drill: ${session.drillDescription.trim()}`);
    if (session.location?.trim()) parts.push(`Lokasi: ${session.location.trim()}`);
  }
  if (linkedBoards.length > 0) {
    const boardTitles = linkedBoards.map((b) => `${b.title} (${b.category})`).join('; ');
    parts.push(`Coach Board Terhubung: ${boardTitles}`);
  }
  return parts.join('\n').slice(0, 1950);
}

export interface LogbookValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates that a CoachLogbook is ready for submission ('Menunggu evaluasi').
 * Strictly enforces manual realization confirmation by the coach.
 */
export function validateLogbookForSubmission(
  draft: Partial<CoachLogbook>
): LogbookValidationResult {
  const errors: string[] = [];

  if (!(draft.date || '').match(/^\d{4}-\d{2}-\d{2}$/)) {
    errors.push('Tanggal pelaksanaan wajib diisi (format YYYY-MM-DD).');
  }
  if (!(draft.trainingTopic || '').trim()) {
    errors.push('Topik / materi latihan wajib diisi.');
  }
  if (!(draft.trainingObjective || '').trim()) {
    errors.push('Tujuan latihan wajib diisi.');
  }
  if (!Number.isFinite(Number(draft.actualDurationMinutes)) || Number(draft.actualDurationMinutes) <= 0) {
    errors.push('Durasi aktual (menit) harus lebih dari 0.');
  }
  if (!(draft.realizationSummary || '').trim()) {
    errors.push('Ringkasan realisasi aktual di lapangan wajib diisi manual oleh pelatih.');
  }
  if (draft.realizationConfirmed !== true) {
    errors.push(
      'Centang konfirmasi manual bahwa realisasi latihan benar-benar terjadi di lapangan.'
    );
  }
  if (!(draft.evaluationNotes || '').trim()) {
    errors.push('Evaluasi jalannya sesi wajib diisi.');
  }
  if (!(draft.recommendations || '').trim()) {
    errors.push('Rekomendasi tindak lanjut sesi berikutnya wajib diisi.');
  }

  return { valid: errors.length === 0, errors };
}

export interface LogbookDashboardStats {
  totalLogbooks: number;
  draftCount: number;
  pendingReviewCount: number;
  completeCount: number;
  revisionCount: number;
  missingSessionCount: number;
  sessionsWithoutLogbook: TrainingSession[];
}

export function computeLogbookDashboardStats(
  logbooks: CoachLogbook[],
  sessions: TrainingSession[],
  options?: { coachId?: string | null }
): LogbookDashboardStats {
  const targetCoachId = options?.coachId?.trim();
  const scopedLogbooks = targetCoachId
    ? logbooks.filter((lb) => lb.coachId === targetCoachId)
    : logbooks;

  const loggedSessionIds = new Set(
    scopedLogbooks.map((lb) => (lb.sessionId || '').trim()).filter(Boolean)
  );

  const sessionsWithoutLogbook = sessions.filter(
    (s) => s.status !== 'cancelled' && !loggedSessionIds.has(s.id)
  );

  return {
    totalLogbooks: scopedLogbooks.length,
    draftCount: scopedLogbooks.filter(
      (lb) => lb.status === 'Draft' || lb.status === 'Belum diisi'
    ).length,
    pendingReviewCount: scopedLogbooks.filter((lb) => lb.status === 'Menunggu evaluasi').length,
    completeCount: scopedLogbooks.filter((lb) => lb.status === 'Lengkap').length,
    revisionCount: scopedLogbooks.filter((lb) => lb.status === 'Perlu revisi').length,
    missingSessionCount: sessionsWithoutLogbook.length,
    sessionsWithoutLogbook,
  };
}

export interface LogbookFilterCriteria {
  query?: string;
  status?: CoachLogbookStatus | 'all';
  teamId?: string;
  coachId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export function filterCoachLogbooks(
  logbooks: CoachLogbook[],
  criteria: LogbookFilterCriteria,
  teams: Team[],
  boards: CoachBoard[]
): CoachLogbook[] {
  const q = (criteria.query || '').trim().toLowerCase();
  const status = criteria.status || 'all';
  const teamId = (criteria.teamId || 'all').trim();
  const coachId = (criteria.coachId || 'all').trim();
  const dateFrom = (criteria.dateFrom || '').trim();
  const dateTo = (criteria.dateTo || '').trim();

  return logbooks
    .filter((lb) => {
      if (status !== 'all' && lb.status !== status) return false;
      if (teamId !== 'all' && lb.teamId !== teamId) return false;
      if (coachId !== 'all' && lb.coachId !== coachId) return false;
      if (dateFrom && lb.date < dateFrom) return false;
      if (dateTo && lb.date > dateTo) return false;

      if (!q) return true;

      const teamLabel = resolveTeamLabel(lb.teamId, teams).toLowerCase();
      const boardTitles = lb.coachBoardIds
        .map((bid) => boards.find((b) => b.id === bid)?.title || '')
        .join(' ')
        .toLowerCase();

      return (
        lb.trainingTopic.toLowerCase().includes(q) ||
        (lb.sessionId || '').toLowerCase().includes(q) ||
        lb.coachName.toLowerCase().includes(q) ||
        lb.activityType.toLowerCase().includes(q) ||
        (lb.realizationSummary || '').toLowerCase().includes(q) ||
        (lb.evaluationNotes || '').toLowerCase().includes(q) ||
        (lb.recommendations || '').toLowerCase().includes(q) ||
        teamLabel.includes(q) ||
        boardTitles.includes(q)
      );
    })
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
}

export function countLogbooksBySessionId(logbooks: CoachLogbook[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const lb of logbooks) {
    const sid = (lb.sessionId || '').trim();
    if (!sid) continue;
    map.set(sid, (map.get(sid) || 0) + 1);
  }
  return map;
}

export function getLogbookStatusTone(status: CoachLogbookStatus): {
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case 'Lengkap':
      return {
        bg: 'bg-emerald-50',
        text: 'text-emerald-800',
        border: 'border-emerald-200',
      };
    case 'Menunggu evaluasi':
      return {
        bg: 'bg-sky-50',
        text: 'text-sky-800',
        border: 'border-sky-200',
      };
    case 'Perlu revisi':
      return {
        bg: 'bg-rose-50',
        text: 'text-rose-800',
        border: 'border-rose-200',
      };
    case 'Draft':
      return {
        bg: 'bg-amber-50',
        text: 'text-amber-800',
        border: 'border-amber-200',
      };
    case 'Belum diisi':
    default:
      return {
        bg: 'bg-slate-100',
        text: 'text-slate-700',
        border: 'border-slate-200',
      };
  }
}
