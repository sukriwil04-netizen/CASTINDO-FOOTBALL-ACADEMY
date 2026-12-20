import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyBoardEase,
  buildFormationPresetElements,
  clampBoardCoord,
  cloneFrameElements,
  formatTrainingDateParen,
  interpolateBoardElements,
} from '../src/utils/coachBoardUtils.ts';
import { AREA_TOOL_ITEMS, LINE_TOOL_ITEMS } from '../src/components/coach-board/CoachBoardPanels.tsx';
import { EQUIPMENT_CATALOG } from '../src/components/coach-board/EquipmentGlyphs.tsx';
import {
  NEW_MODAL_PITCH_LAYOUTS,
  PITCH_PRESETS,
} from '../src/components/coach-board/PitchBackground.tsx';
import type { CoachBoardElement } from '../src/types/database.ts';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
}

test('1. Katalog alat Coach Board mencakup 17 gaya garis, 8 area, 60 peralatan, dan 8 lapangan (6 layout New Modal)', () => {
  assert.equal(LINE_TOOL_ITEMS.length, 17, 'Harus menyediakan seluruh 17 gaya garis taktik');
  assert.equal(AREA_TOOL_ITEMS.length, 8, 'Harus menyediakan seluruh 8 bentuk zona area');
  assert.equal(EQUIPMENT_CATALOG.length, 60, 'Harus menyediakan tepat 60 ikon peralatan latihan');
  assert.equal(PITCH_PRESETS.length, 8, 'Harus menyediakan 8 variasi lapangan');
  assert.equal(NEW_MODAL_PITCH_LAYOUTS.length, 6, 'Harus menyediakan 6 layout visual lapangan pada modal New');
  assert.equal(formatTrainingDateParen('2026-10-14T08:00:00Z'), '(14.10.2026)');

  const uniqueEqIds = new Set(EQUIPMENT_CATALOG.map((e) => e.id));
  assert.equal(uniqueEqIds.size, 60, 'Setiap ID peralatan harus unik');
});

test('2. interpolateBoardElements menginterpolasi posisi pemain, peralatan, dan node formasi secara halus', () => {
  const fromElements: CoachBoardElement[] = [
    {
      id: 'p1',
      kind: 'player',
      variant: 'circle',
      x: 100,
      y: 200,
      number: 9,
      color: '#1D4E89',
      outlineColor: '#FFFFFF',
      scale: 1,
      opacity: 1,
    },
    {
      id: 'eq1',
      kind: 'equipment',
      equipment: 'ball_classic',
      x: 120,
      y: 220,
      scale: 1,
      rotation: 0,
      opacity: 1,
    },
    {
      id: 'fm1',
      kind: 'formation',
      style: 'triangle3',
      nodes: [
        { id: 'n1', x: 200, y: 100 },
        { id: 'n2', x: 150, y: 200 },
        { id: 'n3', x: 250, y: 200 },
      ],
      lineColor: '#2563EB',
      outlineColor: '#FFFFFF',
      fillColor: '#2563EB',
      opacity: 1,
    },
  ];

  const toElements: CoachBoardElement[] = [
    {
      id: 'p1',
      kind: 'player',
      variant: 'circle',
      x: 300,
      y: 400,
      number: 9,
      color: '#1D4E89',
      outlineColor: '#FFFFFF',
      scale: 1,
      opacity: 1,
    },
    {
      id: 'eq1',
      kind: 'equipment',
      equipment: 'ball_classic',
      x: 320,
      y: 420,
      scale: 1,
      rotation: 180,
      opacity: 1,
    },
    {
      id: 'fm1',
      kind: 'formation',
      style: 'triangle3',
      nodes: [
        { id: 'n1', x: 400, y: 200 },
        { id: 'n2', x: 350, y: 300 },
        { id: 'n3', x: 450, y: 300 },
      ],
      lineColor: '#2563EB',
      outlineColor: '#FFFFFF',
      fillColor: '#2563EB',
      opacity: 1,
    },
  ];

  const midLinear = interpolateBoardElements(fromElements, toElements, 0.5, 'linear');
  assert.equal((midLinear[0] as Extract<CoachBoardElement, { kind: 'player' }>).x, 200);
  assert.equal((midLinear[0] as Extract<CoachBoardElement, { kind: 'player' }>).y, 300);
  assert.equal((midLinear[1] as Extract<CoachBoardElement, { kind: 'equipment' }>).rotation, 90);
  assert.equal((midLinear[2] as Extract<CoachBoardElement, { kind: 'formation' }>).nodes[0].x, 300);

  assert.equal(applyBoardEase(0, 'ease-in-out'), 0);
  assert.equal(applyBoardEase(1, 'ease-in-out'), 1);
  assert.ok(applyBoardEase(0.5, 'ease-out') > 0.5);
});

