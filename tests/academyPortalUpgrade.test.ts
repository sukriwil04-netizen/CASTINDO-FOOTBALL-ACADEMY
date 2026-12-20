import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getWibNowParts,
  calculateMonthlySessionProgress,
  calculatePlayerAttendanceSummary,
  calculateCoachAttendanceSummary,
  collectUnifiedCalendarItems,
} from '../src/utils/academyAnalytics.ts';
import { COACHING_EDUCATION_MODULES } from '../src/data/coachingEducation.ts';
import type {
  AcademyEvent,
  AttendanceRecord,
  CoachAttendanceRecord,
  MatchRecord,
  Player,
  TrainingSession,
} from '../src/types/database.ts';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
}

test('1. getWibNowParts memformat tanggal, bulan, jam, dan sapaan WIB dengan akurat', () => {
  // 2026-10-15T08:30:45Z -> 15:30:45 WIB (Asia/Jakarta, UTC+7)
  const sampleDate = new Date('2026-10-15T08:30:45.000Z');
  const parts = getWibNowParts(sampleDate);

  assert.equal(parts.dateIso, '2026-10-15');
  assert.equal(parts.monthKey, '2026-10');
  assert.equal(parts.timeStr, '15:30:45');
  assert.equal(parts.hhmm, '15:30');
  assert.equal(parts.greeting, 'Selamat Sore');

  // 2026-10-15T01:05:00Z -> 08:05:00 WIB -> Selamat Pagi
  const morningParts = getWibNowParts(new Date('2026-10-15T01:05:00.000Z'));
  assert.equal(morningParts.hhmm, '08:05');
  assert.equal(morningParts.greeting, 'Selamat Pagi');
});

test('2. calculateMonthlySessionProgress menghitung total sesi bulan ini dibandingkan target tim', () => {
  const sessions: TrainingSession[] = [
    {
      id: 'SES-1',
      date: '2026-10-02',
      time: '16:00 - 17:30',
      teamId: 'team-b',
      coachName: 'Coach A',
      focus: 'Dribbling',
      objective: 'Ball mastery',
      drillDescription: 'Cone weave',
      plannedDurationMinutes: 75,
      actualDurationMinutes: 75,
      equipment: 'Bola',
      location: 'Lapangan Utama',
      status: 'completed',
      createdAt: '2026-10-02T09:00:00.000Z',
    },
    {
      id: 'SES-2',
      date: '2026-10-04',
      time: '16:00 - 17:30',
      teamId: 'team-b',
      coachName: 'Coach A',
      focus: 'Passing & Kontrol Bola',
      objective: 'First touch',
      drillDescription: 'Rondo',
      plannedDurationMinutes: 75,
      actualDurationMinutes: 0,
      equipment: 'Bola',
      status: 'scheduled',
      createdAt: '2026-10-04T09:00:00.000Z',
    },
    {
      id: 'SES-3',
      date: '2026-10-06',
      time: '16:00 - 17:30',
      teamId: 'team-b',
      coachName: 'Coach A',
      focus: 'Finishing',
      objective: 'Shot',
      drillDescription: 'Match',
      plannedDurationMinutes: 75,
      actualDurationMinutes: 0,
      equipment: 'Bola',
      status: 'cancelled',
      createdAt: '2026-10-06T09:00:00.000Z',
    },
  ];

  const teams = [
    {
      id: 'team-b',
      code: 'TIM_B',
      name: 'Tim B (U-8 / U-9)',
      ageGroup: 'U-8 / U-9',
      format: '7v7',
      weeklySessionsCount: 3, // 3 * 4 = 12 target sesi/bulan
      description: 'Tim dasar',
      active: true,
    },
  ];

  const progress = calculateMonthlySessionProgress(sessions, teams, 'team-b', '2026-10');
  assert.equal(progress.completedCount, 1);
  assert.equal(progress.scheduledCount, 1);
  assert.equal(progress.cancelledCount, 1);
  assert.equal(progress.totalPlannedInMonth, 2);
  assert.equal(progress.monthlyTarget, 12);
  assert.equal(progress.completionPct, 8);
});

