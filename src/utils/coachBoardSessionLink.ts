import type { CoachBoard, Team, TrainingSession } from '../types/database.ts';

export type BoardSessionLinkStatus = 'linked' | 'standalone' | 'missing_session';

export interface ResolvedBoardSessionRef {
  status: BoardSessionLinkStatus;
  sessionId: string | null;
  session: TrainingSession | null;
  teamLabel: string;
}

/**
 * Resolves a live reference from a CoachBoard to its parent TrainingSession
 * using sessionId — zero duplicated session data stored on the board document.
 * When a schedule changes, callers always receive the latest session fields.
 */
export function resolveBoardSessionRef(
  board: Pick<CoachBoard, 'sessionId' | 'teamId'>,
  sessions: TrainingSession[],
  teams: Team[]
): ResolvedBoardSessionRef {
  const rawSessionId = (board.sessionId || '').trim();
  if (!rawSessionId) {
    return {
      status: 'standalone',
      sessionId: null,
      session: null,
      teamLabel: resolveTeamLabel(board.teamId, teams),
    };
  }

  const matched = sessions.find((s) => s.id === rawSessionId) || null;
  if (!matched) {
    return {
      status: 'missing_session',
      sessionId: rawSessionId,
      session: null,
      teamLabel: resolveTeamLabel(board.teamId, teams),
    };
  }

  return {
    status: 'linked',
    sessionId: rawSessionId,
    session: matched,
    teamLabel: resolveTeamLabel(matched.teamId, teams),
  };
}

export function resolveTeamLabel(teamId: string | undefined, teams: Team[]): string {
  if (!teamId || teamId === 'all') return 'Semua Tim Akademi';
  const match = teams.find((t) => t.id === teamId);
  return match?.name || teamId;
}

/**
 * Groups CoachBoards by their linked sessionId so SessionsView and CoachLogbook
 * can display accurate board counts and multiple tactical boards per session.
 */
export function countBoardsBySessionId(boards: CoachBoard[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const board of boards) {
    const sid = (board.sessionId || '').trim();
    if (!sid) continue;
    map.set(sid, (map.get(sid) || 0) + 1);
  }
  return map;
}

export function getBoardsForSessionId(boards: CoachBoard[], sessionId: string): CoachBoard[] {
  const target = (sessionId || '').trim();
  if (!target) return [];
  return boards.filter((b) => (b.sessionId || '').trim() === target);
}

/**
 * Builds a concise session display label for dropdown selectors in Coach Board.
 */
export function formatSessionOptionLabel(session: TrainingSession, teams: Team[]): string {
  const teamLabel = resolveTeamLabel(session.teamId, teams);
  return `${session.date} · ${session.focus} · ${teamLabel} [${session.id}]`;
}

/**
 * Checks whether a board matches the search query across board fields AND live
 * linked session fields (sessionId, focus, coachName, location).
 */
export function boardMatchesSearchQuery(
  board: CoachBoard,
  queryText: string,
  sessions: TrainingSession[],
  teams: Team[]
): boolean {
  const q = queryText.trim().toLowerCase();
  if (!q) return true;

  if (
    board.title.toLowerCase().includes(q) ||
    (board.category || '').toLowerCase().includes(q) ||
    (board.notes || '').toLowerCase().includes(q) ||
    (board.coachName || '').toLowerCase().includes(q) ||
    (board.sessionId || '').toLowerCase().includes(q)
  ) {
    return true;
  }

  const ref = resolveBoardSessionRef(board, sessions, teams);
  if (ref.session) {
    return (
      (ref.session.focus || '').toLowerCase().includes(q) ||
      (ref.session.coachName || '').toLowerCase().includes(q) ||
      (ref.session.location || '').toLowerCase().includes(q) ||
      (ref.session.date || '').toLowerCase().includes(q) ||
      ref.teamLabel.toLowerCase().includes(q)
    );
  }

  return ref.teamLabel.toLowerCase().includes(q);
}
