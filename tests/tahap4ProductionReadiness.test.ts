import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';

import { DatabaseStore } from '../server/database.ts';
import {
  DEFAULT_KNOWN_APP_ORIGINS,
  createAcademyApiMiddleware,
  resolveAllowedOrigins,
} from '../server/apiPlugin.ts';
import {
  computeCoverMetrics,
  normalizePhotoPosition,
  PHOTO_POSITION_CLASS_MAP,
} from '../src/utils/imageUtils.ts';

function walkCodeFiles(dirPath: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkCodeFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

test('1. CORS allowlist & .env.example include official production, dev, and preview origins without wildcards', () => {
  assert.ok(
    DEFAULT_KNOWN_APP_ORIGINS.includes('https://castindo-football-academy.ai.studio'),
    'Production domain must be included in DEFAULT_KNOWN_APP_ORIGINS'
  );
  assert.ok(
    DEFAULT_KNOWN_APP_ORIGINS.includes(
      'https://ais-dev-2omz5uxocvow7of3uvthxe-914986091414.asia-southeast1.run.app'
    )
  );
  assert.ok(
    DEFAULT_KNOWN_APP_ORIGINS.includes(
      'https://ais-pre-2omz5uxocvow7of3uvthxe-914986091414.asia-southeast1.run.app'
    )
  );

  const resolved = resolveAllowedOrigins(['*', 'javascript:alert(1)']);
  assert.equal(resolved.has('*'), false, 'Wildcard CORS must never be permitted');
  assert.equal(resolved.has('https://castindo-football-academy.ai.studio'), true);

  const envExample = fs.readFileSync(path.resolve('.env.example'), 'utf-8');
  assert.match(envExample, /https:\/\/castindo-football-academy\.ai\.studio/);
  assert.match(envExample, /infra-scanner-hpthm/);
  assert.ok(!/BEGIN PRIVATE KEY/.test(envExample), '.env.example must not contain real private keys');
});

test('2. Production API middleware handles /api/health, /api/app-version, strict CORS, and JSON 404 cleanly', async () => {
  const dbStore = DatabaseStore.createInMemoryForTest({
    meta: { version: '2.1.0', lastUpdated: '2026-12-01T00:00:00.000Z', adminSetupCompleted: true },
    teams: [],
    motorTests: [],
    players: [],
    playerRegistrations: [],
    trainingSessions: [],
    attendanceRecords: [],
    trainingLoadRecords: [],
    evaluations: [],
    motorTestResults: [],
    ltadGoals: [],
    promotionReviews: [],
    matches: [],
    users: [],
    parentInviteCodes: [],
    parentLinkRequests: [],
    parentAuditLogs: [],
    childIdentityChangeRequests: [],
  });

  const middleware = createAcademyApiMiddleware({
    dbStore,
    authDeps: {
      verifyIdToken: async (token: string) =>
        token === 'valid-test-jwt-token'
          ? ({ uid: 'u-test', email: 'u@test.id', email_verified: true } as any)
          : (() => {
              throw new Error('Unauthorized');
            })(),
      resolveUserContext: async () => ({
        uid: 'u-test',
        id: 'u-test',
        email: 'u@test.id',
        emailVerified: true,
        name: 'Test Parent',
        role: 'parent',
        status: 'approved',
        linkedPlayerIds: [],
      }),
    },
  });

  const server = http.createServer((req, res) => {
    middleware(req, res, () => {
      res.statusCode = 404;
      res.end('Not Found');
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Health endpoint with production Origin
    const healthRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://castindo-football-academy.ai.studio' },
    });
    assert.equal(healthRes.status, 200);
    assert.equal(
      healthRes.headers.get('access-control-allow-origin'),
      'https://castindo-football-academy.ai.studio'
    );
    assert.match(healthRes.headers.get('content-type') || '', /application\/json/i);
    const healthJson: any = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.status, 'healthy');
    assert.equal(healthJson.service, 'castindo-football-academy');
    assert.ok(healthJson.version, 'Health endpoint should expose deployed build version');
    assert.equal(healthJson.apiKey, undefined);

    // Public app-version & android manifest endpoints
    const verRes = await fetch(`${baseUrl}/api/app-version`);
    assert.equal(verRes.status, 200);
    const verJson: any = await verRes.json();
    assert.ok(verJson.version);
    assert.ok(verJson.deployedBuild?.version);

    const androidRes = await fetch(`${baseUrl}/api/app-version/android-manifest`);
    assert.equal(androidRes.status, 200);
    const androidJson: any = await androidRes.json();
    assert.ok(androidJson.latestVersionName);

    // Untrusted CORS origin rejected
    const evilRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(evilRes.status, 403);
    const evilJson: any = await evilRes.json();
    assert.equal(evilJson.code, 'CORS_ORIGIN_FORBIDDEN');

    // Unknown authenticated API route returns JSON 404 (never HTML)
    const notFoundRes = await fetch(`${baseUrl}/api/non-existent-endpoint`, {
      headers: { Authorization: 'Bearer valid-test-jwt-token' },
    });
    assert.equal(notFoundRes.status, 404);
    assert.match(notFoundRes.headers.get('content-type') || '', /application\/json/i);
    const notFoundJson: any = await notFoundRes.json();
    assert.ok(notFoundJson.error);
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('3. Production dist bundle, PWA manifest, Service Worker, icons, and SEO metadata are complete and synced', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf-8'));
  const metadata = JSON.parse(fs.readFileSync(path.resolve('metadata.json'), 'utf-8'));
  const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf-8');

  assert.equal(metadata.name, 'CASTINDO FOOTBALL ACADEMY');
  assert.ok(Array.isArray(metadata.majorCapabilities));
  assert.ok(metadata.majorCapabilities.includes('MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API'));
  assert.match(indexHtml, /<title>ISDN TRAINING MONITORING<\/title>/);
  assert.match(indexHtml, /property="og:title" content="ISDN TRAINING MONITORING"/);

  // Verify dist artifacts from vite build
  const distDir = path.resolve('dist');
  assert.equal(fs.existsSync(path.join(distDir, 'index.html')), true, 'dist/index.html must exist');
  assert.equal(fs.existsSync(path.join(distDir, 'sw.js')), true, 'dist/sw.js must exist');
  assert.equal(
    fs.existsSync(path.join(distDir, 'manifest.webmanifest')),
    true,
    'dist/manifest.webmanifest must exist'
  );
  assert.equal(fs.existsSync(path.join(distDir, 'version.json')), true, 'dist/version.json must exist');

  const distVersion = JSON.parse(fs.readFileSync(path.join(distDir, 'version.json'), 'utf-8'));
  assert.equal(distVersion.version, pkg.version, 'dist/version.json must match package.json version');

  const manifest = JSON.parse(
    fs.readFileSync(path.join(distDir, 'manifest.webmanifest'), 'utf-8')
  );
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  const requiredAssets = [
    'logo.png',
    'favicon.png',
    'apple-touch-icon.png',
    'pwa-192x192.png',
    'pwa-512x512.png',
    'pwa-maskable-512x512.png',
  ];
  for (const asset of requiredAssets) {
    assert.equal(fs.existsSync(path.resolve('public', asset)), true, `public/${asset} must exist`);
    assert.equal(fs.existsSync(path.join(distDir, asset)), true, `dist/${asset} must exist`);
  }
});

test('4. Firebase configuration, blueprint collections, and firestore.rules stay strictly aligned', () => {
  const fbConfig = JSON.parse(fs.readFileSync(path.resolve('firebase-applet-config.json'), 'utf-8'));
  assert.equal(fbConfig.projectId, 'infra-scanner-hpthm');
  assert.equal(
    fbConfig.firestoreDatabaseId,
    'ai-studio-castindofootball-9a3b526f-d73a-4f0c-9ca9-5dde1fce2e6a'
  );

  const blueprint = JSON.parse(fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf-8'));
  const rulesSource = fs.readFileSync(path.resolve('firestore.rules'), 'utf-8');

  const blueprintPaths = Object.keys(blueprint.firestore || {});
  assert.ok(blueprintPaths.length >= 20);
  for (const colPath of blueprintPaths) {
    const colName = colPath.split('/')[1];
    assert.match(
      rulesSource,
      new RegExp(`match\\s+/${colName}/\\{[^}]+\\}`),
      `firestore.rules must explicitly guard /${colName}`
    );
  }

  assert.equal(/allow\s+(read|write)\s*:\s*if\s+true\s*;/.test(rulesSource), false);

  const teamsBlock = rulesSource.match(/match \/teams\/\{teamId\}\s*\{[\s\S]*?\n\s*\}/)?.[0] || '';
  assert.match(teamsBlock, /allow list:\s*if\s+isVerifiedUser\(\);/);

  const motorTestsBlock = rulesSource.match(/match \/motorTests\/\{testId\}\s*\{[\s\S]*?\n\s*\}/)?.[0] || '';
  assert.match(motorTestsBlock, /allow list:\s*if\s+isVerifiedUser\(\);/);

  const sessionsBlock = rulesSource.match(/match \/trainingSessions\/\{sessionId\}\s*\{[\s\S]*?\n\s*\}/)?.[0] || '';
  assert.equal(sessionsBlock.includes('resource.data.teamId is string'), false);

  const matchesBlock = rulesSource.match(/match \/matches\/\{matchId\}\s*\{[\s\S]*?\n\s*\}/)?.[0] || '';
  assert.equal(matchesBlock.includes("resource.data.status in ['completed', 'scheduled']"), false);
});

test('5. Runtime code avoids iframe-unsafe browser dialogs, window.open, dangerouslySetInnerHTML, and leaked keys', () => {
  const files = [...walkCodeFiles(path.resolve('src')), ...walkCodeFiles(path.resolve('server'))];
  assert.ok(files.length > 20);

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf-8');
    const rel = path.relative(process.cwd(), file);
    assert.equal(/\bwindow\.(alert|confirm|prompt)\s*\(/.test(content), false, `Disallowed browser dialog in ${rel}`);
    assert.equal(/\bwindow\.open\s*\(/.test(content), false, `Disallowed window.open in ${rel}`);
    assert.equal(/dangerouslySetInnerHTML/.test(content), false, `Disallowed dangerouslySetInnerHTML in ${rel}`);
    assert.equal(/AIza[0-9A-Za-z_-]{20,}/.test(content), false, `Hardcoded API key pattern in ${rel}`);
  }
});

test('LandingMediaConfig is guarded in firestore.rules and documented in firebase-blueprint.json', () => {
  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
  const blueprint = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf-8')
  );

  assert.equal(Boolean(blueprint?.entities?.LandingMediaConfig), true);
  assert.match(rules, /function isValidLandingMediaConfig\(data\)/);
  assert.match(rules, /function isValidPhotoPosition\(data, field\)/);
  assert.match(rules, /heroPos/);
  assert.match(rules, /quoteFeaturePos/);
  assert.match(rules, /allow get:\s*if configId in \['landingMedia', 'version'\]/);
  assert.match(rules, /isAdmin\(\)\s*&&\s*\([\s\S]*configId == 'landingMedia' && isValidLandingMediaConfig\(incoming\(\)\)/);
  assert.match(rules, /allow list:\s*if false;/);
  assert.match(rules, /allow delete:\s*if false;/);
});

test('Photo crop cover metrics and 9-point focal position utilities behave deterministically', () => {
  const wideLandscape = computeCoverMetrics(1600, 900, 0, 400, 400, 1);
  assert.equal(wideLandscape.drawnHeight, 400);
  assert.ok(wideLandscape.drawnWidth > 400);
  assert.ok(wideLandscape.slackX > 0);
  assert.equal(wideLandscape.slackY, 0);

  const rotated = computeCoverMetrics(1600, 900, 90, 400, 400, 1.5);
  assert.equal(rotated.rotatedWidth, 900);
  assert.equal(rotated.rotatedHeight, 1600);
  assert.ok(rotated.drawnWidth >= 600);
  assert.ok(rotated.drawnHeight >= 600);

  assert.equal(normalizePhotoPosition('top'), 'top');
  assert.equal(normalizePhotoPosition('right-bottom'), 'right-bottom');
  assert.equal(normalizePhotoPosition('invalid-pos', 'center'), 'center');
  assert.equal(PHOTO_POSITION_CLASS_MAP[normalizePhotoPosition('left-top')], 'object-left-top');
});


