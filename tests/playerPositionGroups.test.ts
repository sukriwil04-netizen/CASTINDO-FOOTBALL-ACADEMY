import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  classifyPlayerPositionGroup,
  deduplicatePlayersById,
  groupPlayersByPosition,
  playerMatchesAttendanceSearch,
  resolvePlayerBirthYear,
} from '../src/utils/playerPositionGroups.ts';
import type { Player } from '../src/types/database.ts';

function makePlayer(overrides: Partial<Player> & Pick<Player, 'id' | 'fullName' | 'primaryPosition'>): Player {
  return {
    nickname: overrides.fullName.split(' ')[0],
    birthDate: '2016-01-01',
    birthYear: 2016,
    teamId: 'team-cfa-u11',
    status: 'active',
    ...overrides,
  } as Player;
}

const SAMPLE_14_PLAYERS: Player[] = [
  makePlayer({ id: 'CFA-2026-3506031', fullName: 'Muhammad Zioasfa Aldebaran', nickname: 'Zio', primaryPosition: 'Penyerang Sayap', birthYear: 2016 }),
  makePlayer({ id: 'CFA-2026-3506032', fullName: 'Muhammad Zielazka Alfaeyza', nickname: 'Ziel', primaryPosition: 'Gelandang Tengah (Central Midfield)', birthYear: 2017 }),
  makePlayer({ id: 'CFA-2026-3506033', fullName: 'Adskhan fawwaz wardani', nickname: 'Adskhan', primaryPosition: 'Bek Sayap Kiri (Left Back)', birthYear: 2016 }),
  makePlayer({ id: 'CFA-2026-3506034', fullName: 'Muhammad Zafran Azka Wardhana', nickname: 'Azka', primaryPosition: 'Penyerang Sayap (Winger)', birthYear: 2015 }),
  makePlayer({ id: 'CFA-2026-3506035', fullName: 'Nando Pradipta', nickname: 'Nando', primaryPosition: 'Bek Tengah (Center Back)', birthYear: 2015 }),
  makePlayer({ id: 'CFA-2026-3506037', fullName: 'Muhammad Rafif Atta Wardhana', nickname: 'Atta', primaryPosition: 'Penyerang Tengah (Striker)', birthYear: 2019 }),
  makePlayer({ id: 'CFA-2026-3506038', fullName: 'Fatih Izzulhaq Dyraputra', nickname: 'Izzul', primaryPosition: 'Penyerang Sayap (Winger)', birthYear: 2016 }),
  makePlayer({ id: 'CFA-2026-3506039', fullName: 'Gilang Novian jaya', nickname: 'Gilang', primaryPosition: 'Bek Tengah', birthYear: 2016 }),
  makePlayer({ id: 'CFA-2026-3506040', fullName: 'Raka Pratama', nickname: 'Raka', primaryPosition: 'Kiper (Goalkeeper)', birthYear: 2015 }),
  makePlayer({ id: 'CFA-2026-3506041', fullName: 'Bima Sakti', nickname: 'Bima', primaryPosition: 'Penjaga Gawang', birthYear: 2016 }),
  makePlayer({ id: 'CFA-2026-3506042', fullName: 'Dimas Saputra', nickname: 'Dimas', primaryPosition: 'Bek Sayap Kanan (Right Back)', birthYear: 2017 }),
  makePlayer({ id: 'CFA-2026-3506043', fullName: 'Fajar Hidayat', nickname: 'Fajar', primaryPosition: 'Gelandang Bertahan (Defensive Midfield)', birthYear: 2015 }),
  makePlayer({ id: 'CFA-2026-3506044', fullName: 'Arga Mahendra', nickname: 'Arga', primaryPosition: 'Gelandang Serang (Attacking Midfield)', birthYear: 2016 }),
  makePlayer({ id: 'CFA-2026-3506045', fullName: 'Candra Wijaya', nickname: 'Candra', primaryPosition: 'Gelandang Tengah (Central Midfield)', birthYear: 2017 }),
];

test('classifyPlayerPositionGroup maps all canonical CFA positions accurately', () => {
  assert.equal(classifyPlayerPositionGroup('Kiper (Goalkeeper)'), 'goalkeeper');
  assert.equal(classifyPlayerPositionGroup('Penjaga Gawang'), 'goalkeeper');
  assert.equal(classifyPlayerPositionGroup('GK'), 'goalkeeper');

  assert.equal(classifyPlayerPositionGroup('Bek Tengah (Center Back)'), 'defender');
  assert.equal(classifyPlayerPositionGroup('Bek Sayap Kiri (Left Back)'), 'defender');
  assert.equal(classifyPlayerPositionGroup('Bek Sayap Kanan (Right Back)'), 'defender');
  assert.equal(classifyPlayerPositionGroup('CB'), 'defender');

  // Critical ordering: defensive/attacking midfield must stay midfielder, NOT defender/forward
  assert.equal(classifyPlayerPositionGroup('Gelandang Bertahan (Defensive Midfield)'), 'midfielder');
  assert.equal(classifyPlayerPositionGroup('Gelandang Serang (Attacking Midfield)'), 'midfielder');
  assert.equal(classifyPlayerPositionGroup('Gelandang Tengah (Central Midfield)'), 'midfielder');

  assert.equal(classifyPlayerPositionGroup('Penyerang Tengah (Striker)'), 'forward');
  assert.equal(classifyPlayerPositionGroup('Penyerang Sayap (Winger)'), 'forward');
  assert.equal(classifyPlayerPositionGroup('Penyerang Sayap'), 'forward');

  // Defensive fallback so no athlete is hidden
  assert.equal(classifyPlayerPositionGroup('All-Rounder'), 'other');
  assert.equal(classifyPlayerPositionGroup(''), 'other');
  assert.equal(classifyPlayerPositionGroup(undefined), 'other');
});

