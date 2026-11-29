/**
 * Player preferences: mute, haptics and reduced-motion (Section 3.5). Stored in
 * localStorage, wrapped in try/catch, and defaulting reduced-motion from the OS
 * setting so the first visit already respects it. A tiny observable store so the
 * renderer, audio and settings UI stay in sync.
 */

export interface Preferences {
  muted: boolean;
  haptics: boolean;
  reducedMotion: boolean;
  /** Background music on/off (separate from the SFX mute). */
  music: boolean;
  /** Chosen cup colour as a hex string, e.g. '#c65d3b'. */
  cupColor: string;
}

const STORAGE_KEY = 'cupshuffle.prefs';

/** Warm cup colour presets offered in settings. First is the default. */
export const CUP_COLORS: Array<{ id: string; name: string; hex: string }> = [
  { id: 'terracotta', name: 'Terracotta', hex: '#c65d3b' },
  { id: 'copper', name: 'Copper', hex: '#b87333' },
  { id: 'crimson', name: 'Crimson', hex: '#b5342b' },
  { id: 'mustard', name: 'Mustard', hex: '#d49a1e' },
  { id: 'sand', name: 'Sand', hex: '#d8b48a' },
  { id: 'teal', name: 'Teal', hex: '#2f8f83' },
];

const DEFAULT_CUP_COLOR = '#c65d3b';

/** Parse a '#rrggbb' string to a three.js-friendly numeric colour. */
export function hexToNumber(hex: string): number {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return Number.isFinite(n) ? n : 0xc65d3b;
}

export function systemReducedMotion(): boolean {
  return (
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function loadPreferences(): Preferences {
  const defaults: Preferences = {
    muted: false,
    haptics: true,
    reducedMotion: systemReducedMotion(),
    music: true,
    cupColor: DEFAULT_CUP_COLOR,
  };
  try {
    if (typeof localStorage === 'undefined') return defaults;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return defaults;
    const parsed = JSON.parse(raw) as Partial<Preferences>;
    return {
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : defaults.muted,
      haptics: typeof parsed.haptics === 'boolean' ? parsed.haptics : defaults.haptics,
      reducedMotion:
        typeof parsed.reducedMotion === 'boolean' ? parsed.reducedMotion : defaults.reducedMotion,
      music: typeof parsed.music === 'boolean' ? parsed.music : defaults.music,
      cupColor: typeof parsed.cupColor === 'string' ? parsed.cupColor : defaults.cupColor,
    };
  } catch {
    return defaults;
  }
}

export class PreferencesStore {
  private prefs: Preferences;
  private readonly listeners = new Set<(p: Preferences) => void>();

  constructor() {
    this.prefs = loadPreferences();
  }

  get(): Preferences {
    return this.prefs;
  }

  set(partial: Partial<Preferences>): void {
    this.prefs = { ...this.prefs, ...partial };
    this.save();
    for (const listener of this.listeners) listener(this.prefs);
  }

  toggle(key: keyof Preferences): void {
    this.set({ [key]: !this.prefs[key] });
  }

  subscribe(cb: (p: Preferences) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private save(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs));
      }
    } catch {
      // Storage blocked/full — preferences still apply for this session.
    }
  }
}
