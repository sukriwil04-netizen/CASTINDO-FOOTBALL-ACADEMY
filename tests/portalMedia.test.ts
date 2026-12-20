import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_PORTAL_SLIDE_INTERVAL_SEC,
  PORTAL_MEDIA_SLOTS,
  buildResolvedPortalMediaWithDefaults,
  normalizeSlideIntervalSec,
} from '../src/utils/portalMediaResolver.ts';

const TEST_DEFAULTS = {
  photo1: '/default-1.jpg',
  photo2: '/default-2.jpg',
  photo3: '/default-3.jpg',
  photo4: '/default-4.jpg',
};

test('1. PortalMedia resolver returns 4 active default slides and bounds slideIntervalSec safely', () => {
  assert.equal(PORTAL_MEDIA_SLOTS.length, 4);
  assert.equal(normalizeSlideIntervalSec(undefined), DEFAULT_PORTAL_SLIDE_INTERVAL_SEC);
  assert.equal(normalizeSlideIntervalSec(1), 4);
  assert.equal(normalizeSlideIntervalSec(99), 20);
  assert.equal(normalizeSlideIntervalSec(8.4), 8);

  const resolved = buildResolvedPortalMediaWithDefaults(TEST_DEFAULTS, {});
  assert.equal(resolved.activeSlides.length, 4);
  assert.equal(resolved.slideIntervalSec, 6);
  assert.deepEqual(
    resolved.activeSlides.map((s) => s.url),
    ['/default-1.jpg', '/default-2.jpg', '/default-3.jpg', '/default-4.jpg']
  );
});

test('2. PortalMedia resolver filters disabled slides, rejects unsafe URLs, and honors focal presets', () => {
  const resolved = buildResolvedPortalMediaWithDefaults(TEST_DEFAULTS, {
    photo1: 'https://cdn.example.com/stadium-1.jpg',
    photo2: 'javascript:alert(1)',
    pos1: 'top',
    enabled1: true,
    enabled2: false,
    enabled3: true,
    enabled4: false,
    slideIntervalSec: 12,
  });

  assert.equal(resolved.values.photo1, 'https://cdn.example.com/stadium-1.jpg');
  assert.equal(resolved.values.photo2, '/default-2.jpg');
  assert.equal(resolved.positions.photo1, 'top');
  assert.equal(resolved.slideIntervalSec, 12);
  assert.equal(resolved.activeSlides.length, 2);
  assert.equal(resolved.activeSlides[0].key, 'photo1');
  assert.equal(resolved.activeSlides[0].isCustom, true);
  assert.equal(resolved.activeSlides[1].key, 'photo3');
  assert.equal(resolved.activeSlides[1].isCustom, false);
});

test('3. PortalMediaConfig is guarded in firestore.rules, documented in firebase-blueprint.json, and integrated in LoginView + SettingsView', () => {
  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
  const blueprint = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf-8')
  );
  const loginSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/views/public/LoginView.tsx'),
    'utf-8'
  );
  const settingsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/views/SettingsView.tsx'),
    'utf-8'
  );
  const modalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/settings/PortalPhotoEditorModal.tsx'),
    'utf-8'
  );

  assert.equal(Boolean(blueprint?.entities?.PortalMediaConfig), true);
  assert.match(rules, /function isValidPortalMediaConfig\(data\)/);
  assert.match(rules, /configId == 'portalMedia'/);
  assert.match(rules, /configId == 'portalMedia' && isValidPortalMediaConfig\(incoming\(\)\)/);

  assert.match(loginSrc, /fetchPortalMediaConfig/);
  assert.match(loginSrc, /subscribePortalMediaUpdates/);
  assert.match(loginSrc, /activeSlides\.map/);
  assert.match(loginSrc, /PHOTO_POSITION_CLASS_MAP/);

  assert.match(settingsSrc, /PortalPhotoEditorModal/);
  assert.match(settingsSrc, /Foto Background Portal Login/);
  assert.match(modalSrc, /InteractivePhotoCropper/);
  assert.match(modalSrc, /savePortalMediaConfig/);
});
