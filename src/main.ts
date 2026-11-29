/**
 * Entry point. A Seed Challenge opens with `?s=<seed>&r=<startRound>` and plays
 * that exact deterministic shuffle; otherwise a fresh Endless run begins.
 */
import './style.css';
import { GameController, type ControllerOptions } from './game/controller';
import { parseShuffleParams } from './share/link';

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

function boot(): void {
  const app = document.getElementById('app');
  if (!app) throw new Error('#app container not found');
  const controller = new GameController(app, readUrlOptions());
  controller.start();
}

boot();
