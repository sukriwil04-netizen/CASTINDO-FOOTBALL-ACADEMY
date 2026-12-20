import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { INTRO_VIDEO_CONFIG, IntroAnimation } from '../src/components/common/IntroAnimation.tsx';

test('1. IntroAnimation video config defines local /intro-video.mp4 and fade transition timings', () => {
  assert.equal(INTRO_VIDEO_CONFIG.SRC, '/intro-video.mp4');
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public/intro-video.mp4')));
  assert.ok(INTRO_VIDEO_CONFIG.CARD_REVEAL_START_SEC >= 2.1 && INTRO_VIDEO_CONFIG.CARD_REVEAL_START_SEC <= 2.4);
  assert.ok(INTRO_VIDEO_CONFIG.CARD_REVEAL_END_SEC >= 4.4 && INTRO_VIDEO_CONFIG.CARD_REVEAL_END_SEC <= 4.7);
  assert.ok(INTRO_VIDEO_CONFIG.REDUCED_MOTION_DURATION_MS < 1000);
  assert.ok(INTRO_VIDEO_CONFIG.AUTOPLAY_FALLBACK_MS >= 2500);
  assert.ok(INTRO_VIDEO_CONFIG.EXIT_TRANSITION_MS >= 1000);
});

test('2. IntroAnimation renders /intro-video.mp4, /logo.png, CASTINDO FOOTBALL ACADEMY & Lewati Intro trigger without KP logo', () => {
  const htmlReady = renderToStaticMarkup(
    React.createElement(IntroAnimation, { onComplete: () => {}, isAuthLoading: false })
  );
  assert.match(htmlReady, /src="\/intro-video\.mp4"/);
  assert.match(htmlReady, /src="\/logo\.png"/);
  assert.equal(/Desain_tanpa_judul__15__ac9a0947\.png|Logo KP/.test(htmlReady), false);
  assert.match(htmlReady, /CASTINDO FOOTBALL ACADEMY/);
  assert.match(htmlReady, /BEYOND THE GAME\. BUILDING PERFORMANCE\./);
  assert.match(htmlReady, /Lewati Intro/);

  const htmlAuthLoading = renderToStaticMarkup(
    React.createElement(IntroAnimation, { onComplete: () => {}, isAuthLoading: true })
  );
  assert.match(htmlAuthLoading, /role="status"/);
  assert.match(htmlAuthLoading, /Menyiapkan sesi akademi\.\.\./);
});

test('3. IntroAnimation & App.tsx satisfy cold-launch, non-localStorage, prefers-reduced-motion & smooth cross-dissolve rules', () => {
  const introSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/common/IntroAnimation.tsx'),
    'utf-8'
  );
  const appSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/App.tsx'),
    'utf-8'
  );

  // Uses motion library, prefers-reduced-motion hook, and muted inline autoplay for cross-device compatibility
  assert.match(introSource, /from 'motion\/react'/);
  assert.match(introSource, /useReducedMotion/);
  assert.match(introSource, /autoPlay/);
  assert.match(introSource, /muted/);
  assert.match(introSource, /playsInline/);
  // Cleans up timers & rAF on unmount and coordinates exit fade
  assert.match(introSource, /window\.clearTimeout/);
  assert.match(introSource, /window\.cancelAnimationFrame/);
  assert.match(introSource, /onExitStartRef/);
  assert.match(introSource, /onError=/);
  // Never reads/writes localStorage
  assert.equal(/\blocalStorage\b/.test(introSource), false);
  assert.equal(/window\.localStorage|localStorage\.(getItem|setItem|removeItem|clear)/.test(appSource), false);
  // App opens directly to landing/portal without initial video intro overlay
  assert.equal(appSource.includes('<IntroAnimation'), false);
});

test('4. IntroAnimation centers Castindo frosted card inside a unified responsive 16:9 stage without KP logo', () => {
  assert.equal(INTRO_VIDEO_CONFIG.CARD_CENTER_X_PCT, 54.26);
  assert.equal(INTRO_VIDEO_CONFIG.CARD_CENTER_Y_PCT, 47.92);

  const html = renderToStaticMarkup(
    React.createElement(IntroAnimation, { onComplete: () => {}, isAuthLoading: false })
  );

  // Unified 16:9 responsive stage & centered frosted card alignment
  assert.match(html, /aspect-ratio:16 \/ 9/);
  assert.match(html, /left:54\.26%;top:47\.92%/);
  assert.equal(/Desain_tanpa_judul__15__ac9a0947\.png|Logo KP/.test(html), false);
});
