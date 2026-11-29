/**
 * Entry point. Phase 2: boot the playable game. A Seed Challenge can be opened
 * with `?s=<seed>&r=<startRound>` (the full Seed Challenge loop + share card
 * lands in Phase 4; this already honours the URL for determinism).
 */
import './style.css';
import { GameController, type ControllerOptions } from './game/controller';

function readUrlOptions(): ControllerOptions {
  const params = new URLSearchParams(window.location.search);
  const seed = params.get('s');
  const r = params.get('r');
  const startRound = r !== null ? Number.parseInt(r, 10) : NaN;
  if (seed && seed.length > 0) {
    return {
      mode: 'seed',
      seed,
      ...(Number.isInteger(startRound) && startRound >= 1 ? { startRound } : {}),
    };
  }
  return { mode: 'endless' };
}

function boot(): void {
  const app = document.getElementById('app');
  if (!app) throw new Error('#app container not found');
  const controller = new GameController(app, readUrlOptions());
  controller.start();
}

boot();
