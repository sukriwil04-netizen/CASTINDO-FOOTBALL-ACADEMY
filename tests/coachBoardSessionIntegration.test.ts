import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { CoachBoard, Team, TrainingSession } from '../src/types/database.ts';
import {
  boardMatchesSearchQuery,
  countBoardsBySessionId,
  formatSessionOptionLabel,
  getBoardsForSessionId,
  resolveBoardSessionRef,
  resolveTeamLabel,
} from '../src/utils/coachBoardSessionLink.ts';

function makeTeam(overrides: Partial<Team> = {}): Team {
  return {
    id: 'team-u11',
    code: 'TIM_U11',
    name: 'Castindo Tim U-11',
    ageGroup: 'U-11',
    format: '7v7',
    weeklySessionsCount: 3,
    description: 'Pengembangan teknik & taktik dasar',
    active: true,
    ...overrides,
  };
}

function makeSession(overrides: Partial<TrainingSession> = {}): TrainingSession {
  return {
    id: 'SES-20261225-01',
    date: '2026-12-25',
    time: '16:00 - 17:15',
    teamId: 'team-u11',
    coachName: 'Coach Budi',
    focus: 'Dribbling',
    objective: 'Kontrol bola & perubahan arah cepat',
    drillDescription: 'Rondo 4v1 lalu cone slalom 1v1',
    plannedDurationMinutes: 75,
    actualDurationMinutes: 75,
    equipment: 'Bola (12), Marker (24)',
    location: 'Lapangan Utama Castindo',
    status: 'scheduled',
    createdAt: '2026-12-23T06:00:00.000Z',
    ...overrides,
  };
}

function makeBoard(overrides: Partial<CoachBoard> = {}): CoachBoard {
  return {
    id: 'board-1',
    title: 'Latihan Dribbling & Transisi',
    category: 'Drill Latihan',
    teamId: 'team-u11',
    sessionId: 'SES-20261225-01',
    pitchType: 'full',
    coachId: 'coach-uid-1',
    coachName: 'Coach Budi',
    notes: 'Fokus orientasi tubuh',
    frames: [],
    createdAt: '2026-12-23T06:15:00.000Z',
    updatedAt: '2026-12-23T06:15:00.000Z',
    ...overrides,
  };
}