test('3. Statistik presensi pemain dan presensi pelatih terpisah ketat tanpa bercampur', () => {
  const players: Player[] = [
    {
      id: 'P1',
      fullName: 'Pemain Satu',
      nickname: 'Satu',
      birthDate: '2016-05-01',
      birthYear: 2016,
      joinDate: '2026-01-01',
      teamId: 'team-b',
      primaryPosition: 'Gelandang',
      dominantFoot: 'Kanan',
      guardianName: 'Wali 1',
      guardianContact: '08111',
      guardianRelation: 'Ayah',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'P2',
      fullName: 'Pemain Dua',
      nickname: 'Dua',
      birthDate: '2016-06-01',
      birthYear: 2016,
      joinDate: '2026-01-01',
      teamId: 'team-b',
      primaryPosition: 'Penyerang Tengah',
      dominantFoot: 'Kiri',
      guardianName: 'Wali 2',
      guardianContact: '08112',
      guardianRelation: 'Ibu',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'P3',
      fullName: 'Pemain Tiga',
      nickname: 'Tiga',
      birthDate: '2016-07-01',
      birthYear: 2016,
      joinDate: '2026-01-01',
      teamId: 'team-b',
      primaryPosition: 'Kiper',
      dominantFoot: 'Kanan',
      guardianName: 'Wali 3',
      guardianContact: '08113',
      guardianRelation: 'Ayah',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const playerAttendance: AttendanceRecord[] = [
    {
      id: 'att-1',
      sessionId: 'SES-1',
      playerId: 'P1',
      teamId: 'team-b',
      status: 'present',
      actualMinutes: 75,
      recordedAt: '2026-10-02T10:00:00.000Z',
    },
    {
      id: 'att-2',
      sessionId: 'SES-1',
      playerId: 'P2',
      teamId: 'team-b',
      status: 'late',
      actualMinutes: 60,
      recordedAt: '2026-10-02T10:00:00.000Z',
    },
    {
      id: 'att-3',
      sessionId: 'SES-1',
      playerId: 'P3',
      teamId: 'team-b',
      status: 'absent',
      actualMinutes: 0,
      recordedAt: '2026-10-02T10:00:00.000Z',
    },
  ];

  const coachAttendance: CoachAttendanceRecord[] = [
    {
      id: 'catt-1',
      coachId: 'C1',
      coachName: 'Coach Budi',
      date: '2026-10-02',
      teamId: 'team-b',
      checkInTime: '15:30',
      checkOutTime: '17:45',
      status: 'present',
      recordedAt: '2026-10-02T08:30:00.000Z',
      updatedAt: '2026-10-02T10:45:00.000Z',
    },
    {
      id: 'catt-2',
      coachId: 'C2',
      coachName: 'Coach Andi',
      date: '2026-10-02',
      teamId: 'team-b',
      checkInTime: '15:35',
      status: 'excused',
      recordedAt: '2026-10-02T08:35:00.000Z',
      updatedAt: '2026-10-02T08:35:00.000Z',
    },
  ];

  const sessions: TrainingSession[] = [
    {
      id: 'SES-1',
      date: '2026-10-02',
      time: '16:00 - 17:30',
      teamId: 'team-b',
      coachName: 'Coach Budi',
      focus: 'Dribbling',
      objective: 'Ball mastery',
      drillDescription: 'Drill',
      plannedDurationMinutes: 75,
      actualDurationMinutes: 75,
      equipment: 'Bola',
      status: 'completed',
      createdAt: '2026-10-02T09:00:00.000Z',
    },
  ];

  const pSummary = calculatePlayerAttendanceSummary(
    sessions,
    playerAttendance,
    players,
    'team-b',
    '2026-10'
  );
  assert.equal(pSummary.totalRecords, 3);
  assert.equal(pSummary.present, 1);
  assert.equal(pSummary.lateCount, 1);
  assert.equal(pSummary.absentCount, 1);
  assert.equal(pSummary.attendanceRate, 67); // (present + late) / 3

  const cSummary = calculateCoachAttendanceSummary(coachAttendance, {
    monthKey: '2026-10',
    teamId: 'team-b',
  });
  assert.equal(cSummary.total, 2);
  assert.equal(cSummary.present, 1);
  assert.equal(cSummary.late, 0);
  assert.equal(cSummary.excused, 1);
  assert.equal(cSummary.attendanceRate, 50);
});

test('4. collectUnifiedCalendarItems menggabungkan jadwal latihan, pertandingan, dan event akademi secara urut', () => {
  const sessions: TrainingSession[] = [
    {
      id: 'SES-1',
      date: '2026-10-12',
      time: '16:00 - 17:30',
      teamId: 'team-b',
      coachName: 'Coach A',
      focus: 'Dribbling',
      objective: 'Control',
      drillDescription: 'Cone',
      plannedDurationMinutes: 75,
      actualDurationMinutes: 75,
      equipment: 'Bola',
      location: 'Lapangan A',
      status: 'scheduled',
      createdAt: '2026-10-01T00:00:00.000Z',
    },
  ];
  const matches: MatchRecord[] = [
    {
      id: 'MAT-1',
      date: '2026-10-14',
      time: '08:30 WIB',
      teamId: 'team-a',
      opponentName: 'SSB Garudayaksa',
      competitionName: 'Liga Remaja',
      venue: 'Stadion Mini',
      format: '7v7',
      homeScore: 2,
      awayScore: 1,
      status: 'completed',
      coachNotes: 'Transisi berjalan baik',
      createdAt: '2026-10-01T00:00:00.000Z',
    },
  ];
  const events: AcademyEvent[] = [
    {
      id: 'EVT-1',
      title: 'Rapat Evaluasi Orang Tua',
      category: 'meeting',
      date: '2026-10-12',
      time: '09:00',
      location: 'Aula Akademi',
      teamId: 'all',
      status: 'scheduled',
      resultSummary: 'Laporan perkembangan triwulan.',
      reminderEnabled: true,
      createdAt: '2026-10-01T00:00:00.000Z',
    },
  ];

  const items = collectUnifiedCalendarItems(sessions, matches, events);
  assert.equal(items.length, 3);
  assert.equal(items[0].date, '2026-10-12');
  assert.equal(items[2].kind, 'match');
  assert.ok(items.some((i) => i.kind === 'training' && i.location === 'Lapangan A'));
  assert.ok(
    items.some((i) => i.kind === 'event' && (i.raw as AcademyEvent).reminderEnabled === true)
  );
});

test('5. Modul Education Pelatih mencakup seluruh 6 kategori wajib kurikulum kepelatihan', () => {
  const categories = new Set(COACHING_EDUCATION_MODULES.map((m) => m.category));
  const requiredCategories = [
    'ltad',
    'taktik_teknik',
    'motorik_fisik',
    'metodologi',
    'pengembangan',
    'lisensi',
  ];
  for (const cat of requiredCategories) {
    assert.ok(categories.has(cat as any), `Kategori edukasi ${cat} wajib tersedia`);
  }
  assert.ok(COACHING_EDUCATION_MODULES.length >= 12);
});

test('6. Koleksi baru Coach Portal sinkron antara blueprint, firestore.rules, dan RBAC Orang Tua', () => {
  const blueprint = JSON.parse(readProjectFile('firebase-blueprint.json'));
  const rulesSource = readProjectFile('firestore.rules');
  const appSrc = readProjectFile('src/App.tsx');

  for (const colPath of [
    '/coachAttendances/{recordId}',
    '/coachEducationProgress/{progressId}',
    '/academyEvents/{eventId}',
    '/coachProfiles/{coachId}',
  ]) {
    assert.ok(blueprint.firestore[colPath], `Blueprint harus mendefinisikan ${colPath}`);
  }

  for (const colName of [
    'coachAttendances',
    'coachEducationProgress',
    'academyEvents',
    'coachProfiles',
  ]) {
    assert.match(
      rulesSource,
      new RegExp(`match\\s+/${colName}/\\{[^}]+\\}`),
      `firestore.rules wajib melindungi koleksi /${colName}`
    );
  }

  // Orang tua tetap hanya diizinkan ke parent-dashboard, how-academy-works, dan settings
  assert.ok(
    appSrc.includes("const allowedParentTabs: NavTab[] = ['parent-dashboard', 'how-academy-works', 'settings'];"),
    'RBAC Orang Tua di App.tsx harus mempertahankan batasan akses portal anak dan informasi akademi saja'
  );
});

test('7. Tampilan penuh tanpa sidebar permanen, navigasi terkelompok, branding ISDN, dan pengingat jadwal latihan di portal wali', () => {
  const appSrc = readProjectFile('src/App.tsx');
  const sidebarSrc = readProjectFile('src/components/navigation/Sidebar.tsx');
  const landingSrc = readProjectFile('src/views/public/LandingPageView.tsx');
  const parentDashSrc = readProjectFile('src/views/parent/ParentDashboardView.tsx');

  // Full-screen feature container & drawer-only non-scrolling sidebar
  assert.equal(appSrc.includes('lg:pl-72'), false, 'App.tsx tidak boleh menyisakan offset sidebar permanen lg:pl-72');
  assert.equal(sidebarSrc.includes('lg:translate-x-0'), false, 'Sidebar harus berupa drawer on-demand agar semua fitur tampil penuh');
  assert.equal(sidebarSrc.includes('overflow-y-auto'), false, 'Menu tab pada Sidebar tidak boleh menggunakan scroll vertikal');

  // ISDN branding & background-removed logo beside CASTINDO FOOTBALL ACADEMY + replaceable hero background
  assert.ok(landingSrc.includes('ISDN TRAINING MONITORING'));
  assert.ok(landingSrc.includes('/isdn-logo-light.png'));
  assert.ok(landingSrc.includes('media.values.heroPhoto'));
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/isdn-logo.png')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/isdn-logo-light.png')), true);

  // Parent training schedule reminder connection
  assert.ok(parentDashSrc.includes('getWibNowParts'));
  assert.ok(parentDashSrc.includes('todayTrainingSessions'));
  assert.ok(parentDashSrc.includes('Jadwal & Kehadiran Latihan'));
});

