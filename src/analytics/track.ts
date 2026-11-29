/**
 * Thin analytics wrapper (Section 7). A typed `track()` over `EventMap`, a
 * pluggable provider (swap Plausible / Umami / PostHog later; until then a
 * local ring buffer, plus console in dev), anonymous session/visitor identity,
 * acquisition capture on first load, and a CONSENT GATE: where consent is
 * required, events buffer and nothing reaches a provider until it is granted
 * (the banner UI lands in Phase 6). No personal data is collected.
 */
import type { EventMap, EventName } from './events';

export type ConsentState = 'unknown' | 'granted' | 'denied';

export type AnalyticsPayload = Record<string, unknown>;

export interface AnalyticsProvider {
  send(event: string, props: AnalyticsPayload): void;
}

export interface AnalyticsOptions {
  providers?: AnalyticsProvider[];
  /** Force the consent requirement (defaults to a region heuristic). */
  requireConsent?: boolean;
  /** Injectable clock for tests. */
  now?: () => number;
}

interface Acquisition {
  device: string;
  orientation: string;
  language: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  seed?: string;
  referrer_host?: string;
}

/** Ring buffer provider — the always-on local sink (Section 7). */
export class MemoryProvider implements AnalyticsProvider {
  readonly events: Array<{ event: string; props: AnalyticsPayload }> = [];
  constructor(private readonly max = 200) {}
  send(event: string, props: AnalyticsPayload): void {
    this.events.push({ event, props });
    if (this.events.length > this.max) this.events.shift();
  }
}

class ConsoleProvider implements AnalyticsProvider {
  send(event: string, props: AnalyticsPayload): void {
    console.debug(`[analytics] ${event}`, props);
  }
}

function randomId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function hasWindow(): boolean {
  return typeof window !== 'undefined';
}

function orientationNow(): string {
  if (!hasWindow()) return 'landscape';
  return window.innerHeight >= window.innerWidth ? 'portrait' : 'landscape';
}

function deviceClass(): string {
  if (!hasWindow() || typeof navigator === 'undefined') return 'desktop';
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const minDim = Math.min(window.innerWidth, window.innerHeight);
  if (coarse && minDim < 500) return 'phone';
  if (coarse) return 'tablet';
  return 'desktop';
}

function referrerHost(): string | undefined {
  try {
    if (typeof document === 'undefined' || !document.referrer) return undefined;
    return new URL(document.referrer).hostname || undefined;
  } catch {
    return undefined;
  }
}

function captureAcquisition(): Acquisition {
  const base: Acquisition = {
    device: deviceClass(),
    orientation: orientationNow(),
    language: (typeof navigator !== 'undefined' && navigator.language) || 'en',
  };
  if (!hasWindow()) return base;
  const params = new URLSearchParams(window.location.search);
  const put = (key: keyof Acquisition, value: string | null): void => {
    if (value) base[key] = value;
  };
  put('utm_source', params.get('utm_source'));
  put('utm_medium', params.get('utm_medium'));
  put('utm_campaign', params.get('utm_campaign'));
  put('utm_content', params.get('utm_content'));
  put('seed', params.get('s'));
  const host = referrerHost();
  if (host) base.referrer_host = host;
  return base;
}

const VID_KEY = 'cupshuffle.vid';
const FIRST_KEY = 'cupshuffle.firstSeen';

interface Identity {
  vid: string;
  returning: boolean;
  firstSeenMs: number;
}

function loadIdentity(nowMs: number): Identity {
  try {
    if (typeof localStorage === 'undefined') {
      return { vid: randomId(), returning: false, firstSeenMs: nowMs };
    }
    const existing = localStorage.getItem(VID_KEY);
    if (existing) {
      const first = Number.parseInt(localStorage.getItem(FIRST_KEY) ?? '', 10);
      return {
        vid: existing,
        returning: true,
        firstSeenMs: Number.isFinite(first) ? first : nowMs,
      };
    }
    const vid = randomId();
    localStorage.setItem(VID_KEY, vid);
    localStorage.setItem(FIRST_KEY, String(nowMs));
    return { vid, returning: false, firstSeenMs: nowMs };
  } catch {
    return { vid: randomId(), returning: false, firstSeenMs: nowMs };
  }
}