test('3. Preset formasi, cloneFrameElements, dan clampBoardCoord bekerja terisolasi', () => {
  const preset7v7 = buildFormationPresetElements('7v7_231');
  assert.equal(preset7v7.filter((e) => e.kind === 'player').length, 7);

  const presetRondo = buildFormationPresetElements('rondo_4v2');
  assert.equal(presetRondo.filter((e) => e.kind === 'player').length, 6);
  assert.equal(presetRondo.filter((e) => e.kind === 'area').length, 1);

  const cloned = cloneFrameElements(preset7v7);
  (cloned[0] as Extract<CoachBoardElement, { kind: 'player' }>).x = 999;
  assert.notEqual(
    (preset7v7[0] as Extract<CoachBoardElement, { kind: 'player' }>).x,
    999,
    'cloneFrameElements harus menghasilkan salinan independen'
  );

  const clamped = clampBoardCoord(-50, 9999);
  assert.equal(clamped.x, 12);
  assert.equal(clamped.y, 550.5);
});

test('4. CoachBoard terproteksi di blueprint, firestore.rules, dan dikecualikan dari akun Orang Tua', () => {
  const blueprint = JSON.parse(readProjectFile('firebase-blueprint.json'));
  const rulesSource = readProjectFile('firestore.rules');
  const sidebarSrc = readProjectFile('src/components/navigation/Sidebar.tsx');
  const appSrc = readProjectFile('src/App.tsx');
  const firestoreDbSrc = readProjectFile('src/services/firestoreDb.ts');

  assert.ok(blueprint.entities.CoachBoard, 'Blueprint harus memiliki entity CoachBoard');
  assert.ok(blueprint.firestore['/coachBoards/{boardId}'], 'Blueprint harus memiliki path /coachBoards/{boardId}');
  assert.match(rulesSource, /function isValidCoachBoard\(data\)/);
  assert.match(rulesSource, /match \/coachBoards\/\{boardId\}/);

  // Parent exclusion checks
  assert.ok(
    appSrc.includes("const allowedParentTabs: NavTab[] = ['parent-dashboard', 'how-academy-works', 'settings'];"),
    'Parent tabs whitelist tidak boleh menyertakan coach-board'
  );
  assert.match(appSrc, /\{currentTab === 'coach-board' && !isParent && <CoachBoardView \/>\}/);
  assert.ok(sidebarSrc.includes("id: 'coach-board' as NavTab"));
  assert.match(firestoreDbSrc, /if \(isAdminUser \|\| isCoachUser\)[\s\S]*collection\(db, 'coachBoards'\)/);

  const coachBoardHomeSrc = readProjectFile('src/components/coach-board/CoachBoardHome.tsx');
  const coachBoardViewSrc = readProjectFile('src/views/CoachBoardView.tsx');
  assert.ok(coachBoardHomeSrc.includes('#0F2744') && coachBoardHomeSrc.includes('#1D4E89'));
  assert.ok(coachBoardViewSrc.includes('#0F2744') && coachBoardViewSrc.includes('#38BDF8'));
});

