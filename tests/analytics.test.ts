import { describe, expect, it } from 'vitest';
import { REQUIRED_PROPS, type EventMap, type EventName } from '../src/analytics/events';
import { Analytics, MemoryProvider } from '../src/analytics/track';

// One valid sample per event (all required props present).
const SAMPLES: { [E in EventName]: EventMap[E] } = {
  page_view: { device: 'phone', orientation: 'portrait', language: 'en' },
  game_loaded: { load_ms: 1200, bundle_kb: 140, target: 'none' },
  tap_play: { mode: 'endless', seed: 'abc' },
  round_start: { round: 1, cups: 3, swaps: 3, swap_sec: 0.84 },
  round_end: { round: 1, correct: true, decision_ms: 900, near_miss: false },
  run_end: { best_streak: 5, rounds: 6, duration_s: 42, mode: 'endless' },
  retry_tap: { after_round: 6, latency_ms: 500 },
  ad_break_requested: { reason: 'game_over', round: 6, provider: 'noop' },
  ad_break_shown: { reason: 'game_over', provider: 'noop' },
  ad_break_error: { reason: 'game_over', provider: 'noop' },
  rewarded_offered: { reward: 'second_chance', round: 6 },
  rewarded_accepted: { reward: 'second_chance' },
  rewarded_completed: { reward: 'second_chance' },
  share_click: { method: 'copy', streak: 5 },
  seed_link_open: { seed: 'abc', utm_content: 'c001' },
  return_visit: { days_since_first: 3 },
  clip_export: { seed: 'abc', success: true, method: 'mediarecorder' },
  adfree_cta_view: { round: 8 },
  adfree_cta_click: { round: 8 },
};

function emit(a: Analytics, event: EventName): void {
  a.track(event as never, SAMPLES[event] as never);
}

describe('event payloads', () => {
  it('emits every event with its required props plus an anonymous envelope', () => {
    for (const event of Object.keys(REQUIRED_PROPS) as EventName[]) {
      const mem = new MemoryProvider();
      const a = new Analytics({ providers: [mem], requireConsent: false, now: () => 1000 });
      emit(a, event);
      const rec = mem.events[0];
      expect(rec, `${event} dispatched`).toBeDefined();
      if (!rec) continue;
      expect(rec.event).toBe(event);
      for (const key of REQUIRED_PROPS[event]) {
        expect(rec.props[key], `${event}.${key}`).toBeDefined();
      }
      // Envelope: anonymous session/visitor ids + timestamp, no personal data.
      expect(rec.props['sid']).toBeTypeOf('string');
      expect(rec.props['vid']).toBeTypeOf('string');
      expect(rec.props['ts']).toBe(1000);
    }
  });

  it('forwards to the provider and the local ring buffer', () => {
    const mem = new MemoryProvider();
    const a = new Analytics({ providers: [mem], requireConsent: false });
    emit(a, 'tap_play');
    expect(mem.events).toHaveLength(1);
    expect(a.getRecent()).toHaveLength(1);
  });
});

describe('consent gate', () => {
  it('buffers (nothing fires) until consent is granted where required', () => {
    const mem = new MemoryProvider();
    const a = new Analytics({ providers: [mem], requireConsent: true });
    emit(a, 'page_view');
    emit(a, 'game_loaded');
    expect(mem.events).toHaveLength(0);
    expect(a.getRecent()).toHaveLength(0);
    expect(a.pendingCount()).toBe(2);

    a.setConsent('granted');
    expect(mem.events).toHaveLength(2);
    expect(a.getRecent()).toHaveLength(2);
    expect(a.pendingCount()).toBe(0);
  });

  it('drops buffered and future events when consent is denied', () => {
    const mem = new MemoryProvider();
    const a = new Analytics({ providers: [mem], requireConsent: true });
    emit(a, 'page_view');
    a.setConsent('denied');
    expect(mem.events).toHaveLength(0);
    expect(a.pendingCount()).toBe(0);
    emit(a, 'tap_play');
    expect(mem.events).toHaveLength(0);
  });

  it('fires immediately when consent is not required', () => {
    const mem = new MemoryProvider();
    const a = new Analytics({ providers: [mem], requireConsent: false });
    emit(a, 'page_view');
    expect(mem.events).toHaveLength(1);
  });

  it('flushes when the requirement is lifted', () => {
    const mem = new MemoryProvider();
    const a = new Analytics({ providers: [mem], requireConsent: true });
    emit(a, 'page_view');
    expect(mem.events).toHaveLength(0);
    a.setConsentRequired(false);
    expect(mem.events).toHaveLength(1);
  });
});
