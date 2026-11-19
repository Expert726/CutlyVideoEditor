# Prompts for building Cutly with Claude Code

Use these one at a time, in order. Wait until each one works on your phone before sending the next.
`CLAUDE.md` must be in the project root first (Claude Code reads it automatically).

---

## Prompt 0 — Kickoff (send first)

```
Read CLAUDE.md, SETUP.md and everything in src/ and android/app/src/main/java/com/cutly/engine/.

This is Cutly, a CapCut-style Android video editor built only with free libraries
(React Native CLI + Kotlin + Google Media3). The starter code is already copied in.

Do this:
1. Check the setup steps in SETUP.md were applied correctly (gradle deps, MainApplication
   registration, App.tsx export, minSdk 26). List anything missing.
2. Check the Media3 version in android/app/build.gradle and tell me if any API used in
   CompositionBuilder.kt / TimedTextOverlay.kt / VideoEngineModule.kt changed in that version.
3. Run `cd android && ./gradlew assembleDebug` and `npx tsc --noEmit` and fix any errors.
4. Don't add features yet. Report what you fixed and how I test on my phone.
```

## Prompt 1 — Phase 1: engine proof

```
Goal of Phase 1: prove the free engine works on a real low-end phone.
Flow: Home → pick 2 videos + 1 photo → Editor (trim + text) → Export 1080p → saved to gallery.

Tasks:
1. Make the Phase 1 flow work end to end. Fix any export errors (photo + video mix,
   videos with different sizes/rotation, video with no audio).
2. Add export logging: device model, resolution, fps, clip count, total length, export time.
3. Add a "Test export" debug button on Home that builds a project from 3 sample files in
   the app assets, so I can test export fast without picking media.
4. Handle errors in plain words for the user (file missing, not enough storage, codec not supported).

Before changing the project JSON shape or adding a library, show me options first.
At the end give me a test checklist and a table of what to measure on my phone.
```

## Prompt 2 — Phase 2a: preview player

```
Phase 2a: real preview in the Editor (UI canvas "3 · Editor": 9:16 preview, play/pause, undo/redo).

Show me 2–3 options first for the preview (e.g. Media3 CompositionPlayer in a native view,
ExoPlayer playlist + RN text overlay, etc.) with pros/cons for: speed on low-end phones,
how close preview matches export, how hard to build. Wait for my choice, then build it.
Preview must update when the project JSON changes (trim, text, order).
```

## Prompt 3 — Phase 2b: timeline

```
Phase 2b: the timeline (UI canvas "3 · Editor": ruler, clip track with thumbnails,
text track purple, audio track teal, playhead, trim handles).

Add react-native-reanimated + react-native-gesture-handler.
Features: scroll + pinch zoom, drag trim handles, split at playhead, long-press reorder,
delete, tap to select. Generate clip thumbnails natively (Media3 / MediaMetadataRetriever) and cache them.
Timeline only edits the project JSON through the zustand store.
Show me the component structure first, then build.
```

## Prompt 4 — Phase 2c: tools

```
Phase 2c: editor tools from the bottom toolbar (UI canvas: edit, audio, text, stickers,
filters, ratio, speed, canvas/background).
Build them one by one in this order: text (font, color, position drag on preview, timing),
music (pick from device + volume + start offset), ratio, speed, filters (Media3 color effects / LUT),
stickers (Lottie / PNG overlays), background (blur / color).
For each tool: extend the project JSON (show me the change first), add Kotlin export support,
add preview support, then UI. One tool per change.
```

## Prompt 5 — Phase 2d: drafts + export screen

```
Phase 2d: save projects as drafts (JSON file per project in app storage + thumbnail),
list drafts on Home, open/rename/duplicate/delete.
Polish Export screen to match UI canvas "4 · Export" (720p/1080p, 30/60 fps, watermark row,
progress, share buttons). Copy picked media into app storage so drafts don't break
when the user deletes files from the gallery — show me the storage plan first.
```

## Prompt 6 — Phase 4: templates (later)

```
Phase 4: templates (UI canvas row "Template flow" T1–T4).
Templates are the same project JSON with `slot: true` clips, packaged as a zip
(recipe.json + assets: fonts, music, stickers). Catalog in Firebase (Firestore + Storage free tier).
Flow: Templates list → preview video → "Use template" → fill numbered slots → quick edit → export.
Packages are downloaded once and cached; rendering is fully offline.
Show me the Firestore structure and package format first.
```

---

## Tips
- One prompt = one feature. If Claude Code starts touching many unrelated files, stop it.
- After every prompt: build, test on the phone, commit to git (`git commit -m "phase 1: ..."`).
- If export fails, copy the full `adb logcat | grep -i -E "cutly|media3|transformer"` output into the chat.
