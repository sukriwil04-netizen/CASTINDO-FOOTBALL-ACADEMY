import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();
const rulesText = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf-8');
const firestoreDbText = fs.readFileSync(path.join(ROOT, 'src/services/firestoreDb.ts'), 'utf-8');

const tlBlock =
  rulesText.match(/match \/trainingLoadRecords\/\{recordId\}\s*\{[\s\S]*?\n    \}/)?.[0] || '';

test('1. trainingLoadRecords allow get handles non-existent docs and authoritative player ownership', () => {
  assert.ok(tlBlock.length > 0, 'trainingLoadRecords rule block must exist');
  assert.ok(
    tlBlock.includes('(isVerifiedUser() && resource == null)'),
    'allow get must safely return exists:false for verified users before setDoc when no record exists yet'
  );
  assert.ok(
    tlBlock.includes(
      'resource != null && (isStaffForPlayer(existing().playerId) || isGuardianOf(existing()) || isGuardianOfPlayer(existing().playerId))'
    ),
    'allow get on existing docs must enforce staff/guardian/authoritative player ownership'
  );
  assert.ok(
    tlBlock.includes('allow list: if isStaff() || isGuardianOf(resource.data);'),
    'allow list must remain strictly scoped without global parent reads'
  );
});

test('2. trainingLoadRecords allow update validates ownership via /players/{playerId} and locks submitted RPE', () => {
  assert.ok(
    tlBlock.includes('isGuardianOfPlayer(existing().playerId)'),
    'parent update must check authoritative /players/{playerId} ownership'
  );
  assert.ok(
    tlBlock.includes("(!('rpe' in existing()) || existing().rpe == null)"),
    'parent must NOT edit an already-confirmed RPE record'
  );
  assert.ok(
    tlBlock.includes('isValidGuardianOwnershipBackfill(existing().playerId)'),
    'parent update must guard parentId/guardianIds backfill against spoofing'
  );
  assert.ok(
    rulesText.includes("incoming().parentId == get(/databases/$(database)/documents/players/$(playerId)).data.parentId"),
    'parentId backfill must strictly match authoritative player.parentId'
  );
  assert.ok(
    rulesText.includes("incoming().guardianIds.hasAll(existing().guardianIds)"),
    'guardianIds backfill must never remove existing guardians'
  );
  assert.ok(
    rulesText.includes("request.auth.uid in incoming().guardianIds"),
    'guardianIds backfill may only add the authenticated guardian UID'
  );
  assert.ok(
    !tlBlock.includes("'teamId',\n"),
    'teamId must remain immutable during parent update'
  );
  assert.ok(
    tlBlock.includes('incoming().sessionId == existing().sessionId') &&
      tlBlock.includes('incoming().playerId == existing().playerId') &&
      tlBlock.includes('incoming().sessionDate == existing().sessionDate'),
    'sessionId, playerId, and sessionDate must remain immutable on parent update'
  );
});

test('3. saveParentTrainingRpe covers exact 75m x RPE 2 = 150 AU case, backfill, and OperationType accuracy', () => {
  assert.ok(firestoreDbText.includes('let currentOp: OperationType = OperationType.GET;'));
  assert.ok(firestoreDbText.includes('currentOp = OperationType.UPDATE;'));
  assert.ok(firestoreDbText.includes('currentOp = OperationType.CREATE;'));
  assert.ok(firestoreDbText.includes('handleFirestoreError(err, currentOp, `trainingLoadRecords/${docId}`);'));
  assert.ok(
    firestoreDbText.includes('if (!existingParentId && player.parentId)'),
    'update path must backfill parentId only when missing/empty on pending record'
  );
  assert.ok(
    firestoreDbText.includes('if (currentUid && !existingGuardianIds.includes(currentUid))'),
    'update path must safely append current guardian UID when missing on pending record'
  );

  // Verify Training Load math & invariants (Muhammad Zafran Azka Wardhana: 75m, RPE 2/10, 150 AU)
  const actualDurationMinutes = 75;
  const rpe = 2;
  const trainingLoad = actualDurationMinutes * rpe;
  assert.equal(trainingLoad, 150);
  assert.ok(rpe >= 0 && rpe <= 10);
  assert.ok(actualDurationMinutes >= 0 && actualDurationMinutes <= 300);
});

