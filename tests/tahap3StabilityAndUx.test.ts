import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { formatUserErrorMessage } from '../src/utils/errorFormatter.ts';
import { buildCsvContent, escapeCsvCell } from '../src/utils/csvUtils.ts';
import {
  DEFAULT_MAX_DATA_URL_LENGTH,
  MAX_FIRESTORE_PHOTO_CHARS,
  isSafeImageUrl,
  validateCustomImageUrl,
} from '../src/utils/imageUtils.ts';
import {
  clampSessionMinutes,
  normalizeBirthYear,
  validateBirthDate,
} from '../src/utils/formatters.ts';

test('formatUserErrorMessage converts raw Firestore JSON telemetry into polite Indonesian UI text', () => {
  const permissionErr = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'write',
      path: 'players/CFA-2026-001',
      authInfo: { userId: 'uid-123' },
    })
  );
  const formattedPerm = formatUserErrorMessage(permissionErr);
  assert.ok(!formattedPerm.includes('{'), 'Must never expose raw JSON telemetry');
  assert.match(formattedPerm, /Akses ditolak/i);

  const offlineErr = new Error(
    JSON.stringify({
      error: 'Failed to get document because the client is offline.',
      operationType: 'get',
      path: 'users/uid-123',
    })
  );
  const formattedOffline = formatUserErrorMessage(offlineErr);
  assert.ok(!formattedOffline.includes('{'));
  assert.match(formattedOffline, /offline|koneksi/i);

  const quotaErr = new Error(
    JSON.stringify({
      error: 'resource-exhausted: maximum document size exceeded',
      operationType: 'update',
      path: 'players/CFA-2026-001',
    })
  );
  const formattedQuota = formatUserErrorMessage(quotaErr);
  assert.match(formattedQuota, /batas|ukuran/i);
});

test('formatUserErrorMessage translates Firebase Auth error codes & preserves readable Indonesian domain messages', () => {
  const popupClosed = { code: 'auth/popup-closed-by-user', message: 'Firebase: Error (auth/popup-closed-by-user).' };
  assert.match(formatUserErrorMessage(popupClosed), /ditutup/i);

  const networkFailed = { code: 'auth/network-request-failed', message: 'Network error' };
  assert.match(formatUserErrorMessage(networkFailed), /internet|jaringan/i);

  const domainErr = new Error('Kode undangan "INV-123" sudah pernah digunakan.');
  assert.equal(formatUserErrorMessage(domainErr), 'Kode undangan "INV-123" sudah pernah digunakan.');
});

test('csvUtils safely escapes quotes, neutralizes formula injection, and includes UTF-8 BOM', () => {
  assert.equal(escapeCsvCell('Budi "Si Cepat"'), '"Budi ""Si Cepat"""');
  assert.equal(escapeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
  assert.equal(escapeCsvCell('+SUM(A1:A5)'), '"\'+SUM(A1:A5)"');
  assert.equal(escapeCsvCell('@evil()'), '"\'@evil()"');
  assert.equal(escapeCsvCell('-cmd'), '"\'-cmd"');
  // Pure negative numbers (e.g., TSB metrics) remain valid numbers
  assert.equal(escapeCsvCell(-12.5), '"-12.5"');

  const csv = buildCsvContent([
    ['Nama', 'Catatan'],
    ['Reza, Jr', '=1+1'],
  ]);
  assert.ok(csv.startsWith('\uFEFF'), 'CSV should begin with UTF-8 BOM');
  assert.ok(csv.includes('"Reza, Jr","\'=1+1"'));
});

test('imageUtils enforces Firestore 300KB ceiling and safe URL schemes', () => {
  assert.ok(DEFAULT_MAX_DATA_URL_LENGTH < MAX_FIRESTORE_PHOTO_CHARS);
  assert.equal(MAX_FIRESTORE_PHOTO_CHARS, 300_000);

  assert.equal(isSafeImageUrl('https://example.com/photo.jpg'), true);
  assert.equal(isSafeImageUrl('http://localhost:3000/logo.png'), true);
  assert.equal(isSafeImageUrl('/logo.png'), true);
  assert.equal(isSafeImageUrl('data:image/jpeg;base64,abc123=='), true);
  assert.equal(isSafeImageUrl(''), true);

  // Unsafe schemes & oversized payloads rejected cleanly
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:text/html;base64,PHNjcmlwdD4='), false);
  const oversized = `data:image/jpeg;base64,${'A'.repeat(MAX_FIRESTORE_PHOTO_CHARS + 50)}`;
  const oversizedCheck = validateCustomImageUrl(oversized);
  assert.equal(oversizedCheck.valid, false);
  assert.match(oversizedCheck.reason || '', /300 KB/i);
});

test('formatters validateBirthDate, normalizeBirthYear, and clampSessionMinutes enforce Firestore bounds', () => {
  assert.equal(validateBirthDate('2016-05-12').valid, true);
  assert.equal(validateBirthDate('').valid, false);
  assert.equal(validateBirthDate('1985-01-01').valid, false);
  assert.equal(validateBirthDate('2099-01-01').valid, false);
  assert.equal(validateBirthDate('not-a-date').valid, false);

  const curYear = new Date().getFullYear();
  assert.equal(normalizeBirthYear('2017-08-20'), 2017);
  assert.ok(normalizeBirthYear('1950-01-01') >= 1990 && normalizeBirthYear('1950-01-01') <= curYear);

  assert.equal(clampSessionMinutes(75), 75);
  assert.equal(clampSessionMinutes(-20), 0);
  assert.equal(clampSessionMinutes(999), 300);
  assert.equal(clampSessionMinutes(NaN, 60), 60);
});

test('Tahap 3 structural safeguards exist in firestoreDb.ts & firebase.ts bootstrap', () => {
  const dbSource = fs.readFileSync(path.resolve('src/services/firestoreDb.ts'), 'utf-8');
  const fbSource = fs.readFileSync(path.resolve('src/lib/firebase.ts'), 'utf-8');

  // Chunked batching helpers prevent 500-write batch limit failures
  assert.match(dbSource, /BATCH_CHUNK_SIZE\s*=\s*400/);
  assert.match(dbSource, /async function commitSetOpsInChunks/);
  assert.match(dbSource, /async function commitDeleteDocsInChunks/);

  // Idempotency & field allowlist guards
  assert.match(dbSource, /reg\.status === 'approved' && reg\.approvedPlayerId/);
  assert.match(dbSource, /ALLOWED_IDENTITY_CHANGE_FIELDS/);

  // Atomic invite code redemption + link request batch
  assert.match(dbSource, /if \(inv\.isUsed !== false\)/);
  assert.match(dbSource, /batch\.update\(doc\(db, 'parentInviteCodes', cleanCode\)/);

  // Firebase error & boot connection integrity preserved
  assert.match(fbSource, /export function handleFirestoreError/);
  assert.match(fbSource, /getDocFromServer\(doc\(db, 'test', 'connection'\)\)/);
});
