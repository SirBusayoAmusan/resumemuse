/**
 * The analytics event catalog (Section 7). One typed map is the single source
 * of truth: `track()` is generic over it, so every call is checked to carry the
 * right properties at compile time. `REQUIRED_PROPS` mirrors it for runtime
 * tests. No personal data appears in any event.
 *
 * Events for later phases (ads, rewarded, clip export, ad-free CTA) are declared
 * now so instrumentation is "day one" and those phases only wire the emit.
 */

export interface EventMap {
  page_view: {
    device: string;
    orientation: string;
    language: string;
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_content?: string;
    seed?: string;
    referrer_host?: string;
  };
  game_loaded: { load_ms: number; bundle_kb: number; target: string };
  tap_play: { mode: string; seed: string };
  round_start: { round: number; cups: number; swaps: number; swap_sec: number };
  round_end: { round: number; correct: boolean; decision_ms: number; near_miss: boolean };
  run_end: { best_streak: number; rounds: number; duration_s: number; mode: string };
  retry_tap: { after_round: number; latency_ms: number };
  ad_break_requested: { reason: string; round: number; provider: string };
  ad_break_shown: { reason: string; provider: string };
  ad_break_error: { reason: string; provider: string };
  rewarded_offered: { reward: string; round: number };
  rewarded_accepted: { reward: string };
  rewarded_completed: { reward: string };
  share_click: { method: string; streak: number };
  seed_link_open: { seed: string; utm_content?: string };
  return_visit: { days_since_first: number };
  clip_export: { seed: string; success: boolean; method: string };
  adfree_cta_view: { round: number };
  adfree_cta_click: { round: number };
}

export type EventName = keyof EventMap;

/** Required (non-optional) property keys per event, for runtime assertions. */
export const REQUIRED_PROPS: Record<EventName, string[]> = {
  page_view: ['device', 'orientation', 'language'],
  game_loaded: ['load_ms', 'bundle_kb', 'target'],
  tap_play: ['mode', 'seed'],
  round_start: ['round', 'cups', 'swaps', 'swap_sec'],
  round_end: ['round', 'correct', 'decision_ms', 'near_miss'],
  run_end: ['best_streak', 'rounds', 'duration_s', 'mode'],
  retry_tap: ['after_round', 'latency_ms'],
  ad_break_requested: ['reason', 'round', 'provider'],
  ad_break_shown: ['reason', 'provider'],
  ad_break_error: ['reason', 'provider'],
  rewarded_offered: ['reward', 'round'],
  rewarded_accepted: ['reward'],
  rewarded_completed: ['reward'],
  share_click: ['method', 'streak'],
  seed_link_open: ['seed'],
  return_visit: ['days_since_first'],
  clip_export: ['seed', 'success', 'method'],
  adfree_cta_view: ['round'],
  adfree_cta_click: ['round'],
};
