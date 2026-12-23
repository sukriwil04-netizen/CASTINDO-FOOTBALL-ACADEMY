import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AttendanceRecord,
  CoachBoard,
  CoachLogbook,
  Team,
  TrainingLoadRecord,
  TrainingSession,
} from '../src/types/database.ts';
import {
  buildPlannedSummaryReference,
  computeLogbookDashboardStats,
  computeSessionMetricsForLogbook,
  countLogbooksBySessionId,
  filterCoachLogbooks,
  validateLogbookForSubmission,
} from '../src/utils/coachLogbook.ts';

const teams: Team[] = [
  {
    id: 'team-b',
    code: 'TIM_B',
    name: 'Tim B',
    ageGroup: 'U-9',
    format: '7v7',
    weeklySessionsCount: 3,
    description: 'Pembinaan dasar',
    active: true,
  },
];

const sampleSession: TrainingSession = {
  id: 'SES-20261225-01',
  date: '2026-12-25',
  time: '16:00 - 17:15',
  teamId: 'team-b',
  coachName: 'Coach Budi',
  focus: 'Dribbling',
  objective: 'Penguasaan bola di ruang sempit',
  drillDescription: 'Slalom cone dan 1v1 gate',
  plannedDurationMinutes: 75,
  actualDurationMinutes: 75,
  equipment: 'Bola (10), Cone (20)',
  location: 'Lapangan Utama Castindo',
  status: 'scheduled',
  createdAt: '2026-12-23T06:00:00.000Z',
};

const sampleBoard: CoachBoard = {
  id: 'board-dribble-1',
  title: 'Drill 1v1 Gate',
  category: 'Drill Latihan',
  teamId: 'team-b',
  sessionId: sampleSession.id,
  pitchType: 'full',
  coachId: 'coach-uid-1',
  coachName: 'Coach Budi',
  frames: [],
  createdAt: '2026-12-23T06:10:00.000Z',
  updatedAt: '2026-12-23T06:10:00.000Z',
};

function makeLogbook(overrides: Partial<CoachLogbook> = {}): CoachLogbook {
  return {
    id: 'lb-1',
    sessionId: sampleSession.id,
    coachBoardIds: [sampleBoard.id],
    teamId: 'team-b',
    coachId: 'coach-uid-1',
    coachName: 'Coach Budi',
    date: '2026-12-25',
    activityType: 'Sesi Latihan',
    trainingTopic: 'Dribbling & 1v1 Gate',
    trainingObjective: 'Meningkatkan kontrol bola bawah tekanan ringan',
    plannedDurationMinutes: 75,
    actualDurationMinutes: 72,
    plannedSummary: buildPlannedSummaryReference(sampleSession, [sampleBoard]),
    realizationSummary: 'Drill 1v1 terlaksana 2 set, jeda minum ditambah karena cuaca panas.',
    realizationConfirmed: true,
    attendancePresentCount: 12,
    attendanceTotalCount: 14,
    evaluationNotes: 'Tempo bagus, kontrol kaki lemah perlu diulang.',
    playerHighlights: 'Zafran progres baik di 1v1.',
    challengesAndObstacles: 'Lapangan sedikit lembab di sisi barat.',
    recommendations: 'Tambahkan rondo transisi di sesi berikutnya.',
    status: 'Draft',
    createdAt: '2026-12-25T11:00:00.000Z',
    updatedAt: '2026-12-25T11:05:00.000Z',
    ...overrides,
  };
}

