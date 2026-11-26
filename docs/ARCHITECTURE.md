# Cutly architecture

Cutly is split into **layers** and **feature modules**. The goal: each feature can grow, be
rewritten or be handed to another developer without touching the others.

```
            ┌───────────────────────────────────────────────┐
  app       │ App.tsx · navigation · bootstrap (wiring)      │  may import everything (features only via index.ts)
            └───────────────────────────────────────────────┘
            ┌──────┬────────┬───────────┬────────┬─────────┬─────────┬────────────┐
  features  │ home │ editor │ templates │ export │ library │ account │ onboarding │ magic │  never import each other
            └──────┴────────┴───────────┴────────┴─────────┴─────────┴────────────┘
            ┌───────────────────────────────────────────────┐
  shared    │ ui kit · net · media · fonts · content · utils │  reusable building blocks (≥ 2 features)
            └───────────────────────────────────────────────┘
            ┌───────────────────────────────────────────────┐
  core      │ project model · engine bridge · navigation     │  the app's foundation, no UI kit,
            │ routes · templates format · premium · theme    │  imports nothing above it
            └───────────────────────────────────────────────┘
            ┌───────────────────────────────────────────────┐
  native    │ Kotlin VideoEngine (Media3) com.cutly.engine.* │  reads the project JSON only
            └───────────────────────────────────────────────┘
```

**Allowed imports:** `app → features → shared → core` (only downwards).
Enforced by ESLint (`no-restricted-imports` in `.eslintrc.js`); `npx eslint src` fails on a violation.

| Rule | Why |
|---|---|
| A feature never imports another feature (not even its `index.ts`). | Features stay independent. To reuse code, move it down to `shared` or `core`. To open another feature's screen, `navigation.navigate('<Route>')`. |
| `core` imports nothing from `shared`, `features` or `app`. | The foundation must not depend on UI or features. |
| `shared` imports only `core`. | Building blocks must not know about features. |
| `app` uses a feature only through `@features/<name>` (its `index.ts`). | Each feature's `index.ts` is its public API; everything else is private. |
| Relative imports only inside one module; across modules use aliases. | `@app/…`, `@core/…`, `@shared/…`, `@features/<name>`. Configured in `babel.config.js` + `tsconfig.json`. |
| Core needs something from a feature? Use a hook that the app plugs in. | Example: `setAlwaysOfflineTemplates()` in `core/templates/installed.ts`, wired in `app/bootstrap.ts`. |

## Folders

```
src/
  app/                    App shell
    App.tsx               providers, alert host, calls bootstrap()
    bootstrap.ts          plugs features into core hooks at startup
    navigation/           RootNavigator (tabs + stack)
  core/                   Foundation (no feature code)
    project/              project JSON types (single source of truth), store, edits, migrate,
                          auto-save, export size info, promo outro
    engine/               VideoEngine bridge (every native method), CutlyPreview view, codegen spec
    navigation/routes.ts  RootStackParamList: every route + params (features navigate by name)
    templates/            template FORMAT: catalog entry types + categories, recipe, installed packages
    exports/              exported-videos library (storage)
    premium/  settings/  config/  theme/
  shared/                 Reusable building blocks
    ui/                   AppAlert (showAlert), Sheet/ToolBar/Tile, Slider, ColorPicker, OfflineBanner
    net/                  requireOnline, useOnline
    media/                pickMedia, useThumbnails
    content/              music + sticker catalogs, downloads, MusicSheet
    fonts/  utils/
  features/
    home/                 Home tab, drafts list, all drafts
    editor/               editor screen, media picker, timeline/, tools/ (one sheet per tool), store/
    templates/            screens/, data/ (built-in, scene, event templates + bundled catalog),
                          catalog loading, download cache, fill
    export/               export screen + error messages
    library/              Exports tab + player
    account/              Me, Settings, Sign in, Paywall
    onboarding/           first run
    magic/                center tab +: pick a photo / video, analyzeMedia, 15 ranked looks
  types/                  ambient .d.ts only
```

### Anatomy of a feature

```
features/<name>/
  index.ts        public API: the screens (and anything app/bootstrap needs). Nothing else is public.
  screens/        one file per route
  components/     UI used only by this feature
  store/          zustand stores only this feature uses
  data/           bundled data / generators (templates)
  assets/         images / json only this feature uses (create when needed)
  <domain>.ts     feature logic (e.g. templates/fill.ts)
```

## Where does new code go?

| You are adding… | Put it in |
|---|---|
| A new editor tool | `features/editor/tools/<Tool>Sheet.tsx` (+ engine support in Kotlin) |
| A new screen | its feature's `screens/`, the route in `core/navigation/routes.ts`, register in `app/navigation` |
| A whole new area (e.g. Creators, Phase 5) | `features/creators/` with its own `index.ts` |
| A component two features need | `shared/ui/` (generic) or `shared/<topic>/` |
| A new field in the project JSON | `core/project/types.ts` (ask first, CLAUDE.md) + Kotlin reader |
| A new native method | Kotlin `VideoEngineModule` + document it in `core/engine/VideoEngine.ts` |
| Built-in templates | `features/templates/data/` |

## Native engine (android/app/src/main/java/com/cutly/engine)

| Package | Responsibility |
|---|---|
| `engine` | React Native bridge only: `VideoEngineModule`, `VideoEnginePackage` |
| `composition` | project JSON → Media3 Composition (shared by preview and export) |
| `export` | preflight checks, error codes, export log |
| `preview` | CutlyPreview native view (CompositionPlayer) |
| `anim` · `transition` · `effects` · `background` · `pip` | GL effects: clip animation / camera blur, transitions, filters + look FX, canvas, picture-in-picture |
| `text` · `sticker` | text rendering + animation, sticker overlays |
| `audio` | audio processors (voice FX, fades, volume) |
| `media` · `storage` · `device` · `tools` · `templates` | probing / thumbnails, drafts + settings files, device caps, tool helpers, template packages |

## Assets

| Asset | Owner | Location |
|---|---|---|
| Music / sticker catalogs | shared/content | `src/shared/content/*.json` |
| Bundled template catalog | features/templates | `src/features/templates/data/templates.json` |
| Fonts | shared (engine + UI) | `android/app/src/main/assets/fonts` |
| Template sample art + beats | features/templates | `assets/template-samples`, `assets/template-music` |
| Stickers, backgrounds, outro, PiP carrier | editor / engine | `assets/stickers`, `backgrounds`, `outro`, `pip` |

Native asset folders keep their paths on purpose: saved drafts store `asset:///…` URIs, so
moving them would break existing projects. New feature-only native assets go in a folder named
after the feature (e.g. `assets/templates-<name>/`).

## Checks before every change

```
npx tsc --noEmit                 # types
npx eslint src                   # style + module boundaries
npx jest                         # unit tests
cd android && ./gradlew :app:compileDebugKotlin
```
