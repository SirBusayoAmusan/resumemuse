# Cup Shuffle

> Working title — rename in `src/config.ts` (`CONFIG.title`).

A small, wholesome cup-shuffle reaction game. Watch the cups, find the ball,
build a streak. Built as a faceless-content + ads product; the full plan lives
in [`docs/BUILD_SCHEMA.md`](docs/BUILD_SCHEMA.md).

Not gambling, not child-directed. See the schema's Section 1 and Section 12.

## Stack

- Vite + TypeScript (strict)
- three.js — all visuals are procedural geometry (no asset downloads)
- WebAudio for sound (no audio files)
- Vitest for tests, ESLint for linting

## Scripts

```bash
npm install
npm run dev     # local dev server
npm run build   # type-check + production build
npm test        # run unit tests
npm run lint    # lint
```

## Build targets

Set `VITE_TARGET` at build time (Section 4 of the schema):

```bash
VITE_TARGET=web        npm run build   # own-site build (ads + ad-free unlock UI)
VITE_TARGET=crazygames npm run build   # portal build (portal SDK ads only)
VITE_TARGET=none       npm run dev     # development (fake ad provider)
```

## Status

**Phase 0 (scaffold) complete.** Blank responsive three.js scene, config +
feature flags, test/lint/build pipeline. See the phased plan in the schema.

## History

This repository previously hosted **ResumeMuse**. That code remains in git
history and is tagged `resumemuse-archive-pre-cupshuffle` for recovery.
