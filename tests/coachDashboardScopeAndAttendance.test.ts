import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  buildMonthlyPlayerRecap,
  calculateMonthlySessionProgress,
  calculatePlayerAttendanceSummary,
  collectUnifiedCalendarItems,
  matchesPlayerScope,
  matchesSessionScope,
} from '../src/utils/academyAnalytics.ts';
import {
  ALL_GROUPS_LABEL,
  COACH_ASSIGNMENT_OPTIONS,
  formatCoachAssignmentLabel,
  formatPlayerCategoryLabel,
  getPlayersForTrainingSession,
  getSessionCategoryDisplayMeta,
  resolveCoachScope,
} from '../src/utils/playerCategories.ts';
import type {
  AcademyEvent,
  AttendanceRecord,
  MatchRecord,
  Player,
  Team,
  TrainingSession,
} from '../src/types/database.ts';

const sampleTeams: Team[] = [
  {
    id: 'team-b',
    code: 'TIM-B',
    name: 'Castindo Tim B (U-8/U-9)',
    ageGroup: 'U-8/U-9',
    format: '7v7',
    weeklySessionsCount: 3,
    description: 'Tim lama B',
    active: true,
  },
  {
    id: 'team-a',
    code: 'TIM-A',
    name: 'Castindo Tim A (U-9/U-10)',
    ageGroup: 'U-9/U-10',
    format: '7v7',
    weeklySessionsCount: 3,
    description: 'Tim lama A',
    active: true,
  },
];

