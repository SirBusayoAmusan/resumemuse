/**
 * Minimal heads-up display: round, current streak, best streak and a one-line
 * prompt. DOM overlay (Section 4 "plain DOM overlay, keep it tiny"). The richer
 * mascot bubbles arrive in Phase 3.
 */
import { levelForRound } from '../game/difficulty';
import type { GameState } from '../game/state';

export interface Hud {
  update(state: GameState): void;
  setPrompt(text: string): void;
  dispose(): void;
}

export function createHud(container: HTMLElement): Hud {
  const root = document.createElement('div');
  root.className = 'hud';
  root.innerHTML = `
    <div class="hud-top">
      <div class="hud-stat"><span class="hud-label">Level</span><span class="hud-level">1</span></div>
      <div class="hud-stat"><span class="hud-label">Round</span><span class="hud-round">1</span></div>
      <div class="hud-stat hud-streak-wrap"><span class="hud-streak">0</span><span class="hud-label">streak</span></div>
      <div class="hud-stat"><span class="hud-label">Best</span><span class="hud-best">0</span></div>
    </div>
    <div class="hud-prompt" role="status" aria-live="polite"></div>
  `;
  container.appendChild(root);

  const levelEl = root.querySelector<HTMLElement>('.hud-level');
  const roundEl = root.querySelector<HTMLElement>('.hud-round');
  const streakEl = root.querySelector<HTMLElement>('.hud-streak');
  const bestEl = root.querySelector<HTMLElement>('.hud-best');
  const promptEl = root.querySelector<HTMLElement>('.hud-prompt');

  let lastStreak = 0;

  return {
    update(state) {
      if (levelEl) levelEl.textContent = String(levelForRound(state.round));
      if (roundEl) roundEl.textContent = String(state.round);
      if (bestEl) bestEl.textContent = String(state.bestStreak);
      if (streakEl) {
        streakEl.textContent = String(state.streak);
        if (state.streak !== lastStreak) {
          streakEl.classList.remove('pop');
          // Force reflow so the animation restarts on each change.
          void streakEl.offsetWidth;
          if (state.streak > lastStreak) streakEl.classList.add('pop');
          lastStreak = state.streak;
        }
      }
    },
    setPrompt(text) {
      if (promptEl) promptEl.textContent = text;
    },
    dispose() {
      root.remove();
    },
  };
}