test('8. Kalender Akademi tampil real-time di Portal Orang Tua & menyertakan agenda lintas tim (all)', () => {
  const parentDashSrc = readProjectFile('src/views/parent/ParentDashboardView.tsx');
  const parentCalSrc = readProjectFile('src/components/parent/ParentAcademyCalendarSection.tsx');
  const firestoreDbSrc = readProjectFile('src/services/firestoreDb.ts');
  const rulesSrc = readProjectFile('firestore.rules');

  // UI integration in ParentDashboardView (tab + empty state + match reminder)
  assert.ok(parentDashSrc.includes('ParentAcademyCalendarSection'));
  assert.ok(parentDashSrc.includes("activeTab === 'calendar'"));
  assert.ok(parentDashSrc.includes('todayMatches'));
  assert.ok(parentDashSrc.includes('Buka Kalender Akademi'));

  // Parent calendar consumes live sessions, matches, and academyEvents without admin-only navigation
  assert.ok(parentCalSrc.includes('collectUnifiedCalendarItems'));
  assert.ok(parentCalSrc.includes('buildMonthCalendarGrid'));
  assert.ok(parentCalSrc.includes('sessions, matches, academyEvents, teams'));
  assert.equal(parentCalSrc.includes('Detail Modul'), false);

  // Firestore rules allow verified parents to read trainingSessions, matches, and academyEvents
  assert.match(rulesSrc, /match \/trainingSessions\/\{sessionId\}[\s\S]*?!isStaffMember\(\) && isVerifiedUser\(\)/);
  assert.match(rulesSrc, /match \/matches\/\{matchId\}[\s\S]*?!isStaffMember\(\) && isVerifiedUser\(\)/);
  assert.match(rulesSrc, /match \/academyEvents\/\{eventId\}[\s\S]*?!isStaffMember\(\) && isVerifiedUser\(\)/);

  // Real-time subscription attaches all three collections for parents
  assert.ok(firestoreDbSrc.includes("attachCollection<TrainingSession>"));
  assert.ok(firestoreDbSrc.includes("attachCollection<MatchRecord>"));
  assert.ok(firestoreDbSrc.includes("attachCollection<AcademyEvent>"));

  // collectUnifiedCalendarItems keeps teamId === 'all' items when filtering by a child's specific team
  const sampleSessions: TrainingSession[] = [
    {
      id: 's-all',
      date: '2026-12-20',
      time: '16:00 WIB',
      teamId: 'all',
      coachName: 'Coach A',
      focus: 'Small-Sided Games (SSG)',
      objective: '',
      drillDescription: '',
      plannedDurationMinutes: 90,
      actualDurationMinutes: 0,
      equipment: 'Bola',
      location: 'Lapangan Utama',
      status: 'scheduled',
      createdAt: '2026-12-01T00:00:00Z',
    },
    {
      id: 's-b',
      date: '2026-12-21',
      time: '16:00 WIB',
      teamId: 'team-b',
      coachName: 'Coach B',
      focus: 'Passing & Kontrol Bola',
      objective: '',
      drillDescription: '',
      plannedDurationMinutes: 90,
      actualDurationMinutes: 0,
      equipment: 'Cone',
      location: 'Lapangan B',
      status: 'scheduled',
      createdAt: '2026-12-01T00:00:00Z',
    },
  ];
  const sampleMatches: MatchRecord[] = [
    {
      id: 'm-all',
      date: '2026-12-22',
      time: '08:00 WIB',
      teamId: 'all',
      opponentName: 'Garuda Muda',
      venue: 'Stadion Mini',
      format: '7v7',
      competitionName: 'Friendly Match',
      homeScore: 0,
      awayScore: 0,
      status: 'scheduled',
      createdAt: '2026-12-01T00:00:00Z',
    },
  ];
  const sampleEvents: AcademyEvent[] = [
    {
      id: 'ev-all',
      title: 'Festival Akhir Tahun',
      category: 'festival',
      date: '2026-12-25',
      time: '08:00 WIB',
      location: 'Lapangan Utama',
      teamId: 'all',
      status: 'scheduled',
      createdAt: '2026-12-01T00:00:00Z',
    },
  ];

  const teamAItems = collectUnifiedCalendarItems(sampleSessions, sampleMatches, sampleEvents, 'team-a');
  assert.deepEqual(
    teamAItems.map((i) => i.id),
    ['s-all', 'm-all', 'ev-all']
  );
});

