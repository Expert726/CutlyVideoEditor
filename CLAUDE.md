# Cutly — project rules for Claude Code

Put this file in the root of the React Native project. Claude Code reads it automatically.

## What we are building
A CapCut-style video editor for Android. Editor first, templates second (Phase 4), creator program later.
Everything is built in-house with free / open-source libraries. **No paid SDKs, no trial SDKs** (no IMG.LY, Banuba, Meishe). FFmpegKit is retired — don't use it.

## Stack
- React Native CLI + TypeScript (UI, navigation, state)
- Kotlin native module `VideoEngine` (android/app/src/main/java/com/cutly/engine/)
- Google Media3: Transformer + Effect for export, ExoPlayer / CompositionPlayer for preview
- zustand for state, react-navigation, react-native-image-picker, @react-native-camera-roll/camera-roll
- Later: react-native-reanimated + react-native-gesture-handler (timeline), Lottie (stickers), Firebase free tier (templates catalog, auth)

## Architecture rules
1. **The project JSON (`src/core/project/types.ts`) is the single source of truth.** UI edits the JSON; the engine only reads it. Templates are the same format with `slot: true` clips — never invent a second format.
2. JS never does video processing. All decoding / encoding / effects happen in Kotlin with Media3.
3. Bridge stays small: `export(projectJson)`, `cancel()`, progress events. Add new native methods only when needed, and document them in `src/core/engine/VideoEngine.ts`.
4. Media3 Transformer runs on the main Looper — keep it there.
5. Everything must work offline. Network is only for downloading templates / music.
6. Target low-end phones: test on a 3–4 GB RAM device. 1080p30 export must not crash.
7. **Module boundaries** (docs/ARCHITECTURE.md): `src/app` → `src/features/*` → `src/shared` → `src/core`. A feature never imports another feature (share through `shared`/`core`, navigate by route name); `core` imports nothing above it. ESLint enforces this — never silence `no-restricted-imports`. Cross-module imports use `@app` / `@features/<name>` / `@shared/...` / `@core/...`; relative imports only inside one module.

## Code style
- TypeScript strict, functional components, hooks. No class components.
- Colors / spacing only from `src/core/theme/index.ts` (matches the UI design canvas).
- Kotlin: one responsibility per file, `@OptIn(UnstableApi::class)` on Media3 classes.
- Small PRs: one feature per change.

## How to work with me
- Before any big change (new library, new native method, changing the project JSON shape, refactor across files): **show me 2–3 options with pros/cons and wait for my OK.**
- Small bug fixes inside one file: just do it and tell me what changed.
- After each task: tell me how to test it on the phone in 3–5 steps.
- Never add a paid or closed-source dependency.

## Phases
- Phase 0 — Setup (done when app runs on phone)
- Phase 1 — Engine proof: pick media → trim → text → export 1080p to gallery
- Phase 2 — Editor MVP: real preview, timeline with drag trim/split/reorder, text tool, music, stickers, filters, speed, ratio, drafts
- Phase 3 — Launch: onboarding, premium (watermark), crash reporting, Play Store
- Phase 4 — Templates: Firebase catalog, template package (recipe.json + assets zip), fill slots, quick edit
- Phase 5 — Creators: Template Builder opened to creators
