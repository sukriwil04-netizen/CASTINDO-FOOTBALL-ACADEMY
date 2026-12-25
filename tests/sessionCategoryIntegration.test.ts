import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AttendanceRecord, Player, TrainingSession } from '../src/types/database.ts';
import {
  getCategoryFromId,
  getExplicitPlayerCategory,
  getPlayerCategoryId,
  getPlayersForTrainingSession,
  getSessionCategoryDisplayMeta,
  getSessionCategoryId,
  resolveAttendanceRecordCategory,
  resolveSessionCategory,
} from '../src/utils/playerCategories.ts';

function makePlayer(overrides: Partial<Player> & { id: string; fullName: string }): Player {
  return {
    nickname: overrides.fullName.split(' ')[0],
    birthDate: '2016-01-01',
    birthYear: 2016,
    teamId: 'team-1',
    primaryPosition: 'Gelandang',
    dominantFoot: 'Kanan',
    guardianName: 'Wali',
    guardianContact: '08123456789',
    guardianRelation: 'Ayah',
    status: 'active',
    joinDate: '2026-01-01',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeSession(overrides: Partial<TrainingSession> & { id: string }): TrainingSession {
  return {
    date: '2026-12-25',
    time: '16:00 - 17:15',
    teamId: 'all',
    coachName: 'Coach Test',
    focus: 'Dribbling',
    objective: 'Test objective',
    drillDescription: '',
    plannedDurationMinutes: 75,
    actualDurationMinutes: 75,
    equipment: 'Bola',
    status: 'scheduled',
    createdAt: '2026-12-24T00:00:00.000Z',
    ...overrides,
  };
}

describe('session category IDs & strict schedule-to-attendance integration', () => {
  it('maps canonical category reference IDs cleanly both ways', () => {
    assert.equal(getPlayerCategoryId('PRO'), 'CAT-PRO');
    assert.equal(getPlayerCategoryId('RISING'), 'CAT-RISING');
    assert.equal(getPlayerCategoryId('JUNIOR'), 'CAT-JUNIOR');
    assert.equal(getPlayerCategoryId('BEGINNER'), 'CAT-BEGINNER');
    assert.equal(getSessionCategoryId('ALL'), 'ALL');

    assert.equal(getCategoryFromId('CAT-PRO'), 'PRO');
    assert.equal(getCategoryFromId('CAT-RISING'), 'RISING');
    assert.equal(getCategoryFromId('CAT-JUNIOR'), 'JUNIOR');
    assert.equal(getCategoryFromId('CAT-BEGINNER'), 'BEGINNER');
    assert.equal(getCategoryFromId('ALL'), 'ALL');
    assert.equal(getCategoryFromId('UNKNOWN'), null);
  });

  it('strictly refuses to auto-infer category in getExplicitPlayerCategory', () => {
    const legacyNoCat = makePlayer({ id: 'P-LEGACY', fullName: 'Legacy Player', birthYear: 2012 });
    const assigned = makePlayer({
      id: 'P-PRO',
      fullName: 'Pro Player',
      birthYear: 2012,
      playerCategory: 'PRO',
    });
    assert.equal(getExplicitPlayerCategory(legacyNoCat), null);
    assert.equal(getExplicitPlayerCategory(assigned), 'PRO');
  });

  it('prefers playerCategoryId over display name when resolving session category', () => {
    const ses = makeSession({
      id: 'SES-1',
      playerCategoryId: 'CAT-RISING',
      playerCategory: 'JUNIOR', // even if stale label existed, ID wins
    });
    const resolved = resolveSessionCategory(ses);
    assert.ok(resolved);
    assert.equal(resolved.category, 'RISING');
    assert.equal(resolved.categoryId, 'CAT-RISING');
  });

  it('auto-selects only explicitly matched players and surfaces uncategorized players as warnings', () => {
    const players: Player[] = [
      makePlayer({ id: 'P-1', fullName: 'Budi', birthYear: 2012, playerCategory: 'PRO' }),
      makePlayer({ id: 'P-2', fullName: 'Andi', birthYear: 2012, playerCategory: 'PRO' }),
      makePlayer({ id: 'P-3', fullName: 'Candra', birthYear: 2014, playerCategory: 'RISING' }),
      makePlayer({ id: 'P-4', fullName: 'Deni', birthYear: 2012 }), // NO explicit category!
    ];
    const proSession = makeSession({
      id: 'SES-PRO',
      playerCategory: 'PRO',
      playerCategoryId: 'CAT-PRO',
    });

    const result = getPlayersForTrainingSession(players, proSession, []);
    assert.deepEqual(
      result.matchedPlayers.map((p) => p.id),
      ['P-1', 'P-2']
    );
    assert.deepEqual(
      result.uncategorizedPlayers.map((p) => p.id),
      ['P-4']
    );
    assert.equal(result.extraRecordedCount, 0);
  });

  it('deduplicates players and preserves historical attendees even after category change', () => {
    const players: Player[] = [
      makePlayer({ id: 'P-1', fullName: 'Budi', birthYear: 2012, playerCategory: 'PRO' }),
      makePlayer({ id: 'P-1', fullName: 'Budi Dup', birthYear: 2012, playerCategory: 'PRO' }),
      // Player moved from PRO to RISING after historical session attendance was saved
      makePlayer({ id: 'P-MOVED', fullName: 'Eko', birthYear: 2013, playerCategory: 'RISING' }),
    ];
    const history: Pick<AttendanceRecord, 'sessionId' | 'playerId'>[] = [
      { sessionId: 'SES-PRO', playerId: 'P-MOVED' },
    ];
    const proSession = makeSession({
      id: 'SES-PRO',
      playerCategory: 'PRO',
      playerCategoryId: 'CAT-PRO',
    });

    const result = getPlayersForTrainingSession(players, proSession, history);
    assert.deepEqual(
      result.matchedPlayers.map((p) => p.id),
      ['P-1', 'P-MOVED']
    );
    assert.equal(result.extraRecordedCount, 1);
  });

  it('preserves historical category snapshot on attendance records when player category changes later', () => {
    const movedPlayer = makePlayer({
      id: 'P-MOVED',
      fullName: 'Eko',
      playerCategory: 'RISING',
    });
    const historicalRecord: Pick<AttendanceRecord, 'playerCategory' | 'playerCategoryId'> = {
      playerCategory: 'PRO',
      playerCategoryId: 'CAT-PRO',
    };
    assert.equal(resolveAttendanceRecordCategory(historicalRecord, movedPlayer), 'PRO');
    assert.equal(resolveAttendanceRecordCategory({}, movedPlayer), 'RISING');
  });

  it('supports ALL academy-wide and legacy sessions without breaking display metadata', () => {
    const allSession = makeSession({
      id: 'SES-ALL',
      playerCategory: 'ALL',
      playerCategoryId: 'ALL',
    });
    const allMeta = getSessionCategoryDisplayMeta(allSession);
    assert.equal(allMeta.category, 'ALL');
    assert.equal(allMeta.shortLabel, 'SEMUA KELOMPOK');

    const legacySession = makeSession({ id: 'SES-OLD', teamId: 'team-b' });
    const legacyMeta = getSessionCategoryDisplayMeta(legacySession, 'Castindo Tim B');
    assert.equal(legacyMeta.category, 'LEGACY');
    assert.equal(legacyMeta.shortLabel, 'Castindo Tim B');
  });

  it('keeps firebase-blueprint.json and firestore.rules in parity for session and attendance category IDs', () => {
    const root = process.cwd();
    const blueprint = JSON.parse(
      fs.readFileSync(path.join(root, 'firebase-blueprint.json'), 'utf8')
    );
    const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');

    const sesProps = blueprint.entities.TrainingSession.properties;
    assert.deepEqual(sesProps.playerCategory.enum, ['ALL', 'PRO', 'RISING', 'JUNIOR', 'BEGINNER']);
    assert.deepEqual(sesProps.playerCategoryId.enum, [
      'ALL',
      'CAT-PRO',
      'CAT-RISING',
      'CAT-JUNIOR',
      'CAT-BEGINNER',
    ]);

    const attProps = blueprint.entities.AttendanceRecord.properties;
    assert.deepEqual(attProps.playerCategory.enum, ['PRO', 'RISING', 'JUNIOR', 'BEGINNER']);
    assert.deepEqual(attProps.playerCategoryId.enum, [
      'CAT-PRO',
      'CAT-RISING',
      'CAT-JUNIOR',
      'CAT-BEGINNER',
    ]);
    assert.deepEqual(attProps.sessionCategory.enum, ['ALL', 'PRO', 'RISING', 'JUNIOR', 'BEGINNER']);
    assert.deepEqual(attProps.sessionCategoryId.enum, [
      'ALL',
      'CAT-PRO',
      'CAT-RISING',
      'CAT-JUNIOR',
      'CAT-BEGINNER',
    ]);

    assert.match(rules, /'playerCategoryId'/);
    assert.match(rules, /'sessionCategoryId'/);
    assert.match(rules, /\['ALL',\s*'CAT-PRO',\s*'CAT-RISING',\s*'CAT-JUNIOR',\s*'CAT-BEGINNER'\]/);
  });
});