/** Rough region heuristic; the Phase 6 CMP is the authoritative source. */
export function autodetectConsentRequired(): boolean {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    return /^Europe\//.test(tz);
  } catch {
    return false;
  }
}

function defaultProviders(): AnalyticsProvider[] {
  const providers: AnalyticsProvider[] = [];
  try {
    if (import.meta.env?.DEV) providers.push(new ConsoleProvider());
  } catch {
    // import.meta.env not available — skip console provider.
  }
  return providers;
}

export class Analytics {
  private readonly ring = new MemoryProvider();
  private readonly providers: AnalyticsProvider[];
  private readonly now: () => number;
  private readonly sid = randomId();
  private readonly vid: string;
  private readonly returning: boolean;
  private readonly firstSeenMs: number;
  private readonly acquisition: Acquisition;

  private requireConsent: boolean;
  private consent: ConsentState;
  private pending: Array<{ event: string; props: AnalyticsPayload }> = [];

  constructor(options: AnalyticsOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.providers = options.providers ?? defaultProviders();
    this.requireConsent = options.requireConsent ?? autodetectConsentRequired();
    this.consent = this.requireConsent ? 'unknown' : 'granted';

    const id = loadIdentity(this.now());
    this.vid = id.vid;
    this.returning = id.returning;
    this.firstSeenMs = id.firstSeenMs;
    this.acquisition = captureAcquisition();
  }

  track<E extends EventName>(event: E, props: EventMap[E]): void {
    const payload: AnalyticsPayload = {
      sid: this.sid,
      vid: this.vid,
      ts: this.now(),
      ...props,
    };
    if (this.dispatchAllowed()) {
      this.dispatch(event, payload);
    } else if (this.consent !== 'denied') {
      this.pending.push({ event, props: payload });
    }
    // consent === 'denied' → drop silently.
  }

  private dispatchAllowed(): boolean {
    return !this.requireConsent || this.consent === 'granted';
  }

  private dispatch(event: string, props: AnalyticsPayload): void {
    this.ring.send(event, props);
    for (const p of this.providers) {
      try {
        p.send(event, props);
      } catch {
        // A provider must never break the game.
      }
    }
  }

  /** Called by the consent banner (Phase 6). */
  setConsent(state: ConsentState): void {
    this.consent = state;
    if (state === 'granted') {
      const queued = this.pending;
      this.pending = [];
      for (const item of queued) this.dispatch(item.event, item.props);
    } else if (state === 'denied') {
      this.pending = [];
    }
  }

  setConsentRequired(required: boolean): void {
    this.requireConsent = required;
    if (!required && this.consent !== 'denied') this.setConsent('granted');
  }

  addProvider(provider: AnalyticsProvider): void {
    this.providers.push(provider);
  }

  getConsent(): ConsentState {
    return this.consent;
  }

  requiresConsent(): boolean {
    return this.requireConsent;
  }

  pendingCount(): number {
    return this.pending.length;
  }

  getRecent(): ReadonlyArray<{ event: string; props: AnalyticsPayload }> {
    return this.ring.events;
  }

  pageContext(): EventMap['page_view'] {
    return { ...this.acquisition };
  }

  isReturning(): boolean {
    return this.returning;
  }

  daysSinceFirst(): number {
    return Math.max(0, Math.floor((this.now() - this.firstSeenMs) / 86_400_000));
  }
}

/** App-wide singleton used by the game; tests construct their own instances. */
export const analytics = new Analytics();

export function track<E extends EventName>(event: E, props: EventMap[E]): void {
  analytics.track(event, props);
}