test('groupPlayersByPosition preserves all 14 athletes with zero duplicates and alphabetical order', () => {
  const duplicatedInput = [...SAMPLE_14_PLAYERS, SAMPLE_14_PLAYERS[0], SAMPLE_14_PLAYERS[4]];
  assert.equal(deduplicatePlayersById(duplicatedInput).length, 14);

  const groups = groupPlayersByPosition(duplicatedInput);
  assert.deepEqual(
    groups.map((g) => g.key),
    ['goalkeeper', 'defender', 'midfielder', 'forward']
  );

  const flattenedIds = groups.flatMap((g) => g.players.map((p) => p.id));
  assert.equal(flattenedIds.length, 14);
  assert.equal(new Set(flattenedIds).size, 14);

  const byKey = new Map(groups.map((g) => [g.key, g.players]));
  assert.equal(byKey.get('goalkeeper')?.length, 2);
  assert.equal(byKey.get('defender')?.length, 4);
  assert.equal(byKey.get('midfielder')?.length, 4);
  assert.equal(byKey.get('forward')?.length, 4);

  for (const group of groups) {
    const names = group.players.map((p) => p.fullName);
    const sortedNames = [...names].sort((a, b) =>
      a.localeCompare(b, 'id', { sensitivity: 'base' })
    );
    assert.deepEqual(names, sortedNames, `Group ${group.key} should be sorted alphabetically`);
  }
});

test('playerMatchesAttendanceSearch supports full name, nickname, and athlete ID', () => {
  const azka = SAMPLE_14_PLAYERS[3];
  assert.equal(playerMatchesAttendanceSearch(azka, 'zafran'), true);
  assert.equal(playerMatchesAttendanceSearch(azka, 'AZKA'), true);
  assert.equal(playerMatchesAttendanceSearch(azka, '3506034'), true);
  assert.equal(playerMatchesAttendanceSearch(azka, 'CFA-2026-3506034'), true);
  assert.equal(playerMatchesAttendanceSearch(azka, 'bima'), false);
  assert.equal(playerMatchesAttendanceSearch(azka, '   '), true);
});

test('resolvePlayerBirthYear extracts year from birthYear or birthDate fallback', () => {
  assert.equal(resolvePlayerBirthYear({ birthYear: 2016, birthDate: '2015-05-10' }), 2016);
  assert.equal(resolvePlayerBirthYear({ birthYear: 0, birthDate: '2017-09-21' }), 2017);
  assert.equal(resolvePlayerBirthYear({ birthYear: 0, birthDate: '' }), null);
});

test('groupPlayersByPosition shows other group only when unrecognized positions exist', () => {
  const withUnknown = [
    ...SAMPLE_14_PLAYERS,
    makePlayer({ id: 'CFA-2026-9999999', fullName: 'Zaki Uji', primaryPosition: 'Utility' }),
  ];
  const groups = groupPlayersByPosition(withUnknown);
  assert.equal(groups.at(-1)?.key, 'other');
  assert.equal(groups.at(-1)?.players.length, 1);
});

test('AttendanceView wires all redesigned Daftar Pemain controls and preserves attendance saving', () => {
  const source = fs.readFileSync(
    path.resolve(process.cwd(), 'src/views/AttendanceView.tsx'),
    'utf8'
  );

  // Required summary metrics
  for (const label of [
    'Total Atlet',
    'Sudah Diabsen',
    'Belum Diabsen',
    'Hadir',
    'Terlambat',
    'Izin',
    'Sakit',
    'Absen',
  ]) {
    assert.ok(source.includes(label), `Missing summary/filter label: ${label}`);
  }

  // Accordion & search controls
  assert.ok(source.includes('Buka Semua'), 'Missing Buka Semua button');
  assert.ok(source.includes('Tutup Semua'), 'Missing Tutup Semua button');
  assert.ok(source.includes('forceExpandMatches'), 'Search/filter must auto-expand closed groups');
  assert.ok(source.includes('groupPlayersByPosition'), 'Must use dynamic position grouping helper');
  assert.ok(source.includes('playerMatchesAttendanceSearch'), 'Must use search helper');
  assert.ok(source.includes('onClick={handleSave}'), 'Must preserve attendance save handler');
  assert.ok(source.includes('Catatan kehadiran'), 'Must preserve notes input');
});
