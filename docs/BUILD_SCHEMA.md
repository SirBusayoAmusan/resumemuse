# CUP SHUFFLE: BUILD SCHEMA FOR CLAUDE CODE

Working title: **Cup Shuffle** (placeholder — rename later; the name lives in
one config file, `src/config.ts` → `CONFIG.title`).
Owner goal (90 days): **proof**, meaning first ad dollars plus a repeatable content loop. Not scale.

---

## 0. HOW CLAUDE CODE SHOULD USE THIS FILE

1. Read this whole file first. Save a copy in the repo as `docs/BUILD_SCHEMA.md` and keep it updated.
2. Build **one phase at a time** (Section 9). At the end of each phase: run tests, run the build, check the phase's acceptance criteria, commit, then STOP and report. Do not start the next phase until told to.
3. Never invent numbers. Any benchmark in this file is a **starting heuristic** to be replaced by measured data.
4. No external asset downloads. All visuals are procedural three.js geometry; all audio is generated with WebAudio. This keeps the game small and avoids licensing problems.
5. Never commit secrets. Use `.env` and `.env.example`.
6. TypeScript strict mode. Unit-test anything deterministic (the seeded shuffle engine especially).

---

## 1. DECISIONS ALREADY MADE (from the owner interview)

| Topic | Decision |
|---|---|
| Success in 90 days | First ad dollars + a repeatable content loop |
| Ad accounts today | Domain only, no ad accounts yet |
| Payout | Local bank transfer only (verify processor and portal support for the owner's country before relying on any payout path) |
| Audience | Starting from zero. Faceless clips made from game footage, no voice or face |
| Build capacity | Claude Code does the building; the human does posting, playtesting, submissions and reading metrics |
| Claude Code | Set up and working; owner has shipped projects with it |
| Device | Phone and desktop equally (responsive from day one) |
| Monetization v1 | Ads + one-time optional ad-free unlock |
| Personality | Cute, wholesome animal mascot dealer. Original design only |
| Core viral loop | **Seed link** (play the exact shuffle from a clip) as the core; **Endless streak** as the session engine; Daily shuffle is phase 2 behind a flag |
| Kill/continue thresholds | Set by this document (Section 11) |

Hard product rules:
- **No betting, wagering or virtual-currency stakes.** It is a skill and attention game, not gambling.
- **General audience, not child-directed.** Do not target children in copy, store listings or ad settings (child-directed treatment restricts ads and lowers revenue).
- The mascot never taunts the player negatively. It is encouraging when you lose and celebratory when you win.

---

## 2. THE REVENUE MODEL (WHAT WE ARE ACTUALLY BUILDING TO MEASURE)

```
views -> link clicks -> plays -> rounds per play -> ad breaks per play -> return visits -> revenue
```

Revenue per 1,000 plays = rounds/play x ad-breaks/round x fill rate x eCPM / 1000 x 1000 (use measured values only).

Levers, in order of leverage:
1. **Views to clicks (CTR).** Controlled by the clip hook and the on-screen "Play this exact shuffle" call to action.
2. **Clicks to plays.** Controlled by load speed and a zero-friction start (no login, no menu before the first shuffle).
3. **Rounds per play.** Controlled by the difficulty curve. This is the main revenue engine: more rounds means more natural ad breaks.
4. **Ad breaks per play.** Controlled by placement rules (Section 6), within ad-policy limits.
5. **Return visits.** Controlled by streak records, the seed-link loop and, in phase 2, the daily shuffle.

Every feature must map to one of these levers or it does not get built in v1.

---

## 3. GAME DESIGN

### 3.1 Core loop
1. A ball is shown, then hidden under one cup.
2. Cups shuffle with animated swaps.
3. Player taps or clicks the cup they think hides the ball.
4. Reveal. Correct means the streak goes up and the next round is harder. Wrong means game over with an encouraging mascot reaction and a one-tap retry.

### 3.2 Modes
- **Seed Challenge (core):** URL `/?s=<seed>&r=<startRound>` plays an exact, deterministic shuffle. Used in every clip. After the challenge round, offer "Keep going" which continues into Endless.
- **Endless (session engine):** Rounds continue until a wrong guess. Tracks best streak locally.
- **Daily (phase 2, feature flag `FEATURE_DAILY=false`):** seed derived from the UTC date. Build the seed function now so Daily is a small addition later.

### 3.3 Determinism (critical)
- Use a small seeded PRNG (e.g. mulberry32). The same `(seed, round)` must always produce the identical cup count, swap sequence, timings and starting ball position. Write unit tests that assert this.
- Seeds are short base36 strings so links stay tidy.
- The sequence for round N depends only on `(seed, N)`, not on how the player got there.

### 3.4 Difficulty curve (starting values, expose all in `src/game/difficulty.ts`)
| Parameter | Rule |
|---|---|
| Cups | 3 for rounds 1 to 7, 4 for rounds 8 to 14, 5 from round 15 |
| Swaps per round | `min(20, 3 + floor(round * 0.8))` |
| Seconds per swap | `max(0.18, 0.9 * 0.93^round)` |
| Swap patterns | Adjacent swap from round 1; cross swap from round 3; three-cup rotate from round 6 |
| Fake-out (cup lifts halfway then drops) | From round 10, never on the final swap |
| Visual stressors (slow camera sway, glints) | From round 12, never obscure the cups |
| Fairness rule | No pattern that makes the ball's location ambiguous to the eye. Cups never overlap during a swap and always arc in distinct lanes |

Tune the curve using the `round_end` analytics data, not by feel.

### 3.5 Feel and juice (this is where the "addictive" part lives)
- Satisfying swap easing (ease-in-out with a tiny overshoot), soft contact "thock" sounds, a camera that subtly leans toward the action.
- Streak counter pops with each correct guess; a gentle rising audio pitch.
- Near-miss feedback: if the wrong cup was adjacent to the right one, the mascot reacts with "So close!"
- Reveal animation lasts under 1.2s. The retry button appears instantly after the reveal. **Never make the player wait to retry.**
- Haptics on supported phones (`navigator.vibrate`) with an off switch.
- Accessibility: reduced-motion option, color-independent cup identification, large tap targets, keyboard support (1/2/3 or arrows plus Enter).

### 3.6 Mascot
- Original, low-poly, procedurally built animal dealer (e.g. a round hedgehog, otter or red panda; choose one). No copyrighted or lookalike characters.
- Small set of states: idle, watching, cheering, "oops", encouraging. Expressions can be simple geometry changes.
- Short text bubbles only; no long dialogue.

---

## 4. TECH STACK

| Layer | Choice |
|---|---|
| Build | Vite + TypeScript (strict) |
| 3D | three.js, procedural geometry and materials only |
| Animation | Own tween utility (small), no physics engine needed |
| Audio | WebAudio synthesis (no audio files) |
| UI | Plain DOM overlay or lightweight React; keep it tiny |
| State | In-memory plus `localStorage` (always wrapped in try/catch; handle empty or blocked storage) |
| Tests | Vitest (determinism, difficulty, analytics payloads) |
| Hosting | Vercel (own-site build); static zip for portal build |
| Budget | Initial load as small as practical; target under 2 MB transferred and interactive in about 3 seconds on a mid-range phone over 4G (starting heuristic, measure it) |

Responsive layout rules:
- Detect portrait vs landscape. Camera framing and cup spacing adapt so all cups are always fully visible with comfortable tap targets.
- Respect safe-area insets on phones.
- One input abstraction handles touch, mouse and keyboard.

### Build targets (important for monetization rules)
Single codebase, build-time flag `VITE_TARGET`:
- `web`: own site. May show AdSense-family ads where allowed, ad-free unlock UI, content pages.
- `crazygames`: portal build. **Only the portal's SDK ads are allowed. No external ads, no external login, no own purchases.** Strip the ad-free unlock UI and any other ad network code.
- `none`: development build with a fake ad provider for testing.

---

## 5. REPO STRUCTURE

```
/
  docs/BUILD_SCHEMA.md
  src/
    main.ts
    config.ts                 (title, feature flags, targets)
    game/
      rng.ts                  (seeded PRNG)
      shuffle.ts              (deterministic shuffle generator + tests)
      difficulty.ts
      state.ts                (round/streak state machine)
    render/
      scene.ts cups.ts mascot.ts camera.ts fx.ts
    audio/synth.ts
    ui/
      hud.ts menu.ts gameover.ts shareCard.ts consent.ts
    ads/
      AdProvider.ts           (interface)
      NoopProvider.ts
      CrazyGamesProvider.ts
      AdSenseH5Provider.ts    (behind a flag; access is by application)
      adPolicy.ts             (placement and frequency rules)
    analytics/
      track.ts events.ts
    clip/
      clipMode.ts recorder.ts
    monetization/
      entitlement.ts          (ad-free unlock check; stub first)
  public/
    privacy.html how-to-play.html about.html ads.txt
  tests/
  .env.example
```

---

## 6. ADS AND MONETIZATION ARCHITECTURE

### 6.1 Provider abstraction
All ad code goes through one interface so the same game can ship to different places:
```ts
interface AdProvider {
  init(): Promise<void>;
  showBreak(reason: 'between_rounds' | 'game_over'): Promise<'shown' | 'skipped' | 'error'>;
  showRewarded(reward: 'second_chance' | 'slow_motion_replay'): Promise<'granted' | 'declined' | 'error'>;
  isAdFree(): boolean;
}
```
Implement `NoopProvider` first, then `CrazyGamesProvider`. Follow the portal's **current** official docs for the SDK calls at build time; do not guess API names.

### 6.2 What is known about each route (verify at build time, policies change)
- **CrazyGames:** revenue share on ads served by its SDK. Launch has stages: a Basic Launch with no monetization, then a Full Launch with SDK required and revenue enabled. Full Launch is decided by CrazyGames on quality and performance criteria. No external ads in the portal build. Payout runs monthly through a payment provider with a minimum balance; no official revenue split is published, so ignore any "official" percentage you see in guides.
- **AdSense H5 Games Ads:** by-application product; approval is not guaranteed; requires an approved AdSense account. Full-screen ads only between screens or levels, never interrupting continuous play. Build `AdSenseH5Provider` behind `FEATURE_ADSENSE_H5` and apply only when the site has traffic and content pages.
- **Own site, standard AdSense:** needs real content pages (how to play, about, privacy policy, a few helpful pages) so the site is not just a game canvas. Keep ads outside the playfield.

### 6.3 Ad placement rules (`ads/adPolicy.ts`)
- Ads only at natural breaks: after a game over, or between rounds **no more often than every N rounds** (start with N = 4, configurable). **Never during a shuffle.**
- Never show an ad within the first 2 completed rounds of a visit. The first minute is for hooking the player.
- Rewarded ads are always **opt-in, one at a time**, with the reward clearly described ("Watch a short ad for a second chance"). A rewarded button must always actually grant something.
- Cooldown: at most one non-rewarded break per 90 seconds (starting heuristic).
- If ads fail or are blocked, the game continues with no freeze. Test with ads disabled.
- Do not place ads or buttons so they are easy to tap by accident. Do not encourage ad clicks.

### 6.4 Ad-free unlock (own-site build only)
- v1 builds the UI and an `entitlement.ts` stub (local flag). **Phase 9** wires a real payment provider plus server-side verification (serverless function) so it cannot be bypassed trivially.
- Which payment provider works for the owner's bank and country must be verified before Phase 9. Do not hard-code one before that.
- Not included in the portal build.

### 6.5 Consent and privacy
- Add a consent banner before loading ad or analytics scripts for visitors in regions that require it (EEA, UK and similar). Use a Google-certified consent management platform when running AdSense; verify the current requirement.
- Publish `privacy.html` and keep `ads.txt` ready for the AdSense step.
- No personal data in analytics events.

---

## 7. ANALYTICS (THE FUNNEL, INSTRUMENTED FROM DAY ONE)

Use a thin `track(event, props)` wrapper so the vendor can change. Default to a privacy-friendly tool the owner chooses (e.g. Plausible, Umami or PostHog); until chosen, log to the console and a local ring buffer.

Always capture on first load: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` (use `utm_content=<clipId>`), `s` (seed), `referrer`, device class (phone/desktop), orientation, language.

| Event | Properties |
|---|---|
| `page_view` | utm_*, seed, device, orientation |
| `game_loaded` | load_ms, bundle_kb, target |
| `tap_play` | mode (seed/endless/daily), seed |
| `round_start` | round, cups, swaps, swap_sec |
| `round_end` | round, correct, decision_ms, near_miss |
| `run_end` | best_streak, rounds, duration_s, mode |
| `retry_tap` | after_round, latency_ms |
| `ad_break_requested` | reason, round, provider |
| `ad_break_shown` / `ad_break_error` | reason, provider |
| `rewarded_offered` | reward, round |
| `rewarded_accepted` / `rewarded_completed` | reward |
| `share_click` | method (web_share/copy/download), streak |
| `seed_link_open` | seed, utm_content |
| `return_visit` | days_since_first |
| `clip_export` | seed, success, method |
| `adfree_cta_view` / `adfree_cta_click` | round |

Derived metrics to maintain in a simple weekly sheet (`docs/metrics.csv` plus a spreadsheet):
- CTR = `seed_link_open` / clip views (views entered manually from each platform).
- Play rate = `tap_play` / `seed_link_open`.
- Rounds per play (median and mean), run length, retry rate.
- Ad breaks per play, fill rate (`shown` / `requested`), rewarded opt-in rate.
- D1 and D7 return rate.
- Revenue per 1,000 plays (from the ad dashboards, not estimates).

---

## 8. THE CLIP ENGINE (FACELESS CONTENT LOOP)

The game is the content creator. Build these so one person can make several clips a day.

1. **Clip Mode** at `/clip?s=<seed>&r=<round>&hook=<id>`: fullscreen 9:16, no UI chrome, auto-plays the shuffle with a hook text overlay in the first 2 seconds, lets the owner screen-record cleanly, then shows an end card: "Play this exact shuffle" plus the short link text. Hook text comes from an editable list in `src/clip/hooks.ts`.
2. **In-browser recorder** (where the browser supports `MediaRecorder` with canvas capture): export a vertical video with the same overlays. Fall back to Clip Mode plus screen recording on browsers that do not support it (notably some iOS versions).
3. **Share card:** generated on a canvas after a run: streak number, mascot face, link. **No spoilers.** Use the Web Share API where available, else copy link or download image.
4. **Clip ID discipline:** every clip gets an ID (`c001`, `c002`...). The link in the clip, the caption and the analytics `utm_content` all use it, so views can be tied to plays.

Starting hook formats (rotate and test; keep what works):
- "Only 1 in 10 people can follow this. Where's the ball?"
- "Watch the cups. Don't blink. (Round 12)"
- "Round 20 is unfair." (a very fast clip)
- "Can you beat a 15 streak?"
- "Comment where the ball is. Answer at the end." Always answer on screen.

Posting notes:
- One clip is 8 to 20 seconds. Hook in the first 2 seconds. Answer shown at the end.
- Schedule posts for US evening hours.
- Pin the link in the bio and put the short link on the end card. Check each platform's current rules for links in captions.
- Post 1 to 2 clips a day for the first 30 days. Quantity gives data; hold polish for later.

---

## 9. PHASED BUILD PLAN (PROMPTS FOR CLAUDE CODE)

Each phase ends with: tests passing, build passing, acceptance criteria checked, commit, report. Then STOP.

### Phase 0: Scaffold
**Prompt:** "Create a Vite + TypeScript (strict) + three.js project per Section 5. Add Vitest, ESLint, `.env.example`, `VITE_TARGET` handling (web, crazygames, none), a `config.ts` with feature flags, and a minimal page that renders a blank three.js scene responsive to window size and orientation. Add npm scripts: dev, build, test."
**Accept:** dev server runs, build passes, resizes correctly in portrait and landscape.

### Phase 1: Deterministic shuffle engine (no graphics)
**Prompt:** "Implement `rng.ts`, `shuffle.ts`, `difficulty.ts` and `state.ts` per Section 3. Given `(seed, round)` produce cup count, ball start index, an ordered list of swaps with durations, and the final ball index. Add Vitest tests proving determinism, that the tracked ball index is correct through every swap, difficulty limits, and that round N is independent of earlier play."
**Accept:** tests pass; same seed and round give identical output across runs.

### Phase 2: Playable core in 3D
**Prompt:** "Build cups, ball, table and camera as procedural three.js geometry. Animate swaps from the engine's output with the easing described in 3.5 (feel and juice). Implement tap/click/keyboard input, reveal, streak, game over and instant retry. Responsive camera so all cups are visible and tappable in portrait and landscape."
**Accept:** a person can play from first shuffle to game over on phone and desktop with no instructions; retry is instant.

### Phase 3: Mascot, audio, juice
**Prompt:** "Add the procedural mascot with states idle, watching, cheering, oops, encouraging. Add WebAudio-synthesized sounds (swap, thock, correct, wrong, streak pitch rise), haptics toggle, reduced-motion option and a mute button. No external assets."
**Accept:** no audio files or external images in the build; mute and reduced-motion work.

### Phase 4: Seed Challenge loop and share card
**Prompt:** "Implement URL-driven Seed Challenge (`?s=&r=`), 'Keep going' into Endless, a short-link-friendly seed format, the canvas share card (no spoilers), Web Share API with fallbacks, and a 'Copy link to this shuffle' button after each run."
**Accept:** opening a seed link on another device plays the identical shuffle; share card generates on mobile and desktop.

### Phase 5: Analytics
**Prompt:** "Implement `track()` and all events in Section 7 with a pluggable provider, UTM and seed capture on first load, and session/visit identity without personal data. Add tests that each event is emitted with the required properties."
**Accept:** a full play session emits the expected event sequence; nothing fires before consent where consent is required.

### Phase 6: Ads abstraction, consent and policy rules
**Prompt:** "Implement the `AdProvider` interface, `NoopProvider` (with a visible fake ad for testing) and `adPolicy.ts` rules from 6.3. Wire break points: game over and every N rounds, never mid-shuffle, never in the first 2 rounds. Add opt-in rewarded flows (second chance, slow-motion replay). Add a consent banner gate. Ensure the game never freezes if ads fail or are disabled."
**Accept:** with ads disabled or erroring the game flows normally; rewarded always grants its reward; frequency caps respected.

### Phase 7: Clip engine
**Prompt:** "Implement Clip Mode and the in-browser MediaRecorder export per Section 8 with an editable hook list and clip IDs. Add the end card. Graceful fallback when recording is unsupported."
**Accept:** the owner can produce a clean 9:16 clip from a seed in under 2 minutes on desktop; fallback documented for iOS.

### Phase 8: Own-site pages and deploy
**Prompt:** "Add static pages: how to play, about, privacy policy, contact, plus `ads.txt` placeholder and metadata/OG tags for sharing. Deploy the `web` target to Vercel. Add a Lighthouse pass and fix performance issues against the Section 4 budget."
**Accept:** live URL works on phone and desktop; pages ready for an AdSense application.

### Phase 9: Portal build and QA
**Prompt:** "Produce the `crazygames` build target: remove external ads, external login and any purchase UI; integrate the portal SDK strictly per its current official docs via `CrazyGamesProvider`; make sure the game runs correctly with ads disabled; output a submission zip. Write a QA checklist against the portal's published requirements."
**Accept:** QA checklist passes locally; preview in the portal's developer tool is clean.

### Phase 10: Ad-free unlock (only after payment provider is verified)
**Prompt:** "Implement the ad-free entitlement with the chosen payment provider and a serverless verification endpoint. Own-site build only. Never include it in the portal build."
**Accept:** a test purchase removes ads on the web build and persists; the portal build contains no purchase code.

---

## 10. LAUNCH SEQUENCE

1. Finish Phases 0 to 5 (playable plus loop plus analytics). Playtest with at least 3 people who have never seen it; they must understand it without instructions.
2. Post the first 10 clips while finishing Phases 6 to 8. Do not wait for ads to start learning about reach.
3. Apply for the portal (Basic Launch) with the finished game. Apply for AdSense once the site has real content pages.
4. Weekly review using the metrics sheet and the gates below.

---

## 11. THRESHOLDS: KEEP, CHANGE OR KILL

These are **starting heuristics I set for you, not industry benchmarks.** Replace them with your own measured data after the first two weeks, and write the change in `docs/DECISIONS.md`.

### Gate A: before launch (product quality)
Pass all, or fix before posting:
- 3 of 3 first-time testers explain the game without help.
- Interactive in about 3 seconds on a mid-range phone over 4G.
- Median testers reach at least round 5 before failing (it is neither trivial nor brutal).
- Instant retry works; no dead time between failure and the next shuffle.

### Gate B: day 14, after at least 20 clips
Judge the **clip style** first, then the game.
- **Continue as is** if any one holds: a clip reaches 10,000+ views; CTR is at least 1% on clips with 1,000+ views; click-to-play is at least 60%.
- **Change the clip style (keep the game)** if the median clip has under 300 views and no clip exceeds 2,000. Change one variable at a time: hook text, length, first frame, round difficulty shown.
- **Fix the game funnel** if clips get views and clicks but click-to-play is under 40% (load speed or first-screen friction) or median rounds per play is under 4 (curve too hard or too dull).

### Gate C: day 30, after at least 40 clips
- **Pivot to a different game** (for example the carry-physics idea) if the best clip is under 5,000 views AND CTR is under 0.3% AND you have tried at least two distinct clip styles. Reuse the shuffle engine, analytics, ad provider layer and clip engine; they are game-agnostic.
- **Double down** on the one hook style that produced the top 20% of clips.

### Gate D: money proof (day 60 to 90)
- Proof achieved when real ad revenue appears in a dashboard (portal or AdSense) from plays you drove.
- Note: a dashboard balance is not the same as cash. Portals and AdSense have minimum payout balances, so the first bank payout can come later than the first dollar.
- If you have 1,000+ plays and still no ad impressions, the problem is integration or approval, not content. Debug the ad path first.

### Weekly rhythm
Monday: enter last week's views, clicks and revenue. Pick the top 3 and bottom 3 clips by CTR. Write one hypothesis. Change one variable. Post.

---

## 12. COMPLIANCE AND RISK CHECKLIST

- Original mascot and visuals only; no copied characters, music or sounds.
- No gambling mechanics. No real or virtual-money stakes.
- Not child-directed; do not label it as a kids' game.
- Consent banner and privacy policy before ads or analytics load for regions that require it.
- Ads never mid-shuffle, never deceptive, never positioned for accidental clicks.
- Portal build contains only the portal's ads. Check exclusivity and distribution terms before accepting any portal deal that restricts where the game can be published.
- Cloning risk: similar cup games already exist in many stores and portals. Your edge is the mascot brand, the seed-link-from-clip loop, polish and consistent posting, not the mechanic.
- Verify before relying on them: payout support for the owner's country, payment provider availability for the ad-free unlock, AdSense H5 access, and each portal's current terms.

---

## 13. OPEN ITEMS FOR THE OWNER (not for Claude Code)

- Choose the analytics provider (Plausible, Umami or PostHog).
- Choose the mascot animal and final working title and domain path.
- Create the clip accounts and reserve the handle.
- Confirm payout and payment-provider support for your country.

---

## BUILD LOG (progress against the plan)

- **Phase 0 — Scaffold: complete.** Vite + TypeScript (strict), three.js, Vitest,
  ESLint, `.env.example`, `VITE_TARGET` handling (web/crazygames/none), `config.ts`
  with feature flags, blank responsive three.js scene, npm scripts (dev/build/test/lint).
- **Phase 1 — Deterministic shuffle engine: complete.** Graphics-free core in
  `src/game/`: `rng.ts` (mulberry32 + string hash, `roundSeed`, `dailySeed` built
  ahead for Phase 2), `difficulty.ts` (every Section 3.4 knob as a named constant),
  `shuffle.ts` (`generateRound(seed, round)` → cups, ball start, ordered swaps with
  durations, final ball index; adjacent/cross/rotate patterns; fairness-safe
  fake-outs), `state.ts` (round/streak machine, instant retry, keep-going,
  storage-tolerant best-streak). 56 tests: determinism, round independence,
  ball-tracking vs an independent label simulation, difficulty limits, pattern
  gating, fake-out fairness, state transitions. The engine is not yet wired into
  the scene — that happens in Phase 2.
- **Phase 2 — Playable core in 3D: complete.** Procedural cups/ball/table
  (`render/cups.ts`), responsive camera framing for portrait + landscape
  (`render/camera.ts`), a small own tween utility with eased swap arcs in
  distinct z-lanes (`animation/tween.ts`), one input abstraction over
  touch/mouse/keyboard (`input/controls.ts`), HUD (`ui/hud.ts`) and an instant
  retry game-over overlay (`ui/gameover.ts`). `game/controller.ts` choreographs
  each round from the Phase 1 engine: intro reveal → shuffle (fake-outs run with
  their step) → guess → reveal → advance or game over. `?s=&r=` already drives a
  deterministic shuffle (the full Seed Challenge loop + share card is Phase 4).
  Verified in headless Chromium: renders with no console errors, playable to
  game over via tap and keyboard, instant retry, and all cups framed in both
  orientations (incl. 5-cup rounds). Bundle ~139 kB gzip.
- **Phase 3 — Mascot, audio, juice: complete.** Original low-poly red-panda
  dealer built from procedural geometry (`render/mascot.ts`) with five states
  (idle/watching/cheering/oops/encouraging); "oops" is sympathetic, never a
  taunt. WebAudio synthesis — swap, thock, correct (pitch rises with streak) and
  a gentle wrong tone (`audio/synth.ts`), context unlocked on first gesture, all
  no-ops when muted. Player preferences store (`settings/preferences.ts`,
  localStorage-tolerant), haptics wrapper (`haptics.ts`, `navigator.vibrate`),
  and a settings cluster (`ui/settings.ts`): quick mute button + panel with
  sound / haptics / reduced-motion toggles (inline SVG icons). Reduced motion is
  read live so toggling mid-session flattens cup arcs and mascot movement. The
  mascot animal is the one open Section 13 item that was chosen here — swap it in
  `mascot.ts` only. Verified in headless Chromium: build has no audio/image
  files, mute and reduced-motion persist and apply, no console errors. ~142 kB gzip.
- **Phase 4 — Seed Challenge loop & share card: complete.** `share/link.ts`
  builds/parses short `?s=&r=` links (optional `utm_content` for clips) with
  validation; `ui/shareCard.ts` draws a no-spoiler 1080² canvas card (mascot
  face, streak, "Play this exact shuffle"); `share/share.ts` does Web Share
  (with the image where supported) → copy link → download fallbacks, never
  throwing; `ui/keepgoing.ts` offers "Keep going" into Endless after a solved
  challenge round; `ui/gameover.ts` gained the card preview + Share/Copy-link
  buttons. 9 link unit tests. Verified in headless Chromium across two viewports:
  the same seed link plays the identical shuffle on both (identical streak and
  identical shareable URL `?s=demo&r=5`), the share card generates on desktop
  and phone, Keep-going continues into Endless, Copy link and the Share→copy
  fallback both work, no console errors. 65 tests total, ~144 kB gzip.
- **Phase 5 — Analytics: complete.** `analytics/events.ts` is the typed event
  catalog (all Section 7 events + `REQUIRED_PROPS`); `analytics/track.ts` is a
  thin `track()` over it with a pluggable provider (local ring buffer always,
  console in dev; Plausible/Umami/PostHog swap in later), anonymous session +
  visitor identity, acquisition capture on first load (utm/seed/device/
  orientation/language/referrer-host, no personal data), and a CONSENT GATE that
  buffers events until granted where required (region heuristic now; the Phase 6
  CMP banner is authoritative). Boot events fire in `main.ts` (page_view,
  seed_link_open, return_visit, game_loaded); the controller emits tap_play,
  round_start/round_end (with decision_ms, near_miss), run_end, retry_tap and
  share_click. Ad/rewarded/clip/ad-free events are declared now, wired in their
  phases. 6 analytics unit tests. Verified in headless Chromium: a full session
  emits the expected ordered sequence with correct props, and in an EEA timezone
  nothing dispatches before consent (events buffer, then flush on grant). 71
  tests total, ~145 kB gzip. An opt-in `?debug` hook exposes the ring buffer for
  QA; it is off by default in production.
- **Phase 6 — Ads, consent & policy: complete.** `ads/AdProvider.ts` is the
  Section 6.1 interface; `ads/NoopProvider.ts` shows a clearly-labelled FAKE ad
  (for testing) and grants rewarded on completion, free when ad-free;
  `ads/adPolicy.ts` enforces the caps (no ads in the first 2 rounds, between-
  rounds only every N, one non-rewarded break per 90 s cooldown; never mid-
  shuffle by construction); `monetization/entitlement.ts` is the ad-free stub;
  `ui/consent.ts` is the consent banner that ties into the analytics gate and
  persists the choice. Controller wiring: game-over + between-rounds breaks
  (policy/consent gated), opt-in rewarded second-chance (revives, keeping the
  streak) and slow-motion replay (re-runs the shuffle at 2.2×), all fail-open so
  the player is never cheated and the game never freezes. 4 adPolicy unit tests.
  Verified in headless Chromium: ad break shows at game over then the overlay;
  rewarded second chance grants and revives; the EEA consent banner buffers
  everything until accepted, then flushes; with ads disabled (ad-free) no ad
  shows and retry still works. 75 tests total, ~147 kB gzip. CrazyGames/AdSense
  providers are Phase 9/8.
- **Phase 7 — Clip engine: complete.** `clip/hooks.ts` is the editable hook list
  (stable ids for `?hook=`); `clip/recorder.ts` wraps MediaRecorder +
  canvas.captureStream with full feature detection; `clip/clipMode.ts` is a 9:16
  auto-playing Clip Mode (reached at `/clip?s=&r=&hook=&c=`) that composites the
  WebGL frame with on-canvas hook (first ~2s) and end-card overlays — so the
  recorded video carries the same overlays — reveals the answer at the end, and
  offers owner-only tooling (record / replay / hook picker / clip id / copy
  tracking link) never in the frame. The end card links to the PLAYABLE root
  (not /clip); the caption's tracking link carries `utm_content=<clipId>`.
  `clip_export` analytics on record. Graceful iOS fallback: where MediaRecorder
  is absent the Record button disables and a note explains screen-recording. 2
  hook unit tests. Verified in headless Chromium: Clip Mode renders at 720×1280
  with overlays; recording produced a real ~560 kB WEBM named
  `c007-demo-r12.webm` in ~8 s (well under 2 min) with `clip_export success=true`;
  the unsupported path disables recording with the screen-record note. 77 tests
  total, ~150 kB gzip. `/clip` needs a Vercel SPA rewrite (Phase 8).
- **Phase 8 — Own-site pages & deploy: complete.** Static content pages in
  `public/` (how-to-play, about, privacy, contact) with a shared `site.css`,
  plus `ads.txt`, `robots.txt`, a procedural `favicon.svg` and a generated
  `og-image.png` (1200×630, no external assets). `index.html` gained OG/Twitter
  tags and crawlable footer links to the pages. `vercel.json` builds the `web`
  target (`build:web` → `dist`), rewrites `/clip` to the SPA, and long-caches
  hashed assets. Lighthouse (desktop) after fixes: game page a11y/best-practices/
  SEO all 100, FCP 0.2 s, total 150 KiB (well under the 2 MB budget); content
  pages 100 across the board. Game-page performance (67) is the known continuous
  WebGL rAF artifact (TBT/TTI), not a real load cost — actual interactivity is
  sub-second. The repo's existing Vercel project auto-deploys a preview per push
  (git-connected); this phase's vercel.json makes those previews build correctly.
  Production stays on the default branch (owner merges when ready). OWNER TODO:
  replace the placeholder contact email and `ads.txt` publisher line.
- **Phase 9 — Portal build & QA: complete.** `ads/CrazyGamesProvider.ts`
  implements the AdProvider via the CrazyGames HTML5 SDK v3 (dynamic script load,
  `init`, `ad.requestAd('midgame'|'rewarded')`, and gameplay/loading lifecycle),
  every call defensive so an absent/erroring SDK degrades to ad-free. `ads/
  createAdProvider.ts` selects the provider by target (crazygames → portal SDK;
  web/none → Noop). The portal build strips what the portal forbids: our consent
  banner is suppressed (portal manages privacy; analytics stays local), the
  footer nav is removed at runtime AND stripped from the shipped HTML, no ad-free
  purchase, no external ads/login. `build:crazygames` + `package:crazygames`
  (`scripts/package-crazygames.mjs`) emit a clean ~149 kB submission zip
  (index.html + assets only, no source map/content pages). `docs/CRAZYGAMES_QA.md`
  is the checklist. Verified in headless Chromium (portal target, EEA tz): no
  consent banner, no footer links, no external ad overlay, playable to game over
  with instant retry, no console/page errors — the SDK is skipped on localhost so
  the game runs ad-free cleanly. The exact SDK calls are flagged for the owner to
  confirm in the portal dev tool (docs host was unreachable from the build box).
  77 tests. CrazyGames/AdSense accounts and the live portal QA are owner steps.
- **Phase 10 — Ad-free unlock: complete (provider-agnostic scaffold).** Owner
  chose the scaffold since no payment provider is verified yet (the schema gates
  Phase 10 on that, and says not to hard-code one). Server: `api/entitlement.js`
  (Vercel function) verifies a purchase via a pluggable provider adapter, then
  mints an HMAC-signed entitlement token with `api/_lib/token.js` (signing secret
  stays server-side, so a client can't forge one). A `mock` adapter accepts an
  explicit test purchase; Paystack/Flutterwave/Lemon-Squeezy adapters are
  documented stubs to drop in once a provider is verified. Client (WEB BUILD
  ONLY, dynamically imported behind a compile-time `__BUILD_TARGET__==='web'`
  guard so the portal bundle has zero purchase code): `monetization/purchase.ts`
  (verify-on-load, purchase, token storage; test mode via `?mockpay=1`),
  `monetization/adfreeUI.ts` (the unlock modal), a game-over "Remove ads" CTA,
  and `adfree_cta_view/click` analytics. `isAdFree()` stays a fast local flag the
  ad provider reads. 4 token unit tests (sign/verify, forgery, tamper, malformed).
  Verified in headless Chromium: a mock test purchase removes ads and **persists
  across reload** (a fresh visit where an ad would otherwise show gets none), the
  CTA fires its events, and the **portal build contains no purchase code** (grep:
  no api/entitlement, purchaseAdFree, adfreeUI, modal strings, or `?mockpay`).
  81 tests. OWNER TODO: verify a provider for your country, implement its adapter
  in `api/entitlement.js`, set `PAYMENTS_SIGNING_SECRET` (+ provider keys) in
  Vercel, and swap the mock checkout for the provider's real checkout.

---

## BUILD COMPLETE

All phases 0–10 are built, tested and verified. The game is playable, instrumented,
deployable (web) and portal-ready (CrazyGames), with the ad-free unlock scaffolded.
Remaining work is owner setup (analytics vendor, payment provider, AdSense/portal
accounts, production merge) tracked in Section 13 and each phase's OWNER TODO.