test('9. Fitur Pengisian RPE oleh Wali tersinkronisasi aman di rules, blueprint, service, & UI', () => {
  const rulesText = readProjectFile('firestore.rules');
  const blueprintText = readProjectFile('firebase-blueprint.json');
  const typesText = readProjectFile('src/types/database.ts');
  const firestoreDbText = readProjectFile('src/services/firestoreDb.ts');
  const dataCtxText = readProjectFile('src/context/DataContext.tsx');
  const modalText = readProjectFile('src/components/parent/ParentRpeModal.tsx');
  const parentDashText = readProjectFile('src/views/parent/ParentDashboardView.tsx');
  const trainingLoadViewText = readProjectFile('src/views/TrainingLoadView.tsx');

  // Types & blueprint
  assert.ok(typesText.includes("rpeSubmittedByRole?: 'coach' | 'parent'"));
  assert.ok(typesText.includes('rpeSubmittedByName?: string'));
  assert.ok(blueprintText.includes('"rpeSubmittedByRole"'));
  assert.ok(blueprintText.includes('"rpeSubmittedByName"'));

  // Firestore security rules strictly scope parent writes to own linked child & valid session
  assert.ok(rulesText.includes('function isGuardianOfPlayer(playerId)'));
  assert.ok(rulesText.includes('function isValidGuardianRpePayload(data)'));
  const tlBlock = rulesText.match(/match \/trainingLoadRecords\/\{recordId\}\s*\{[\s\S]*?\n\s*\}/)?.[0] || '';
  assert.ok(tlBlock.includes('isGuardianOfPlayer(incoming().playerId)'));
  assert.ok(tlBlock.includes("recordId == 'load-' + incoming().sessionId + '-' + incoming().playerId"));
  assert.ok(tlBlock.includes('exists(/databases/$(database)/documents/trainingSessions/$(incoming().sessionId))'));
  assert.ok(tlBlock.includes('isValidGuardianRpePayload(incoming())'));
  assert.ok(tlBlock.includes('isGuardianOfPlayer(existing().playerId)'));
  assert.ok(tlBlock.includes("'rpeSubmittedByRole'"));
  assert.ok(tlBlock.includes("'rpeSubmittedByName'"));
  assert.ok(tlBlock.includes("'submittedAt'"));
  assert.ok(tlBlock.includes("'originalRpe'"));
  assert.ok(tlBlock.includes("'recordedAt'"));

  // Service & context
  assert.ok(firestoreDbText.includes('async saveParentTrainingRpe('));
  assert.ok(firestoreDbText.includes("rpeSubmittedByRole: 'parent'"));
  assert.ok(dataCtxText.includes('saveParentTrainingRpe'));

  // UI wiring
  assert.ok(modalText.includes('RPE_DESCRIPTIONS'));
  assert.ok(modalText.includes('saveParentTrainingRpe'));
  assert.ok(parentDashText.includes('ParentRpeModal'));
  assert.ok(parentDashText.includes('Isi RPE Latihan'));
  assert.ok(parentDashText.includes('Input & Riwayat RPE'));
  assert.ok(trainingLoadViewText.includes('Diisi Wali'));
  assert.ok(trainingLoadViewText.includes('dirtyPlayerIdsRef'));
});

