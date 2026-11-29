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
}

const STORAGE_KEY = 'cupshuffle.prefs';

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