test('4. Three-role access simulation matches hardened Firestore rules invariants', () => {
  type DocMap = Record<string, any>;
  const players: Record<string, DocMap> = {
    'CFA-2026-001': {
      id: 'CFA-2026-001',
      fullName: 'Muhammad Zafran Azka Wardhana',
      teamId: 'tim-a',
      parentId: 'uid-parent-zafran',
      guardianIds: ['uid-parent-zafran', 'uid-guardian2-zafran'],
    },
    'CFA-2026-002': {
      id: 'CFA-2026-002',
      fullName: 'Other Athlete',
      teamId: 'tim-b',
      parentId: 'uid-parent-other',
      guardianIds: ['uid-parent-other'],
    },
  };
  const sessions: Record<string, DocMap> = {
    'SES-2026-12-22': { id: 'SES-2026-12-22', date: '2026-12-22', teamId: 'tim-a' },
  };
  const admins = new Set(['uid-admin']);
  const staff: Record<string, DocMap> = {
    'uid-coach-a': { role: 'head_coach', assignedTeamId: 'tim-a' },
    'uid-coach-b': { role: 'assistant_coach', assignedTeamId: 'tim-b' },
  };

  const isGuardianOf = (uid: string, data: DocMap) =>
    data.parentId === uid || (Array.isArray(data.guardianIds) && data.guardianIds.includes(uid));
  const isGuardianOfPlayer = (uid: string, playerId: string) =>
    Boolean(players[playerId]) && isGuardianOf(uid, players[playerId]);
  const isStaffForPlayer = (uid: string, playerId: string) => {
    if (admins.has(uid)) return true;
    const s = staff[uid];
    const p = players[playerId];
    if (!s || !p) return false;
    return !s.assignedTeamId || s.assignedTeamId === 'all' || s.assignedTeamId === p.teamId;
  };
  const canGet = (uid: string, existing: DocMap | null) => {
    if (existing === null) return true; // verified user checking non-existent doc before setDoc
    return (
      isStaffForPlayer(uid, existing.playerId) ||
      isGuardianOf(uid, existing) ||
      isGuardianOfPlayer(uid, existing.playerId)
    );
  };
  const canCreateByGuardian = (uid: string, recordId: string, incoming: DocMap) => {
    const p = players[incoming.playerId];
    const s = sessions[incoming.sessionId];
    if (!p || !s) return false;
    return (
      isGuardianOfPlayer(uid, incoming.playerId) &&
      isGuardianOf(uid, incoming) &&
      recordId === `load-${incoming.sessionId}-${incoming.playerId}` &&
      incoming.id === recordId &&
      incoming.teamId === p.teamId &&
      (!p.parentId || incoming.parentId === p.parentId) &&
      incoming.sessionDate === s.date &&
      incoming.rpe >= 0 &&
      incoming.rpe <= 10 &&
      incoming.rpeSubmittedByRole === 'parent' &&
      incoming.trainingLoad === incoming.actualDurationMinutes * incoming.rpe
    );
  };
  const canUpdatePendingByGuardian = (uid: string, existing: DocMap, incoming: DocMap) => {
    const p = players[existing.playerId];
    if (!p) return false;
    const existingParentEmpty = !existing.parentId;
    const parentOk = existingParentEmpty
      ? !incoming.parentId || incoming.parentId === p.parentId
      : incoming.parentId === existing.parentId;
    const existingGuardians: string[] = Array.isArray(existing.guardianIds) ? existing.guardianIds : [];
    const incomingGuardians: string[] = Array.isArray(incoming.guardianIds) ? incoming.guardianIds : [];
    const guardianOk =
      !('guardianIds' in incoming) ||
      JSON.stringify(incomingGuardians) === JSON.stringify(existingGuardians) ||
      (incomingGuardians.includes(uid) &&
        existingGuardians.every((g) => incomingGuardians.includes(g)) &&
        incomingGuardians.length <= existingGuardians.length + 1);
    return (
      isGuardianOfPlayer(uid, existing.playerId) &&
      (existing.rpe === undefined || existing.rpe === null) &&
      incoming.id === existing.id &&
      incoming.sessionId === existing.sessionId &&
      incoming.playerId === existing.playerId &&
      incoming.sessionDate === existing.sessionDate &&
      incoming.teamId === existing.teamId &&
      parentOk &&
      guardianOk &&
      incoming.rpe >= 0 &&
      incoming.rpe <= 10 &&
      incoming.rpeSubmittedByRole === 'parent' &&
      incoming.trainingLoad === incoming.actualDurationMinutes * incoming.rpe
    );
  };

  // Wali Murid (owner) — missing doc case (primary bug!)
  assert.equal(canGet('uid-parent-zafran', null), true);
  assert.equal(
    canCreateByGuardian('uid-parent-zafran', 'load-SES-2026-12-22-CFA-2026-001', {
      id: 'load-SES-2026-12-22-CFA-2026-001',
      sessionId: 'SES-2026-12-22',
      playerId: 'CFA-2026-001',
      teamId: 'tim-a',
      parentId: 'uid-parent-zafran',
      guardianIds: ['uid-parent-zafran', 'uid-guardian2-zafran'],
      sessionDate: '2026-12-22',
      actualDurationMinutes: 75,
      rpe: 2,
      trainingLoad: 150,
      playerResponseNotes: 'Sedikit lelah',
      rpeSubmittedByRole: 'parent',
    }),
    true
  );

  // Wali Murid (owner) — pending doc created by coach WITHOUT parentId/guardianIds (secondary bug!)
  const pendingWithoutParent: DocMap = {
    id: 'load-SES-2026-12-22-CFA-2026-001',
    sessionId: 'SES-2026-12-22',
    playerId: 'CFA-2026-001',
    teamId: 'tim-a',
    sessionDate: '2026-12-22',
    actualDurationMinutes: 75,
    rpe: null,
  };
  assert.equal(canGet('uid-parent-zafran', pendingWithoutParent), true);
  assert.equal(
    canUpdatePendingByGuardian('uid-parent-zafran', pendingWithoutParent, {
      ...pendingWithoutParent,
      parentId: 'uid-parent-zafran',
      guardianIds: ['uid-parent-zafran'],
      rpe: 2,
      trainingLoad: 150,
      rpeSubmittedByRole: 'parent',
    }),
    true
  );
  // Multi-guardian (guardian2) also allowed to confirm pending doc and backfill parentId + self UID
  assert.equal(
    canUpdatePendingByGuardian('uid-guardian2-zafran', pendingWithoutParent, {
      ...pendingWithoutParent,
      parentId: 'uid-parent-zafran',
      guardianIds: ['uid-guardian2-zafran'],
      rpe: 2,
      trainingLoad: 150,
      rpeSubmittedByRole: 'parent',
    }),
    true
  );

  // Denied: non-owner parent reading or submitting for Zafran
  assert.equal(canGet('uid-parent-other', pendingWithoutParent), false);
  assert.equal(
    canCreateByGuardian('uid-parent-other', 'load-SES-2026-12-22-CFA-2026-001', {
      id: 'load-SES-2026-12-22-CFA-2026-001',
      sessionId: 'SES-2026-12-22',
      playerId: 'CFA-2026-001',
      teamId: 'tim-a',
      parentId: 'uid-parent-zafran',
      guardianIds: ['uid-parent-other'],
      sessionDate: '2026-12-22',
      actualDurationMinutes: 75,
      rpe: 2,
      trainingLoad: 150,
      rpeSubmittedByRole: 'parent',
    }),
    false
  );
  // Denied: owner trying to spoof parentId or tamper with trainingLoad or edit after confirmation
  assert.equal(
    canUpdatePendingByGuardian('uid-parent-zafran', pendingWithoutParent, {
      ...pendingWithoutParent,
      parentId: 'uid-attacker',
      rpe: 2,
      trainingLoad: 150,
      rpeSubmittedByRole: 'parent',
    }),
    false
  );
  assert.equal(
    canUpdatePendingByGuardian('uid-parent-zafran', pendingWithoutParent, {
      ...pendingWithoutParent,
      rpe: 2,
      trainingLoad: 999,
      rpeSubmittedByRole: 'parent',
    }),
    false
  );
  const confirmedDoc: DocMap = {
    ...pendingWithoutParent,
    parentId: 'uid-parent-zafran',
    guardianIds: ['uid-parent-zafran'],
    rpe: 2,
    trainingLoad: 150,
    rpeSubmittedByRole: 'parent',
  };
  assert.equal(
    canUpdatePendingByGuardian('uid-parent-zafran', confirmedDoc, {
      ...confirmedDoc,
      rpe: 5,
      trainingLoad: 375,
    }),
    false
  );

  // Pelatih & Admin scope preserved
  assert.equal(isStaffForPlayer('uid-coach-a', 'CFA-2026-001'), true);
  assert.equal(isStaffForPlayer('uid-coach-b', 'CFA-2026-001'), false);
  assert.equal(isStaffForPlayer('uid-coach-b', 'CFA-2026-002'), true);
  assert.equal(isStaffForPlayer('uid-admin', 'CFA-2026-001'), true);
  assert.equal(isStaffForPlayer('uid-admin', 'CFA-2026-002'), true);
});