const samplePlayers: Player[] = [
  {
    id: 'P-PRO-1',
    fullName: 'Atlet Pro 1',
    nickname: 'Pro1',
    birthDate: '2012-03-10',
    birthYear: 2012,
    joinDate: '2025-01-01',
    teamId: 'team-u11-u12',
    playerCategory: 'PRO',
    primaryPosition: 'Gelandang Tengah',
    dominantFoot: 'Kanan',
    guardianName: 'Wali Pro',
    guardianContact: '081200000001',
    guardianRelation: 'Ayah',
    status: 'active',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
  {
    id: 'P-RIS-1',
    fullName: 'Atlet Rising 1',
    nickname: 'Ris1',
    birthDate: '2015-05-11',
    birthYear: 2015,
    joinDate: '2025-01-01',
    teamId: 'team-b', // Intentionally legacy mismatched teamId
    playerCategory: 'RISING',
    primaryPosition: 'Penyerang',
    dominantFoot: 'Kanan',
    guardianName: 'Wali Rising',
    guardianContact: '081200000002',
    guardianRelation: 'Ibu',
    status: 'active',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
  {
    id: 'P-JUN-1',
    fullName: 'Atlet Junior 1',
    nickname: 'Jun1',
    birthDate: '2016-07-22',
    birthYear: 2016,
    joinDate: '2025-01-01',
    teamId: 'team-a', // Intentionally legacy mismatched teamId
    playerCategory: 'JUNIOR',
    primaryPosition: 'Bek Tengah',
    dominantFoot: 'Kiri',
    guardianName: 'Wali Junior',
    guardianContact: '081200000003',
    guardianRelation: 'Ayah',
    status: 'active',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
  {
    id: 'P-BEG-1',
    fullName: 'Atlet Beginner 1',
    nickname: 'Beg1',
    birthDate: '2019-09-01',
    birthYear: 2019,
    joinDate: '2026-01-01',
    teamId: 'team-b',
    playerCategory: 'BEGINNER',
    primaryPosition: 'Penjaga Gawang',
    dominantFoot: 'Kanan',
    guardianName: 'Wali Beginner',
    guardianContact: '081200000004',
    guardianRelation: 'Ibu',
    status: 'active',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
];

const sampleSessions: TrainingSession[] = [
  {
    id: 'S-PRO',
    date: '2026-12-25',
    time: '16:00 - 17:15',
    teamId: 'all',
    playerCategory: 'PRO',
    playerCategoryId: 'CAT-PRO',
    coachName: 'Coach Pro',
    focus: 'Permainan 7v7',
    objective: 'Transisi 7v7',
    drillDescription: 'Build-up dan game 7v7',
    equipment: 'Bola, Marker',
    plannedDurationMinutes: 75,
    actualDurationMinutes: 75,
    status: 'completed',
    createdAt: '2026-12-01',
  },
  {
    id: 'S-RIS',
    date: '2026-12-25',
    time: '16:00 - 17:15',
    teamId: 'all',
    playerCategory: 'RISING',
    playerCategoryId: 'CAT-RISING',
    coachName: 'Coach Rising',
    focus: 'Passing & Kontrol Bola',
    objective: 'Akurasi umpan',
    drillDescription: 'Passing berpasangan',
    equipment: 'Bola, Marker',
    plannedDurationMinutes: 75,
    actualDurationMinutes: 75,
    status: 'completed',
    createdAt: '2026-12-01',
  },
  {
    id: 'S-JUN',
    date: '2026-12-26',
    time: '16:00 - 17:15',
    teamId: 'all',
    playerCategory: 'JUNIOR',
    playerCategoryId: 'CAT-JUNIOR',
    coachName: 'Coach Junior',
    focus: 'Dribbling',
    objective: 'Sentuhan dekat',
    drillDescription: 'Slalom cone',
    equipment: 'Bola, Marker',
    plannedDurationMinutes: 75,
    actualDurationMinutes: 75,
    status: 'scheduled',
    createdAt: '2026-12-01',
  },
  {
    id: 'S-BEG',
    date: '2026-12-27',
    time: '08:00 - 09:00',
    teamId: 'all',
    playerCategory: 'BEGINNER',
    playerCategoryId: 'CAT-BEGINNER',
    coachName: 'Coach Beginner',
    focus: 'Koordinasi & Keterampilan Gerak',
    objective: 'Kelincahan dasar',
    drillDescription: 'Agility ladder',
    equipment: 'Bola, Cone',
    plannedDurationMinutes: 60,
    actualDurationMinutes: 60,
    status: 'completed',
    createdAt: '2026-12-01',
  },
  {
    id: 'S-ALL',
    date: '2026-12-28',
    time: '08:00 - 09:30',
    teamId: 'all',
    playerCategory: 'ALL',
    playerCategoryId: 'ALL',
    coachName: 'Head Coach',
    focus: 'Pemulihan & Intensitas Rendah',
    objective: 'Fun game seluruh akademi',
    drillDescription: 'Small-sided games',
    equipment: 'Bola, Rompi',
    plannedDurationMinutes: 90,
    actualDurationMinutes: 90,
    status: 'scheduled',
    createdAt: '2026-12-01',
  },
];

const sampleAttendance: AttendanceRecord[] = [
  {
    id: 'att-S-PRO-P-PRO-1',
    sessionId: 'S-PRO',
    playerId: 'P-PRO-1',
    playerCategory: 'PRO',
    playerCategoryId: 'CAT-PRO',
    sessionCategory: 'PRO',
    sessionCategoryId: 'CAT-PRO',
    status: 'present',
    actualMinutes: 75,
    recordedAt: '2026-12-25',
  },
  {
    id: 'att-S-RIS-P-RIS-1',
    sessionId: 'S-RIS',
    playerId: 'P-RIS-1',
    playerCategory: 'RISING',
    playerCategoryId: 'CAT-RISING',
    sessionCategory: 'RISING',
    sessionCategoryId: 'CAT-RISING',
    status: 'late',
    actualMinutes: 55,
    recordedAt: '2026-12-25',
  },
  {
    id: 'att-S-BEG-P-BEG-1',
    sessionId: 'S-BEG',
    playerId: 'P-BEG-1',
    playerCategory: 'BEGINNER',
    playerCategoryId: 'CAT-BEGINNER',
    sessionCategory: 'BEGINNER',
    sessionCategoryId: 'CAT-BEGINNER',
    status: 'absent',
    actualMinutes: 0,
    recordedAt: '2026-12-27',
  },
];

const sampleMatches: MatchRecord[] = [
  {
    id: 'M-ALL',
    teamId: 'all',
    opponentName: 'SSB Nusantara',
    date: '2026-12-29',
    time: '09:00 WIB',
    venue: 'Lapangan Utama',
    format: '7v7',
    competitionName: 'Uji Coba Akademi',
    homeScore: 0,
    awayScore: 0,
    status: 'scheduled',
    createdAt: '2026-12-01',
  },
  {
    id: 'M-PRO',
    teamId: 'CAT-PRO',
    opponentName: 'Garuda Muda',
    date: '2026-12-30',
    time: '10:00 WIB',
    venue: 'Lapangan B',
    format: '7v7',
    competitionName: 'Liga Usia Dini',
    homeScore: 0,
    awayScore: 0,
    status: 'scheduled',
    createdAt: '2026-12-01',
  },
];

const sampleEvents: AcademyEvent[] = [
  {
    id: 'EV-ALL',
    title: 'Festival Akhir Tahun',
    category: 'festival',
    date: '2026-12-31',
    time: '08:00 WIB',
    location: 'Lapangan Castindo',
    teamId: 'all',
    status: 'scheduled',
    createdAt: '2026-12-01',
  },
];

test('1. COACH_ASSIGNMENT_OPTIONS & label standar resmi tersedia lengkap (5 opsi)', () => {
  assert.equal(COACH_ASSIGNMENT_OPTIONS.length, 5);
  assert.deepEqual(
    COACH_ASSIGNMENT_OPTIONS.map((o) => o.label),
    [
      'Semua Kelompok (Seluruh Akademi)',
      'PRO (2012)',
      'RISING (2014–2015)',
      'JUNIOR (2016–2017)',
      'BEGINNER (2016–2020)',
    ]
  );
  assert.equal(formatCoachAssignmentLabel('all'), ALL_GROUPS_LABEL);
  assert.equal(formatPlayerCategoryLabel('PRO'), 'PRO (2012)');
  assert.equal(formatPlayerCategoryLabel('RISING'), 'RISING (2014–2015)');
  assert.equal(formatPlayerCategoryLabel('JUNIOR'), 'JUNIOR (2016–2017)');
  assert.equal(formatPlayerCategoryLabel('BEGINNER'), 'BEGINNER (2016–2020)');
});

test('2. matchesPlayerScope & matchesSessionScope akurat tanpa terblokir teamId lama', () => {
  const rising = samplePlayers.find((p) => p.id === 'P-RIS-1')!;
  assert.equal(matchesPlayerScope(rising, 'CAT-RISING'), true);
  assert.equal(matchesPlayerScope(rising, 'RISING'), true);
  assert.equal(matchesPlayerScope(rising, 'CAT-PRO'), false);
  assert.equal(matchesPlayerScope(rising, 'all'), true);

  assert.equal(matchesSessionScope(sampleSessions[1], 'CAT-RISING'), true);
  assert.equal(matchesSessionScope(sampleSessions[1], 'CAT-PRO'), false);
  // Academy-wide session ('ALL') stays visible for all categories
  assert.equal(matchesSessionScope(sampleSessions[4], 'CAT-PRO'), true);
  assert.equal(matchesSessionScope(sampleSessions[4], 'CAT-BEGINNER'), true);
});

test('3. analytics (progress, attendance summary, recap, calendar) mendukung semua kategori', () => {
  const proProgress = calculateMonthlySessionProgress(sampleSessions, sampleTeams, 'CAT-PRO', '2026-12');
  assert.equal(proProgress.completedCount, 1); // S-PRO
  assert.equal(proProgress.scheduledCount, 1); // S-ALL
  assert.equal(proProgress.monthlyTarget, 12);

  const proSummary = calculatePlayerAttendanceSummary(
    sampleSessions,
    sampleAttendance,
    samplePlayers,
    'CAT-PRO',
    '2026-12'
  );
  assert.equal(proSummary.present, 1);
  assert.equal(proSummary.totalRecords, 1);
  assert.equal(proSummary.attendanceRate, 100);

  const begSummary = calculatePlayerAttendanceSummary(
    sampleSessions,
    sampleAttendance,
    samplePlayers,
    'CAT-BEGINNER',
    '2026-12'
  );
  assert.equal(begSummary.absent, 1);
  assert.equal(begSummary.attendanceRate, 0);

  const risRecap = buildMonthlyPlayerRecap(
    sampleSessions,
    sampleAttendance,
    samplePlayers,
    '2026-12',
    'CAT-RISING'
  );
  assert.equal(risRecap.length, 1);
  assert.equal(risRecap[0].player.id, 'P-RIS-1');
  assert.equal(risRecap[0].late, 1);

  const junCal = collectUnifiedCalendarItems(sampleSessions, sampleMatches, sampleEvents, 'CAT-JUNIOR');
  assert.ok(junCal.some((i) => i.id === 'S-JUN'));
  assert.ok(junCal.some((i) => i.id === 'S-ALL'));
  assert.ok(junCal.some((i) => i.id === 'M-ALL'));
  assert.ok(junCal.some((i) => i.id === 'EV-ALL'));
  assert.ok(!junCal.some((i) => i.id === 'S-PRO'));
  assert.ok(!junCal.some((i) => i.id === 'M-PRO'));
});

test('4. Resolusi scope pelatih & pencocokan daftar pemain presensi untuk semua kategori', () => {
  for (const [scopeId, expectedCat] of [
    ['CAT-PRO', 'PRO'],
    ['CAT-RISING', 'RISING'],
    ['CAT-JUNIOR', 'JUNIOR'],
    ['CAT-BEGINNER', 'BEGINNER'],
  ] as const) {
    const scope = resolveCoachScope({ role: 'head_coach', assignedTeamId: scopeId });
    assert.equal(scope.isScoped, true);
    assert.equal(scope.category, expectedCat);
    assert.equal(scope.legacyTeamId, null);

    const session = sampleSessions.find((s) => s.playerCategoryId === scopeId)!;
    const match = getPlayersForTrainingSession(samplePlayers, session, sampleAttendance);
    assert.equal(match.matchedPlayers.length, 1);
    assert.equal(match.matchedPlayers[0].playerCategory, expectedCat);
    assert.equal(
      getSessionCategoryDisplayMeta(session).label,
      formatPlayerCategoryLabel(expectedCat)
    );
  }

  const allCoachScope = resolveCoachScope({ role: 'head_coach', assignedTeamId: 'all' });
  assert.equal(allCoachScope.isScoped, false);
  const allMatch = getPlayersForTrainingSession(samplePlayers, sampleSessions[4], sampleAttendance);
  assert.equal(allMatch.matchedPlayers.length, 4);
});

test('5. Firestore rules memvalidasi isolasi lintas kategori & normalisasi assignedTeamId', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  assert.ok(rules.includes("get(/databases/$(database)/documents/staff/$(request.auth.uid)).data.assignedTeamId == null"));
  assert.ok(rules.includes("get(/databases/$(database)/documents/staff/$(request.auth.uid)).data.assignedTeamId == 'ALL'"));
  assert.ok(rules.includes('staffHasPlayerAccess(playerData)'));
  assert.ok(rules.includes('playerData.playerCategory == categoryFromAssignment(staffAssignedValue())'));
  assert.ok(rules.includes("match /attendanceRecords/{recordId}"));
  assert.ok(rules.includes('allow create: if isStaffForPlayer(incoming().playerId)'));
  assert.ok(rules.includes('allow update: if isStaffForPlayer(existing().playerId) && isStaffForPlayer(incoming().playerId)'));
  assert.ok(rules.includes("match /matches/{matchId}"));
  assert.ok(rules.includes("existing().teamId == 'all' || staffHasTeamAccess(existing().teamId)"));
});

test('6. DashboardView & AttendanceView menggunakan standar kategori resmi dan navigasi presensi langsung', () => {
  const dashboardSrc = fs.readFileSync('src/views/DashboardView.tsx', 'utf8');
  assert.ok(dashboardSrc.includes('CASTINDO COACH PORTAL · {activeScopeBannerLabel}'));
  assert.ok(dashboardSrc.includes('COACH_ASSIGNMENT_OPTIONS'));
  assert.ok(dashboardSrc.includes('onNavigateToAttendance'));
  assert.ok(dashboardSrc.includes('matchesSessionScope'));

  const attendanceSrc = fs.readFileSync('src/views/AttendanceView.tsx', 'utf8');
  assert.ok(attendanceSrc.includes('pickDefaultSessionId'));
  assert.ok(attendanceSrc.includes('coachScopedCategory'));
  assert.ok(attendanceSrc.includes('formatPlayerCategoryLabel(coachScopedCategory)'));
});