describe('coachBoardSessionLink helpers', () => {
  const teams = [makeTeam(), makeTeam({ id: 'team-b', code: 'TIM_B', name: 'Tim B' })];

  it('resolves live session metadata without duplicating session fields on board', () => {
    const originalSession = makeSession();
    const board = makeBoard({ sessionId: originalSession.id });

    const initialRef = resolveBoardSessionRef(board, [originalSession], teams);
    assert.equal(initialRef.status, 'linked');
    assert.equal(initialRef.session?.location, 'Lapangan Utama Castindo');
    assert.equal(initialRef.teamLabel, 'Castindo Tim U-11');

    // Simulate schedule update in Manajemen Sesi Latihan without rewriting board
    const updatedSession = makeSession({
      time: '16:30 - 18:00',
      coachName: 'Coach Andi',
      location: 'Lapangan Sintetis Barat',
      teamId: 'team-b',
    });
    const updatedRef = resolveBoardSessionRef(board, [updatedSession], teams);
    assert.equal(updatedRef.status, 'linked');
    assert.equal(updatedRef.session?.time, '16:30 - 18:00');
    assert.equal(updatedRef.session?.coachName, 'Coach Andi');
    assert.equal(updatedRef.session?.location, 'Lapangan Sintetis Barat');
    assert.equal(updatedRef.teamLabel, 'Tim B');
  });

  it('handles standalone boards with empty or omitted sessionId', () => {
    const session = makeSession();
    const boardUndefined = makeBoard({ sessionId: undefined });
    const boardEmpty = makeBoard({ sessionId: '   ' });

    assert.equal(resolveBoardSessionRef(boardUndefined, [session], teams).status, 'standalone');
    assert.equal(resolveBoardSessionRef(boardEmpty, [session], teams).status, 'standalone');
    assert.equal(resolveTeamLabel('all', teams), 'Semua Tim Akademi');
  });

  it('flags missing_session when linked session is deleted or outside scope', () => {
    const board = makeBoard({ sessionId: 'SES-DELETED-99' });
    const ref = resolveBoardSessionRef(board, [makeSession()], teams);
    assert.equal(ref.status, 'missing_session');
    assert.equal(ref.sessionId, 'SES-DELETED-99');
    assert.equal(ref.session, null);
    assert.equal(ref.teamLabel, 'Castindo Tim U-11');
  });

  it('supports multiple Coach Boards linked to the same sessionId', () => {
    const boards = [
      makeBoard({ id: 'b1', title: 'Warm-up Rondo', sessionId: 'SES-20261225-01' }),
      makeBoard({ id: 'b2', title: 'Main Drill 1v1', sessionId: 'SES-20261225-01' }),
      makeBoard({ id: 'b3', title: 'Game 7v7', sessionId: 'SES-20261226-02' }),
      makeBoard({ id: 'b4', title: 'Skema Mandiri', sessionId: '' }),
    ];

    const counts = countBoardsBySessionId(boards);
    assert.equal(counts.get('SES-20261225-01'), 2);
    assert.equal(counts.get('SES-20261226-02'), 1);
    assert.equal(counts.has(''), false);

    const linked = getBoardsForSessionId(boards, 'SES-20261225-01');
    assert.deepEqual(
      linked.map((b) => b.id),
      ['b1', 'b2']
    );
  });

  it('matches search queries across board and live linked session metadata', () => {
    const session = makeSession({
      location: 'Lapangan Hijau Timur',
      coachName: 'Coach Raka',
      focus: 'Small-Sided Games (SSG)',
    });
    const board = makeBoard({ title: 'Sesi Jumat', sessionId: session.id });

    assert.equal(boardMatchesSearchQuery(board, 'SES-20261225-01', [session], teams), true);
    assert.equal(boardMatchesSearchQuery(board, 'raka', [session], teams), true);
    assert.equal(boardMatchesSearchQuery(board, 'timur', [session], teams), true);
    assert.equal(boardMatchesSearchQuery(board, 'ssg', [session], teams), true);
    assert.equal(boardMatchesSearchQuery(board, 'castindo tim u-11', [session], teams), true);
    assert.equal(boardMatchesSearchQuery(board, 'tidak-ada-xyz', [session], teams), false);
    assert.match(formatSessionOptionLabel(session, teams), /SES-20261225-01/);
  });
});

describe('schema, rules, and UI architecture checks', () => {
  const root = process.cwd();

  it('defines optional sessionId on CoachBoard in both firebase-blueprint.json and firestore.rules', () => {
    const blueprint = JSON.parse(fs.readFileSync(path.join(root, 'firebase-blueprint.json'), 'utf8'));
    const coachBoardSchema = blueprint.entities?.CoachBoard?.properties;
    assert.ok(coachBoardSchema?.sessionId, 'firebase-blueprint.json must include CoachBoard.sessionId');
    assert.equal(coachBoardSchema.sessionId.type, 'string');

    const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
    assert.match(rules, /'sessionId'/);
    assert.match(rules, /!\('sessionId' in data\)\s*\|\|\s*data\.sessionId == ''\s*\|\|\s*isValidId\(data\.sessionId\)/);
  });

  it('keeps Coach Board separate from SessionsView and constrains sticky player card height', () => {
    const sessionsView = fs.readFileSync(path.join(root, 'src/views/SessionsView.tsx'), 'utf8');
    assert.doesNotMatch(sessionsView, /CoachBoardCanvas/);
    assert.doesNotMatch(sessionsView, /CoachBoardHome/);
    assert.match(sessionsView, /onNavigateToCoachBoard/);

    const playersView = fs.readFileSync(path.join(root, 'src/views/PlayersView.tsx'), 'utf8');
    assert.match(playersView, /lg:max-h-\[calc\(100dvh-124px\)\]/);
    assert.match(playersView, /lg:overflow-y-auto/);
  });
});
