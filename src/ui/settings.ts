/**
 * Settings cluster (Section 3.5): a quick mute button plus a panel with
 * haptics and reduced-motion toggles. Inline SVG icons — no external images.
 * Bound two-way to the PreferencesStore so every surface stays consistent.
 */
import { CUP_COLORS, type PreferencesStore } from '../settings/preferences';

export interface SettingsUI {
  dispose(): void;
}

const SPEAKER_ON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 5V4L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zm-2.5-9v2.1a7 7 0 0 1 0 13.8V21a9 9 0 0 0 0-18z"/></svg>`;
const SPEAKER_OFF = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 5V4L8 9H4zm16.3 .3-1.4-1.4L16.5 10l-2.4-2.4-1.4 1.4L15.1 11l-2.4 2.4 1.4 1.4 2.4-2.4 2.4 2.4 1.4-1.4L17.9 11l2.4-1.7z"/></svg>`;
const GEAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.8 7.8 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1l-.4-2.6h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L4.6 11a7.8 7.8 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4-2-1.6zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z"/></svg>`;

export function createSettings(container: HTMLElement, prefs: PreferencesStore): SettingsUI {
  const root = document.createElement('div');
  root.className = 'settings';
  root.innerHTML = `
    <button class="icon-btn mute-btn" type="button" aria-label="Mute sound" aria-pressed="false"></button>
    <button class="icon-btn gear-btn" type="button" aria-label="Settings" aria-expanded="false">${GEAR}</button>
    <div class="settings-panel hidden" role="menu">
      <label class="setting-row"><span>Sound</span><input type="checkbox" class="opt-sound" /></label>
      <label class="setting-row"><span>Music</span><input type="checkbox" class="opt-music" /></label>
      <label class="setting-row"><span>Haptics</span><input type="checkbox" class="opt-haptics" /></label>
      <label class="setting-row"><span>Reduced motion</span><input type="checkbox" class="opt-motion" /></label>
      <div class="setting-row setting-colors">
        <span>Cup colour</span>
        <div class="swatches">
          ${CUP_COLORS.map(
            (c) =>
              `<button class="swatch" type="button" data-hex="${c.hex}" title="${c.name}" aria-label="${c.name}" style="background:${c.hex}"></button>`,
          ).join('')}
        </div>
      </div>
    </div>
  `;
  container.appendChild(root);

  const muteBtn = root.querySelector<HTMLButtonElement>('.mute-btn');
  const gearBtn = root.querySelector<HTMLButtonElement>('.gear-btn');
  const panel = root.querySelector<HTMLElement>('.settings-panel');
  const optSound = root.querySelector<HTMLInputElement>('.opt-sound');
  const optMusic = root.querySelector<HTMLInputElement>('.opt-music');
  const optHaptics = root.querySelector<HTMLInputElement>('.opt-haptics');
  const optMotion = root.querySelector<HTMLInputElement>('.opt-motion');
  const swatches = Array.from(root.querySelectorAll<HTMLButtonElement>('.swatch'));

  const render = (): void => {
    const p = prefs.get();
    if (muteBtn) {
      muteBtn.innerHTML = p.muted ? SPEAKER_OFF : SPEAKER_ON;
      muteBtn.setAttribute('aria-pressed', String(p.muted));
      muteBtn.setAttribute('aria-label', p.muted ? 'Unmute sound' : 'Mute sound');
    }
    if (optSound) optSound.checked = !p.muted;
    if (optMusic) optMusic.checked = p.music;
    if (optHaptics) optHaptics.checked = p.haptics;
    if (optMotion) optMotion.checked = p.reducedMotion;
    for (const sw of swatches) {
      sw.classList.toggle('selected', sw.dataset.hex === p.cupColor);
    }
  };

  const togglePanel = (open?: boolean): void => {
    if (!panel || !gearBtn) return;
    const willOpen = open ?? panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !willOpen);
    gearBtn.setAttribute('aria-expanded', String(willOpen));
  };

  const onMute = (): void => prefs.toggle('muted');
  const onGear = (): void => togglePanel();
  const onSound = (): void => prefs.set({ muted: !(optSound?.checked ?? true) });
  const onMusic = (): void => prefs.set({ music: optMusic?.checked ?? true });
  const onHaptics = (): void => prefs.set({ haptics: optHaptics?.checked ?? true });
  const onMotion = (): void => prefs.set({ reducedMotion: optMotion?.checked ?? false });
  const onSwatch = (e: MouseEvent): void => {
    const hex = (e.currentTarget as HTMLElement).dataset.hex;
    if (hex) prefs.set({ cupColor: hex });
  };
  const onDocClick = (e: MouseEvent): void => {
    if (!root.contains(e.target as Node)) togglePanel(false);
  };

  muteBtn?.addEventListener('click', onMute);
  gearBtn?.addEventListener('click', onGear);
  optSound?.addEventListener('change', onSound);
  optMusic?.addEventListener('change', onMusic);
  optHaptics?.addEventListener('change', onHaptics);
  optMotion?.addEventListener('change', onMotion);
  for (const sw of swatches) sw.addEventListener('click', onSwatch);
  document.addEventListener('click', onDocClick);

  const unsubscribe = prefs.subscribe(render);
  render();

  return {
    dispose() {
      unsubscribe();
      document.removeEventListener('click', onDocClick);
      root.remove();
    },
  };
}