describe('Coach Logbook logic & 10-step workflow', () => {
  it('computes live attendance and RPE load summaries from existing collections without duplication', () => {
    const attendance: AttendanceRecord[] = [
      { id: 'a1', sessionId: sampleSession.id, playerId: 'p1', status: 'present', actualMinutes: 75, recordedAt: '2026-12-25' },
      { id: 'a2', sessionId: sampleSession.id, playerId: 'p2', status: 'late', actualMinutes: 60, recordedAt: '2026-12-25' },
      { id: 'a3', sessionId: sampleSession.id, playerId: 'p3', status: 'excused', actualMinutes: 0, recordedAt: '2026-12-25' },
      { id: 'a4', sessionId: sampleSession.id, playerId: 'p4', status: 'sick', actualMinutes: 0, recordedAt: '2026-12-25' },
      { id: 'a5', sessionId: sampleSession.id, playerId: 'p5', status: 'absent', actualMinutes: 0, recordedAt: '2026-12-25' },
      { id: 'a6', sessionId: 'OTHER-SES', playerId: 'p1', status: 'present', actualMinutes: 75, recordedAt: '2026-12-24' },
    ];
    const loads: TrainingLoadRecord[] = [
      {
        id: 'l1',
        sessionId: sampleSession.id,
        sessionDate: '2026-12-25',
        playerId: 'p1',
        actualDurationMinutes: 75,
        rpe: 4,
        trainingLoad: 300,
        recordedAt: '2026-12-25',
      },
      {
        id: 'l2',
        sessionId: sampleSession.id,
        sessionDate: '2026-12-25',
        playerId: 'p2',
        actualDurationMinutes: 60,
        rpe: 6,
        trainingLoad: 360,
        recordedAt: '2026-12-25',
      },
    ];

    const metrics = computeSessionMetricsForLogbook(sampleSession.id, attendance, loads);
    assert.equal(metrics.presentCount, 1);
    assert.equal(metrics.lateCount, 1);
    assert.equal(metrics.excusedCount, 1);
    assert.equal(metrics.sickCount, 1);
    assert.equal(metrics.absentCount, 1);
    assert.equal(metrics.totalCount, 5);
    assert.equal(metrics.rpeCount, 2);
    assert.equal(metrics.avgRpe, 5);
    assert.equal(metrics.avgLoad, 330);
  });

  it('builds read-only planned summary reference including linked Coach Board titles', () => {
    const ref = buildPlannedSummaryReference(sampleSession, [sampleBoard]);
    assert.match(ref, /Dribbling/);
    assert.match(ref, /Lapangan Utama Castindo/);
    assert.match(ref, /Drill 1v1 Gate/);
  });

  it('blocks submission without manual realization confirmation and required notes', () => {
    const missingConfirm = validateLogbookForSubmission(
      makeLogbook({ realizationConfirmed: false })
    );
    assert.equal(missingConfirm.valid, false);
    assert.ok(missingConfirm.errors.some((e) => /konfirmasi manual/i.test(e)));

    const missingRealization = validateLogbookForSubmission(
      makeLogbook({ realizationSummary: '   ', realizationConfirmed: true })
    );
    assert.equal(missingRealization.valid, false);
    assert.ok(missingRealization.errors.some((e) => /realisasi aktual/i.test(e)));

    const validSubmission = validateLogbookForSubmission(makeLogbook());
    assert.equal(validSubmission.valid, true);
    assert.equal(validSubmission.errors.length, 0);
  });

  it('computes dashboard KPI stats and sessions missing a logbook per coach', () => {
    const session2: TrainingSession = { ...sampleSession, id: 'SES-20261227-02', date: '2026-12-27' };
    const cancelledSession: TrainingSession = {
      ...sampleSession,
      id: 'SES-CANCELLED',
      status: 'cancelled',
    };

    const logbooks = [
      makeLogbook({ id: 'lb-1', coachId: 'coach-uid-1', sessionId: sampleSession.id, status: 'Lengkap' }),
      makeLogbook({ id: 'lb-2', coachId: 'coach-uid-1', sessionId: '', status: 'Perlu revisi' }),
      makeLogbook({ id: 'lb-3', coachId: 'coach-uid-2', sessionId: session2.id, status: 'Menunggu evaluasi' }),
    ];

    const coach1Stats = computeLogbookDashboardStats(
      logbooks,
      [sampleSession, session2, cancelledSession],
      { coachId: 'coach-uid-1' }
    );
    assert.equal(coach1Stats.totalLogbooks, 2);
    assert.equal(coach1Stats.completeCount, 1);
    assert.equal(coach1Stats.revisionCount, 1);
    assert.equal(coach1Stats.missingSessionCount, 1);
    assert.equal(coach1Stats.sessionsWithoutLogbook[0].id, session2.id);

    const adminStats = computeLogbookDashboardStats(
      logbooks,
      [sampleSession, session2, cancelledSession]
    );
    assert.equal(adminStats.totalLogbooks, 3);
    assert.equal(adminStats.pendingReviewCount, 1);
    assert.equal(adminStats.missingSessionCount, 0);
  });

  it('filters logbooks by search (board title, sessionId, coach), status, team, and date range', () => {
    const logbooks = [
      makeLogbook({ id: 'lb-1', trainingTopic: 'Sesi Sore', status: 'Lengkap', date: '2026-12-25' }),
      makeLogbook({
        id: 'lb-2',
        trainingTopic: 'Passing & Kontrol',
        status: 'Draft',
        date: '2026-12-20',
        coachId: 'coach-uid-2',
        coachName: 'Coach Raka',
        coachBoardIds: [],
      }),
    ];

    assert.equal(filterCoachLogbooks(logbooks, { query: '1v1 gate' }, teams, [sampleBoard]).length, 1);
    assert.equal(filterCoachLogbooks(logbooks, { query: 'raka' }, teams, [sampleBoard]).length, 1);
    assert.equal(filterCoachLogbooks(logbooks, { status: 'Draft' }, teams, [sampleBoard]).length, 1);
    assert.equal(filterCoachLogbooks(logbooks, { dateFrom: '2026-12-24' }, teams, [sampleBoard]).length, 1);
    assert.equal(countLogbooksBySessionId(logbooks).get(sampleSession.id), 2);
  });
});