test('10. Jadwal latihan tersinkronisasi otomatis ke Kalender Akademi di Portal Orang Tua (normalisasi tanggal, WIB, dan lintas tim)', async () => {
  const { normalizeDateIso } = await import('../src/utils/academyAnalytics.ts');
  const { formatIndonesianDate } = await import('../src/utils/formatters.ts');

  assert.equal(normalizeDateIso('2026-12-20'), '2026-12-20');
  assert.equal(normalizeDateIso(' 2026-12-20T00:00:00.000Z '), '2026-12-20');
  assert.equal(normalizeDateIso('2026-12-20 16:00:00'), '2026-12-20');
  assert.equal(normalizeDateIso(''), '');
  assert.equal(formatIndonesianDate('2026-12-20', 'full'), '20 Desember 2026');

  const dirtySessions: TrainingSession[] = [
    {
      id: 'SES-ISO',
      date: '2026-12-20T00:00:00.000Z',
      time: '16:00 - 17:15',
      teamId: 'all',
      coachName: 'Coach W',
      focus: 'Dribbling',
      objective: '',
      drillDescription: '',
      plannedDurationMinutes: 75,
      actualDurationMinutes: 75,
      equipment: 'Bola',
      location: 'Lapangan Utama',
      status: 'scheduled',
      createdAt: '2026-12-19T00:00:00Z',
    },
  ];
  const unified = collectUnifiedCalendarItems(dirtySessions, [], [], 'team-u11-u12');
  assert.equal(unified.length, 1);
  assert.equal(unified[0].date, '2026-12-20');
  assert.equal(unified[0].teamId, 'all');

  const sessionModalText = readProjectFile('src/components/sessions/SessionFormModal.tsx');
  const parentCalText = readProjectFile('src/components/parent/ParentAcademyCalendarSection.tsx');
  const firestoreDbText = readProjectFile('src/services/firestoreDb.ts');
  const rulesText = readProjectFile('firestore.rules');
  const dataCtxText = readProjectFile('src/context/DataContext.tsx');
  const sessionsViewText = readProjectFile('src/views/SessionsView.tsx');

  // WIB defaults & academy-wide option in SessionFormModal
  assert.ok(sessionModalText.includes('getWibNowParts().dateIso'));
  assert.equal(sessionModalText.includes("new Date().toISOString().split('T')[0]"), false);
  assert.ok(sessionModalText.includes('<option value="all">Semua Kelompok Tim (Seluruh Akademi)</option>'));
  assert.ok(sessionModalText.includes("setStatus('scheduled')"));

  // Real-time sync + teamId == 'all' read support for coaches and parents
  assert.ok(firestoreDbText.includes("query(collection(db, 'trainingSessions'), where('teamId', 'in', [coachTeamId, 'all']))"));
  assert.ok(rulesText.match(/match \/trainingSessions\/\{sessionId\}[\s\S]*?existing\(\)\.teamId == 'all'/));
  assert.ok(dataCtxText.includes("s.teamId === 'all' || s.teamId === coachTeamScope"));
  assert.ok(dataCtxText.includes('upsertLocalSession'));
  assert.ok(sessionsViewText.includes("s.teamId !== 'all' && s.teamId !== effectiveTeamFilter"));

  // Parent calendar surfaces hidden cross-team and other-month agendas clearly
  assert.ok(parentCalText.includes('hiddenByTeamCount'));
  assert.ok(parentCalText.includes('Tampilkan Semua Tim'));
  assert.ok(parentCalText.includes('nearestOtherMonthItem'));
  assert.ok(parentCalText.includes('linkedTeamSet'));
});

