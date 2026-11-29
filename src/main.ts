/**
 * Entry point. Phase 0: boot a blank responsive three.js stage and show the
 * working title + build target so we can confirm flags are wired.
 */
import './style.css';
import { CONFIG } from './config';
import { createStage } from './render/scene';

function mount(): void {
  const app = document.getElementById('app');
  if (!app) {
    throw new Error('#app container not found');
  }

  const stage = createStage(app);

  // Minimal boot overlay — replaced by the real HUD/menu in later phases.
  const badge = document.createElement('div');
  badge.className = 'boot-badge';
  badge.textContent = `${CONFIG.title} — target: ${CONFIG.target}`;
  app.appendChild(badge);

  // Expose for quick manual debugging during development only.
  if (import.meta.env.DEV) {
    (window as unknown as { __stage?: unknown }).__stage = stage;
  }
}

mount();
