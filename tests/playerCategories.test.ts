import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PLAYER_CATEGORIES,
  PLAYER_CATEGORY_META,
  isValidPlayerCategory,
  inferPlayerCategory,
  resolvePlayerCategory,
  isBirthYearInCategoryRange,
  countPlayersByCategory,
} from '../src/utils/playerCategories.ts';

describe('playerCategories utility', () => {
  it('exposes the 4 official CFA player categories in order', () => {
    assert.deepEqual(PLAYER_CATEGORIES, ['PRO', 'RISING', 'JUNIOR', 'BEGINNER']);
    assert.equal(PLAYER_CATEGORY_META.PRO.birthYearLabel, '2012');
    assert.equal(PLAYER_CATEGORY_META.RISING.birthYearLabel, '2014–2015');
    assert.equal(PLAYER_CATEGORY_META.JUNIOR.birthYearLabel, '2016–2017');
    assert.equal(PLAYER_CATEGORY_META.BEGINNER.birthYearLabel, '2016–2020');
  });

  it('validates allowed category values strictly', () => {
    assert.equal(isValidPlayerCategory('PRO'), true);
    assert.equal(isValidPlayerCategory('RISING'), true);
    assert.equal(isValidPlayerCategory('JUNIOR'), true);
    assert.equal(isValidPlayerCategory('BEGINNER'), true);
    assert.equal(isValidPlayerCategory('ELITE'), false);
    assert.equal(isValidPlayerCategory(''), false);
    assert.equal(isValidPlayerCategory(undefined), false);
  });

  it('infers categories non-destructively for legacy players by birth year and experience', () => {
    assert.equal(inferPlayerCategory(2012), 'PRO');
    assert.equal(inferPlayerCategory(2014), 'RISING');
    assert.equal(inferPlayerCategory(2015), 'RISING');
    assert.equal(inferPlayerCategory(2016), 'JUNIOR');
    assert.equal(inferPlayerCategory(2017, '1 tahun SSB'), 'JUNIOR');
    assert.equal(inferPlayerCategory(2016, 'Pemula / baru mulai'), 'BEGINNER');
    assert.equal(inferPlayerCategory(2017, 'Belum pernah'), 'BEGINNER');
    assert.equal(inferPlayerCategory(2018), 'BEGINNER');
    assert.equal(inferPlayerCategory(2020), 'BEGINNER');
  });

  it('honors explicit Firestore playerCategory over inferred birth year', () => {
    const moved = resolvePlayerCategory({
      playerCategory: 'PRO',
      birthYear: 2016,
      playingExperience: 'Pemula',
    });
    assert.equal(moved.category, 'PRO');
    assert.equal(moved.source, 'manual');

    const legacy = resolvePlayerCategory({
      birthYear: 2015,
    });
    assert.equal(legacy.category, 'RISING');
    assert.equal(legacy.source, 'auto');
  });

  it('checks birth year range overlap accurately for 2016-2017', () => {
    assert.equal(isBirthYearInCategoryRange(2012, 'PRO'), true);
    assert.equal(isBirthYearInCategoryRange(2014, 'PRO'), false);
    assert.equal(isBirthYearInCategoryRange(2014, 'RISING'), true);
    assert.equal(isBirthYearInCategoryRange(2015, 'RISING'), true);
    assert.equal(isBirthYearInCategoryRange(2016, 'JUNIOR'), true);
    assert.equal(isBirthYearInCategoryRange(2017, 'JUNIOR'), true);
    assert.equal(isBirthYearInCategoryRange(2016, 'BEGINNER'), true);
    assert.equal(isBirthYearInCategoryRange(2017, 'BEGINNER'), true);
    assert.equal(isBirthYearInCategoryRange(2020, 'BEGINNER'), true);
    assert.equal(isBirthYearInCategoryRange(2015, 'BEGINNER'), false);
  });

  it('counts players across all four categories without dropping legacy players', () => {
    const counts = countPlayersByCategory([
      { birthYear: 2012 },
      { birthYear: 2014 },
      { birthYear: 2015 },
      { birthYear: 2016, playingExperience: '1 tahun' },
      { birthYear: 2017, playingExperience: 'Pemula' },
      { birthYear: 2019 },
      { birthYear: 2016, playerCategory: 'RISING' },
    ]);
    assert.deepEqual(counts, {
      PRO: 1,
      RISING: 3,
      JUNIOR: 1,
      BEGINNER: 2,
    });
  });

  it('keeps firebase-blueprint.json and firestore.rules in parity for playerCategory', () => {
    const root = process.cwd();
    const blueprint = JSON.parse(
      fs.readFileSync(path.join(root, 'firebase-blueprint.json'), 'utf8')
    );
    const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');

    const bpProp = blueprint.entities.Player.properties.playerCategory;
    assert.ok(bpProp, 'Player.playerCategory missing in firebase-blueprint.json');
    assert.deepEqual(bpProp.enum, ['PRO', 'RISING', 'JUNIOR', 'BEGINNER']);

    assert.match(rules, /'playerCategory'/);
    assert.match(rules, /\['PRO',\s*'RISING',\s*'JUNIOR',\s*'BEGINNER'\]/);
  });
});