describe('Coach Logbook security rules, blueprint parity, and module separation', () => {
  const root = process.cwd();

  it('declares CoachLogbook schema and hardened RBAC rules (blocking parents, isolating coaches)', () => {
    const blueprint = JSON.parse(fs.readFileSync(path.join(root, 'firebase-blueprint.json'), 'utf8'));
    assert.ok(blueprint.entities?.CoachLogbook, 'firebase-blueprint.json must define CoachLogbook');
    assert.ok(blueprint.firestore?.['/coachLogbooks/{logbookId}'], 'blueprint must register /coachLogbooks');

    const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
    assert.match(rules, /function isValidCoachLogbook\(data\)/);
    assert.match(rules, /match \/coachLogbooks\/\{logbookId\}/);
    assert.match(rules, /existing\(\)\.coachId == request\.auth\.uid/);
    assert.match(rules, /resource\.data\.coachId == request\.auth\.uid/);
    assert.match(rules, /incoming\(\)\.status in \['Belum diisi', 'Draft', 'Menunggu evaluasi'\]/);
    assert.match(rules, /incoming\(\)\.realizationConfirmed == true/);
  });

  it('keeps Sessions, Coach Board, and Coach Logbook as 3 strictly separate modules blocked for parents', () => {
    const appTsx = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
    assert.match(appTsx, /currentTab === 'sessions' && !isParent/);
    assert.match(appTsx, /currentTab === 'coach-board' && !isParent/);
    assert.match(appTsx, /currentTab === 'coach-logbook' && !isParent/);

    const sessionsView = fs.readFileSync(path.join(root, 'src/views/SessionsView.tsx'), 'utf8');
    assert.doesNotMatch(sessionsView, /CoachBoardCanvas/);
    assert.doesNotMatch(sessionsView, /CoachLogbookFormModal/);
    assert.match(sessionsView, /onNavigateToCoachBoard/);
    assert.match(sessionsView, /onNavigateToLogbook/);

    const sidebar = fs.readFileSync(path.join(root, 'src/components/navigation/Sidebar.tsx'), 'utf8');
    assert.match(sidebar, /id: 'coach-logbook'/);
    assert.match(sidebar, /id: 'coach-board'/);
  });
});
