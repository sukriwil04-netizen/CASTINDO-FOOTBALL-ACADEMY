import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ALL_GROUPS_LABEL,
  COACH_ASSIGNMENT_OPTIONS,
  formatCoachAssignmentLabel,
  formatPlayerCategoryLabel,
  getCoachAssignmentCategory,
  getSessionCategoryDisplayMeta,
  isCategoryCoachAssignment,
  isLegacyCoachAssignment,
  resolveCoachScope,
} from '../src/utils/playerCategories.ts';

test('COACH_ASSIGNMENT_OPTIONS exposes exact 5 official options in order', () => {
  assert.deepEqual(
    COACH_ASSIGNMENT_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
    [
      { value: 'all', label: 'Semua Kelompok (Seluruh Akademi)' },
      { value: 'CAT-PRO', label: 'PRO (2012)' },
      { value: 'CAT-RISING', label: 'RISING (2014–2015)' },
      { value: 'CAT-JUNIOR', label: 'JUNIOR (2016–2017)' },
      { value: 'CAT-BEGINNER', label: 'BEGINNER (2016–2020)' },
    ]
  );
  assert.equal(ALL_GROUPS_LABEL, 'Semua Kelompok (Seluruh Akademi)');
  assert.equal(formatPlayerCategoryLabel('PRO'), 'PRO (2012)');
  assert.equal(formatPlayerCategoryLabel('RISING'), 'RISING (2014–2015)');
  assert.equal(formatPlayerCategoryLabel('JUNIOR'), 'JUNIOR (2016–2017)');
  assert.equal(formatPlayerCategoryLabel('BEGINNER'), 'BEGINNER (2016–2020)');
});

test('getSessionCategoryDisplayMeta formats session labels consistently as PRO (2012)', () => {
  assert.equal(
    getSessionCategoryDisplayMeta({ playerCategory: 'PRO', playerCategoryId: 'CAT-PRO', teamId: 'all' }).label,
    'PRO (2012)'
  );
  assert.equal(
    getSessionCategoryDisplayMeta({ playerCategory: 'RISING', playerCategoryId: 'CAT-RISING', teamId: 'all' }).label,
    'RISING (2014–2015)'
  );
  assert.equal(
    getSessionCategoryDisplayMeta({ playerCategory: 'JUNIOR', playerCategoryId: 'CAT-JUNIOR', teamId: 'all' }).label,
    'JUNIOR (2016–2017)'
  );
  assert.equal(
    getSessionCategoryDisplayMeta({ playerCategory: 'BEGINNER', playerCategoryId: 'CAT-BEGINNER', teamId: 'all' }).label,
    'BEGINNER (2016–2020)'
  );
});

test('category vs legacy coach assignment detection works accurately', () => {
  assert.equal(isCategoryCoachAssignment('CAT-PRO'), true);
  assert.equal(isCategoryCoachAssignment('CAT-RISING'), true);
  assert.equal(isCategoryCoachAssignment('CAT-JUNIOR'), true);
  assert.equal(isCategoryCoachAssignment('CAT-BEGINNER'), true);
  assert.equal(isCategoryCoachAssignment('all'), false);
  assert.equal(isCategoryCoachAssignment('team-b'), false);

  assert.equal(isLegacyCoachAssignment('team-b'), true);
  assert.equal(isLegacyCoachAssignment('team-u11-u12'), true);
  assert.equal(isLegacyCoachAssignment('all'), false);
  assert.equal(isLegacyCoachAssignment(''), false);
  assert.equal(isLegacyCoachAssignment('CAT-PRO'), false);

  assert.equal(getCoachAssignmentCategory('CAT-RISING'), 'RISING');
  assert.equal(getCoachAssignmentCategory('team-a'), null);

  const sampleTeams = [{ id: 'team-b', name: 'Castindo Tim B (U-8/U-9)' }];
  assert.equal(formatCoachAssignmentLabel('all', sampleTeams), 'Semua Kelompok (Seluruh Akademi)');
  assert.equal(formatCoachAssignmentLabel('CAT-JUNIOR', sampleTeams), 'JUNIOR (2016–2017)');
  assert.equal(formatCoachAssignmentLabel('team-b', sampleTeams), 'Castindo Tim B (U-8/U-9)');
});

test('resolveCoachScope separates category scope from legacy team scope and never scopes admins', () => {
  assert.deepEqual(resolveCoachScope({ role: 'admin', assignedTeamId: 'CAT-PRO' }), {
    isScoped: false,
    rawScope: 'CAT-PRO',
    categoryId: null,
    category: null,
    legacyTeamId: null,
  });

  assert.deepEqual(resolveCoachScope({ role: 'head_coach', assignedTeamId: 'all' }), {
    isScoped: false,
    rawScope: 'all',
    categoryId: null,
    category: null,
    legacyTeamId: null,
  });

  assert.deepEqual(resolveCoachScope({ role: 'head_coach', assignedTeamId: 'CAT-PRO' }), {
    isScoped: true,
    rawScope: 'CAT-PRO',
    categoryId: 'CAT-PRO',
    category: 'PRO',
    legacyTeamId: null,
  });

  assert.deepEqual(resolveCoachScope({ role: 'assistant_coach', assignedTeamId: 'team-b' }), {
    isScoped: true,
    rawScope: 'team-b',
    categoryId: null,
    category: null,
    legacyTeamId: 'team-b',
  });
});

test('firestore.rules and firebase-blueprint.json support category coach assignment scoping', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf-8');
  assert.match(rules, /function isCategoryAssignment\(val\)/);
  assert.match(rules, /function staffHasPlayerAccess\(playerData\)/);
  assert.match(rules, /function staffCanReadSessionCategory\(sessionData\)/);
  assert.match(rules, /function staffCanWriteSessionCategory\(sessionData\)/);
  assert.match(rules, /incoming\(\)\.get\('playerCategory', ''\) == existing\(\)\.get\('playerCategory', ''\)/);

  const blueprint = fs.readFileSync('firebase-blueprint.json', 'utf-8');
  assert.match(blueprint, /CAT-PRO/);
  assert.match(blueprint, /CAT-RISING/);
  assert.match(blueprint, /CAT-JUNIOR/);
  assert.match(blueprint, /CAT-BEGINNER/);
});
