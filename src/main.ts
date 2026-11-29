/**
 * Entry point. A Seed Challenge opens with `?s=<seed>&r=<startRound>` and plays
 * that exact deterministic shuffle; otherwise a fresh Endless run begins.
 * Boot-time analytics (page_view / seed_link_open / return_visit / game_loaded)
 * fire here, gated by consent inside the analytics layer.
 */
import './style.css';
import { GameController, type ControllerOptions } from './game/controller';
import { ClipController } from './clip/clipMode';
import { parseShuffleParams } from './share/link';
import { randomSeed } from './game/rng';
import { CONFIG } from './config';
import { analytics, track } from './analytics/track';

function readUrlOptions(): ControllerOptions {
  const { seed, startRound } = parseShuffleParams(window.location.search);
  if (seed !== undefined) {
    return {
      mode: 'seed',
      seed,
      ...(startRound !== undefined ? { startRound } : {}),
    };
  }
  return { mode: 'endless' };
}

function bundleKb(): number {
  try {
    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    let bytes = 0;
    for (const e of entries) {
      if (/\.(js|css)(\?|$)/.test(e.name)) bytes += e.transferSize || e.encodedBodySize || 0;
    }
    return Math.round(bytes / 1024);
  } catch {
    return 0;
  }
}

function emitBootAnalytics(): void {
  const params = new URLSearchParams(window.location.search);
  track('page_view', analytics.pageContext());

  const seed = params.get('s');
  if (seed) {
    const utmContent = params.get('utm_content');
    track('seed_link_open', { seed, ...(utmContent ? { utm_content: utmContent } : {}) });
  }

  if (analytics.isReturning()) {
    track('return_visit', { days_since_first: analytics.daysSinceFirst() });
  }

  track('game_loaded', {
    load_ms: Math.round(performance.now()),
    bundle_kb: bundleKb(),
    target: CONFIG.target,
  });
}

function isClipMode(): boolean {
  const path = window.location.pathname.replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  return path.endsWith('/clip') || params.has('clip');
}

function bootClip(app: HTMLElement): void {
  // The site footer links belong on the game page, not inside a clip frame.
  document.querySelector('.legal-links')?.remove();
  const params = new URLSearchParams(window.location.search);
  const { seed, startRound } = parseShuffleParams(window.location.search);
  const clip = new ClipController(app, {
    seed: seed ?? randomSeed(),
    round: startRound ?? 12,
    hookId: params.get('hook'),
    clipId: params.get('c') ?? 'c001',
  });
  clip.start();
}

function boot(): void {
  const app = document.getElementById('app');
  if (!app) throw new Error('#app container not found');

  // Portal build: no external/navigation links out of the game frame.
  if (CONFIG.target === 'crazygames') {
    document.querySelector('.legal-links')?.remove();
  }

  // Opt-in debug hook for QA (never on by default in production).
  if (new URLSearchParams(window.location.search).has('debug')) {
    (window as unknown as { __analytics?: unknown }).__analytics = analytics;
  }

  if (isClipMode()) {
    track('page_view', analytics.pageContext());
    bootClip(app);
    return;
  }

  // Web build only: re-confirm a stored ad-free entitlement with the server.
  // Compile-time guarded, so no purchase code reaches the portal bundle.
  if (__BUILD_TARGET__ === 'web') {
    void import('./monetization/purchase').then((m) => m.verifyEntitlement());
  }

  emitBootAnalytics();
  const controller = new GameController(app, readUrlOptions());
  controller.start();
}

boot();
