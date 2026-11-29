/**
 * Entry point. A Seed Challenge opens with `?s=<seed>&r=<startRound>` and plays
 * that exact deterministic shuffle; otherwise a fresh Endless run begins.
 * Boot-time analytics (page_view / seed_link_open / return_visit / game_loaded)
 * fire here, gated by consent inside the analytics layer.
 */
import './style.css';
import { GameController, type ControllerOptions } from './game/controller';
import { parseShuffleParams } from './share/link';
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

function boot(): void {
  const app = document.getElementById('app');
  if (!app) throw new Error('#app container not found');

  // Opt-in debug hook for QA (never on by default in production).
  if (new URLSearchParams(window.location.search).has('debug')) {
    (window as unknown as { __analytics?: unknown }).__analytics = analytics;
  }

  emitBootAnalytics();

  const controller = new GameController(app, readUrlOptions());
  controller.start();
}

boot();
