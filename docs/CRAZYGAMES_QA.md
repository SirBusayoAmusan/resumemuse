# CrazyGames portal build — QA checklist

Build the submission bundle:

```bash
npm run package:crazygames   # builds VITE_TARGET=crazygames and writes cup-shuffle-crazygames.zip
```

The zip contains only the game: `index.html`, `favicon.svg`, `assets/` (JS + CSS).
No source map, no own-site content pages, no `ads.txt`/`robots.txt`/`og-image`.

Legend: ✅ verified locally (headless Chromium) · ☐ owner must verify in the
CrazyGames **developer / QA tool** (that preview can't run from this build box).

## Build & bundle
- ✅ Portal target builds (`build:crazygames`) and zips (~149 KiB).
- ✅ Zip layout is flat: `index.html` at the root, assets under `assets/`.
- ✅ No source map shipped; no content pages / ads.txt / robots / og-image.
- ✅ `index.html` contains no navigation links out of the game (the footer nav is
  stripped from the portal HTML and also removed at runtime).

## Monetization policy (portal build only)
- ✅ Only the portal SDK may serve ads — no AdSense / external ad network code
  runs in this target (provider is `CrazyGamesProvider`, selected by target).
- ✅ No ad-free purchase / IAP UI (`isAdFree()` is always false on the portal;
  `FEATURE_ADFREE_UNLOCK` is off for this target).
- ✅ No external login.
- ✅ Our own consent banner is suppressed (the portal manages privacy/consent);
  our analytics stays local (ring buffer), no personal data, no external vendor.

## SDK integration — CONFIRM against current official docs ☐
`src/ads/CrazyGamesProvider.ts` uses the HTML5 SDK **v3** surface below. These
must be confirmed in the portal docs/QA tool before Full Launch (the docs host
was unreachable from the build environment, so they are implemented from the
documented v3 API and isolated to this one file):
- ☐ Script `https://sdk.crazygames.com/crazygames-sdk-v3.js` loads and exposes
  `window.CrazyGames.SDK` (loaded dynamically; **skipped on localhost** so local
  QA has no failed-load noise).
- ☐ `await SDK.init()` resolves on the portal.
- ☐ `SDK.game.sdkGameLoadingStart()` / `sdkGameLoadingStop()` around load.
- ☐ `SDK.game.gameplayStart()` / `gameplayStop()` around active play and ad breaks.
- ☐ `SDK.ad.requestAd('midgame', { adFinished, adError })` for interstitials.
- ☐ `SDK.ad.requestAd('rewarded', { adFinished, adError })` for rewarded ads.
- ☐ Rewarded grants on `adFinished`; `adError` declines (no reward).

## Ad placement (Section 6.3)
- ✅ Ads only at natural breaks (game over / between rounds) — never mid-shuffle.
- ✅ No ad within the first 2 completed rounds of a visit.
- ✅ Between-rounds breaks only every N rounds; one non-rewarded break per 90 s.
- ☐ On the portal, confirm interstitials actually show at those breaks and that
  rewarded second-chance / slow-mo replay grant on completion.

## Robustness
- ✅ Runs correctly with ads disabled / SDK absent — ad calls fail open and the
  game never freezes (verified: play to game over + instant retry with no SDK).
- ✅ No console or page errors in the portal build locally.
- ✅ `gameplayStart/Stop/loadingStop` are no-ops when the SDK isn't present.

## Gameplay & UX
- ✅ Playable first shuffle → game over with no instructions; instant retry.
- ✅ Responsive in portrait and landscape; all cups visible; large tap targets.
- ✅ Keyboard play, reduced-motion, mute and haptics toggles all present.
- ☐ Test in the portal tool at several window sizes and on a touch device.

## Pre-submission (owner)
- ☐ Upload `cup-shuffle-crazygames.zip` in the CrazyGames developer dashboard.
- ☐ Run the portal QA tool; confirm the SDK checks above and a clean preview.
- ☐ Basic Launch first (no monetization), then request Full Launch once quality
  criteria are met and the SDK is wired (Section 6.2).
- ☐ Confirm payout support for your country before relying on revenue.