test('11. Parent RPE Input System: skala 0–10, validasi kelayakan sesi, beban mingguan, RPE 0, alur 3 langkah, revisi pelatih, dan kunci duplikasi', async () => {
  const { RPE_DESCRIPTIONS } = await import('../src/utils/formatters.ts');
  const {
    parseSessionTimeRangeMinutes,
    isSessionEligibleForParentRpe,
    getWeekStartIso,
    formatWeekLabelId,
  } = await import('../src/utils/academyAnalytics.ts');
  const { calculateTssMetrics } = await import('../src/utils/tssEngine.ts');

  // 1) Exact 0–10 Borg CR-10 labels
  const expectedLabels: Record<number, string> = {
    0: 'Istirahat',
    1: 'Sangat ringan',
    2: 'Ringan',
    3: 'Sedang',
    4: 'Agak berat',
    5: 'Berat',
    6: 'Berat',
    7: 'Sangat berat',
    8: 'Sangat berat',
    9: 'Hampir maksimal',
    10: 'Maksimal',
  };
  for (const [k, label] of Object.entries(expectedLabels)) {
    assert.equal(RPE_DESCRIPTIONS[Number(k)]?.label, label);
  }

  // 2) Time range parser & session eligibility (WIB = UTC+7)
  assert.deepEqual(parseSessionTimeRangeMinutes('16:00 - 17:30'), {
    startMinutes: 960,
    endMinutes: 1050,
  });
  assert.deepEqual(parseSessionTimeRangeMinutes('08.30 WIB'), {
    startMinutes: 510,
    endMinutes: 510,
  });

  // 2026-12-20 10:00 UTC == 17:00 WIB
  const now1700Wib = new Date('2026-12-20T10:00:00.000Z');
  assert.equal(
    isSessionEligibleForParentRpe(
      { date: '2026-12-19', time: '16:00 - 17:30', status: 'scheduled' },
      now1700Wib
    ).eligible,
    true
  );
  assert.equal(
    isSessionEligibleForParentRpe(
      { date: '2026-12-21', time: '16:00 - 17:30', status: 'scheduled' },
      now1700Wib
    ).eligible,
    false
  );
  assert.equal(
    isSessionEligibleForParentRpe(
      { date: '2026-12-20', time: '16:00 - 17:30', status: 'scheduled' },
      now1700Wib
    ).eligible,
    false
  );
  assert.equal(
    isSessionEligibleForParentRpe(
      { date: '2026-12-20', time: '15:00 - 16:30', status: 'scheduled' },
      now1700Wib
    ).eligible,
    true
  );
  assert.equal(
    isSessionEligibleForParentRpe(
      { date: '2026-12-20', time: '16:00 - 17:30', status: 'completed' },
      now1700Wib
    ).eligible,
    true
  );
  assert.equal(
    isSessionEligibleForParentRpe(
      { date: '2026-12-19', time: '16:00 - 17:30', status: 'cancelled' },
      now1700Wib
    ).eligible,
    false
  );

  // 3) True Monday–Sunday week grouping
  assert.equal(getWeekStartIso('2026-12-20'), '2026-12-14'); // Minggu 20 Des → Senin 14 Des
  assert.equal(getWeekStartIso('2026-12-14'), '2026-12-14'); // Senin 14 Des
  assert.equal(formatWeekLabelId('2026-12-14'), '14–20 Des');

  // 4) RPE 0 (0 AU) counted properly in TSS engine
  const tssRes = calculateTssMetrics(
    [
      {
        id: 'load-s1-p1',
        sessionId: 's1',
        playerId: 'p1',
        sessionDate: '2026-12-20',
        actualDurationMinutes: 60,
        rpe: 0,
        trainingLoad: 0,
        recordedAt: '2026-12-20T10:00:00.000Z',
      },
    ],
    { days: 7, referenceDate: '2026-12-20' }
  );
  assert.equal(tssRes.sessionsCount, 1);
  assert.equal(tssRes.totalTSS, 0);
  assert.equal(tssRes.history[tssRes.history.length - 1].sessionLoadAU, 0);

  // 5) Structural checks across rules, blueprint, modal, parent dashboard & coach view
  const rulesText = readProjectFile('firestore.rules');
  const modalText = readProjectFile('src/components/parent/ParentRpeModal.tsx');
  const parentDashText = readProjectFile('src/views/parent/ParentDashboardView.tsx');
  const coachViewText = readProjectFile('src/views/TrainingLoadView.tsx');
  const serviceText = readProjectFile('src/services/firestoreDb.ts');

  assert.ok(rulesText.includes('data.rpe >= 0 &&'));
  assert.ok(rulesText.includes("(!('rpe' in existing()) || existing().rpe == null)"));
  assert.ok(modalText.includes('Simpan RPE'));
  assert.ok(modalText.includes('Ubah Jawaban'));
  assert.ok(modalText.includes('Konfirmasi Pengiriman'));
  assert.ok(modalText.includes('Durasi Sesi'));
  assert.equal(modalText.includes('type="number"'), false, 'Durasi di form orang tua harus read-only (terkunci)');
  assert.ok(parentDashText.includes("activeTab === 'rpe'"));
  assert.ok(parentDashText.includes('Input RPE'));
  assert.ok(parentDashText.includes('Submitted'));
  assert.ok(parentDashText.includes('Pending'));
  assert.ok(coachViewText.includes('Sudah Diisi'));
  assert.ok(coachViewText.includes('Belum Diisi'));
  assert.ok(coachViewText.includes('Revisi'));
  assert.ok(coachViewText.includes('Analisis Beban Latihan Mingguan'));
  assert.ok(serviceText.includes('async reviseTrainingLoadRecord('));
  assert.ok(serviceText.includes('originalRpe'));
});

