/**
 * WebAudio synthesis (Section 3.5) — every sound generated, no audio files.
 *
 * The AudioContext is created lazily and resumed on the first user gesture
 * (browsers block autoplay). All playback is a no-op while muted or if the
 * browser has no WebAudio, so the game never depends on sound.
 */
import type { PreferencesStore } from '../settings/preferences';

export interface Synth {
  /** Soft whoosh as cups begin a swap. */
  swap(): void;
  /** Percussive contact as a cup lands. */
  thock(): void;
  /** Bright confirmation; pitch rises with the streak. */
  correct(streak: number): void;
  /** Gentle, non-harsh "not this time" tone. */
  wrong(): void;
  dispose(): void;
}

type AudioCtor = typeof AudioContext;

function resolveAudioCtor(): AudioCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export function createSynth(prefs: PreferencesStore): Synth {
  const Ctor = resolveAudioCtor();
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;

  const ensure = (): AudioContext | null => {
    if (!Ctor) return null;
    if (!ctx) {
      try {
        ctx = new Ctor();
        master = ctx.createGain();
        master.gain.value = 0.7;
        master.connect(ctx.destination);
      } catch {
        ctx = null;
        return null;
      }
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  };

  const unlock = (): void => {
    ensure();
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  const canPlay = (): AudioContext | null => {
    if (prefs.get().muted) return null;
    const c = ensure();
    return c && master ? c : null;
  };

  const tone = (opts: {
    freq: number;
    type: OscillatorType;
    duration: number;
    gain: number;
    slideTo?: number;
  }): void => {
    const c = canPlay();
    if (!c || !master) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freq, now);
    if (opts.slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.slideTo), now + opts.duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(opts.gain, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);
    osc.connect(g).connect(master);
    osc.start(now);
    osc.stop(now + opts.duration + 0.02);
  };

  const noiseBurst = (opts: { duration: number; gain: number; freq: number; q: number }): void => {
    const c = canPlay();
    if (!c || !master) return;
    const now = c.currentTime;
    const frames = Math.max(1, Math.floor(c.sampleRate * opts.duration));
    const buffer = c.createBuffer(1, frames, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = opts.freq;
    band.Q.value = opts.q;
    const g = c.createGain();
    g.gain.setValueAtTime(opts.gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);
    src.connect(band).connect(g).connect(master);
    src.start(now);
    src.stop(now + opts.duration + 0.02);
  };

  return {
    swap() {
      noiseBurst({ duration: 0.09, gain: 0.05, freq: 900 + Math.random() * 200, q: 0.8 });
    },
    thock() {
      tone({ freq: 170, type: 'sine', duration: 0.09, gain: 0.14, slideTo: 90 });
    },
    correct(streak) {
      // Each consecutive correct nudges the pitch up (capped), for a rising feel.
      const steps = Math.min(Math.max(streak - 1, 0), 12);
      const base = 523.25 * Math.pow(2, steps / 12);
      tone({ freq: base, type: 'triangle', duration: 0.16, gain: 0.13 });
      const c = canPlay();
      if (c) {
        // A quick higher grace note.
        window.setTimeout(() => {
          tone({ freq: base * 1.5, type: 'triangle', duration: 0.14, gain: 0.1 });
        }, 70);
      }
    },
    wrong() {
      tone({ freq: 300, type: 'sine', duration: 0.32, gain: 0.11, slideTo: 150 });
    },
    dispose() {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      if (ctx) void ctx.close();
      ctx = null;
      master = null;
    },
  };
}
