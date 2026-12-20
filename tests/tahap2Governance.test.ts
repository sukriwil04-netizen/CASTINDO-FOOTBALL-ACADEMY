import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
}

test('1. Tahap 2 Fix #1: Eliminasi auto-approval bypass pada pendaftaran wali murid & proteksi /players /users', () => {
  const rulesText = readProjectFile('firestore.rules');
  const firestoreDbText = readProjectFile('src/services/firestoreDb.ts');
  const parentRegViewText = readProjectFile('src/views/public/ParentRegistrationView.tsx');
  const parentAddModalText = readProjectFile('src/views/parent/ParentAddAthleteModal.tsx');

  // Rules: only Admin creates players directly
  assert.ok(
    rulesText.includes('allow create: if isAdmin() && isValidId(playerId) && isValidPlayer(incoming());')
  );

  // Rules: parent self-registration on playerRegistrations is strictly locked to status == 'pending'
  assert.ok(rulesText.includes("incoming().status == 'pending'"));

  // Rules: non-admin user cannot self-mutate linkedPlayerIds, role, status, or assignedTeamId (strict hasOnly allowlist)
  assert.ok(
    rulesText.includes("'name', 'phone', 'relationship', 'avatarUrl', 'updatedAt'")
  );

  // firestoreDb: registerParentWithAthleteFirestore writes pending registrations only (no players write / no linkedPlayerIds self-write)
  const regFnMatch = firestoreDbText.match(
    /export async function registerParentWithAthleteFirestore[\s\S]*?export function subscribeToFirestoreDatabase/
  );
  assert.ok(regFnMatch, 'registerParentWithAthleteFirestore block should exist');
  const regFnBody = regFnMatch[0];
  assert.ok(regFnBody.includes("status: 'pending'"));
  assert.equal(regFnBody.includes("doc(db, 'players'"), false);
  assert.equal(regFnBody.includes('linkedPlayerIds: updatedLinkedIds'), false);

  // UI: ParentRegistrationView and ParentAddAthleteModal clearly route to pending admin verification
  assert.ok(parentRegViewText.includes('Menunggu Verifikasi Admin'));
  assert.ok(parentAddModalText.includes('Menunggu Verifikasi Administrator'));
});

test('2. Tahap 2 Fix #2: Multi-Wali (guardianIds) tetap menjaga kompatibilitas parentId & sinkronisasi koleksi anak', () => {
  const rulesText = readProjectFile('firestore.rules');
  const firestoreDbText = readProjectFile('src/services/firestoreDb.ts');
  const typesText = readProjectFile('src/types/database.ts');
  const blueprintText = readProjectFile('firebase-blueprint.json');

  // Types & blueprint include guardianIds
  assert.ok(typesText.includes('guardianIds?: string[]'));
  assert.ok(blueprintText.includes('"guardianIds"'));

  // Rules include isGuardianOf checking both parentId and guardianIds
  assert.ok(rulesText.includes('function isGuardianOf(data)'));
  assert.ok(rulesText.includes('data.parentId == request.auth.uid'));
  assert.ok(rulesText.includes('request.auth.uid in data.guardianIds'));

  // firestoreDb preserves primary parentId and syncs guardian metadata to all 5 child collections
  assert.ok(firestoreDbText.includes('syncChildGuardianMetadata'));
  assert.ok(firestoreDbText.includes('attachDualParentCollection'));
  for (const col of [
    'attendanceRecords',
    'trainingLoadRecords',
    'evaluations',
    'motorTestResults',
    'ltadGoals',
  ]) {
    assert.ok(firestoreDbText.includes(`'${col}'`), `firestoreDb should reference ${col}`);
  }
});

test('3. Tahap 2 Fix #3: Isolasi tim pelatih (assignedTeamId), pembatasan promosi & delete hanya Head Coach/Admin', () => {
  const rulesText = readProjectFile('firestore.rules');
  const authContextText = readProjectFile('src/context/AuthContext.tsx');
  const dataContextText = readProjectFile('src/context/DataContext.tsx');
  const sessionsViewText = readProjectFile('src/views/SessionsView.tsx');
  const sessionModalText = readProjectFile('src/components/sessions/SessionFormModal.tsx');
  const evalsViewText = readProjectFile('src/views/EvaluationsView.tsx');
  const ltadViewText = readProjectFile('src/views/LtadGoalsView.tsx');
  const motorViewText = readProjectFile('src/views/MotorTestsView.tsx');

  // Rules enforce team-level and player-team isolation
  assert.ok(rulesText.includes('function staffHasTeamAccess(teamId)'));
  assert.ok(rulesText.includes('function isStaffForTeam(teamId)'));
  assert.ok(rulesText.includes('function isHeadCoachOrAdminForTeam(teamId)'));
  assert.ok(rulesText.includes('function isStaffForPlayer(playerId)'));
  assert.ok(rulesText.includes('function isHeadCoachOrAdminForPlayer(playerId)'));

  // Promotion reviews restricted to Head Coach / Admin of the player's team
  const promoBlock = rulesText.match(/match \/promotionReviews\/\{reviewId\}\s*\{[\s\S]*?\n\s*\}/)?.[0] || '';
  assert.ok(
    promoBlock.includes('allow create: if isHeadCoachOrAdminForPlayer(incoming().playerId)'),
    'promotionReviews create must enforce isHeadCoachOrAdminForPlayer'
  );
  assert.ok(
    promoBlock.includes('allow update: if isHeadCoachOrAdminForPlayer(existing().playerId)'),
    'promotionReviews update must enforce isHeadCoachOrAdminForPlayer'
  );

  // AuthContext exports canDeleteCoachingRecords strictly for Admin & Head Coach
  assert.ok(
    authContextText.includes('const canDeleteCoachingRecords = (isAdmin || isHeadCoach) && isAuthenticated;')
  );

  // DataContext scopes coach view to assignedTeamId
  assert.ok(dataContextText.includes('coachTeamScope'));

  // UI views gate delete buttons via canDeleteCoachingRecords and lock team-scoped coach session forms
  assert.ok(sessionsViewText.includes('canDeleteCoachingRecords'));
  assert.ok(sessionModalText.includes('coachAssignedTeamId'));
  assert.ok(evalsViewText.includes('canDeleteCoachingRecords'));
  assert.ok(ltadViewText.includes('canDeleteCoachingRecords'));
  assert.ok(motorViewText.includes('canDeleteCoachingRecords'));
});

test('4. Tahap 2 Fix #4: Default publishedToParents = false (Draft Internal) & filter ketat === true di Portal Wali', () => {
  const firestoreDbText = readProjectFile('src/services/firestoreDb.ts');
  const evalModalText = readProjectFile('src/components/evaluations/EvaluationFormModal.tsx');
  const ltadModalText = readProjectFile('src/components/ltad/LtadGoalModal.tsx');
  const motorModalText = readProjectFile('src/components/motor/MotorResultModal.tsx');
  const parentDashboardText = readProjectFile('src/views/parent/ParentDashboardView.tsx');
  const parentPrintText = readProjectFile('src/components/parent/ParentReportPrintModal.tsx');
  const motorViewText = readProjectFile('src/views/MotorTestsView.tsx');
  const evalsViewText = readProjectFile('src/views/EvaluationsView.tsx');
  const ltadViewText = readProjectFile('src/views/LtadGoalsView.tsx');

  // firestoreDb defaults publishedToParents to false on evaluations, motorTestResults, ltadGoals
  const defaultFalseOccurrences = firestoreDbText.match(/publishedToParents:\s*data\.publishedToParents\s*\?\?\s*false/g) || [];
  assert.ok(defaultFalseOccurrences.length >= 3, 'All 3 coaching records must default publishedToParents to false');

  // Modals default to false
  assert.ok(evalModalText.includes('evaluationToEdit?.publishedToParents ?? false'));
  assert.ok(ltadModalText.includes('goalToEdit?.publishedToParents ?? false'));
  assert.ok(motorModalText.includes('resultToEdit?.publishedToParents ?? false'));

  // No loose !== false or === false checks remain in Parent portal or coaching publish views
  for (const [name, content] of [
    ['ParentDashboardView', parentDashboardText],
    ['ParentReportPrintModal', parentPrintText],
    ['MotorTestsView', motorViewText],
    ['EvaluationsView', evalsViewText],
    ['LtadGoalsView', ltadViewText],
  ] as const) {
    assert.equal(
      /publishedToParents\s*(!==|===)\s*false/.test(content),
      false,
      `${name} must use strict publishedToParents === true / !== true checks`
    );
  }
});
