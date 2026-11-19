# Cutly — setup (Android, free stack)

Everything here is free / open source. No paid SDKs.

## 1. Install once on your PC

| Tool | Version | Notes |
|---|---|---|
| Node.js | 20 LTS or newer | `node -v` |
| JDK | 17 (Zulu or Temurin) | `java -version` |
| Android Studio | latest stable | install SDK Platform 35+, Build-Tools, NDK not needed |
| Android phone | Android 8+ (API 26+) | real device is better than emulator for video encoding |

Set `ANDROID_HOME` and add `platform-tools` to PATH (Android Studio → SDK Manager shows the path).

## 2. Create the React Native app

```bash
npx @react-native-community/cli@latest init Cutly --package-name com.cutly
cd Cutly
```

## 3. Install JS packages

```bash
npm i @react-navigation/native @react-navigation/native-stack @react-navigation/bottom-tabs \
      react-native-screens react-native-safe-area-context \
      zustand react-native-image-picker @react-native-camera-roll/camera-roll
```

(Reanimated + gesture-handler come in Phase 2 when we build the timeline.)

## 4. Copy the starter files in

- Copy `src/` from this kit into the project root (next to `App.tsx`).
- Replace the project's `App.tsx` with: `export { default } from './src/App';`
- Copy `android-engine/*.kt` into
  `android/app/src/main/java/com/cutly/engine/` (create the `engine` folder).

## 5. Android native setup

**a) `android/app/build.gradle`** — inside `dependencies { ... }` add:

```groovy
def media3 = "1.8.0" // check latest stable: developer.android.com/jetpack/androidx/releases/media3
implementation "androidx.media3:media3-transformer:$media3"
implementation "androidx.media3:media3-effect:$media3"
implementation "androidx.media3:media3-common:$media3"
implementation "androidx.media3:media3-exoplayer:$media3"
```

Also make sure `minSdkVersion` is 26 or higher (in `android/build.gradle`).

**b) `android/app/src/main/java/com/cutly/MainApplication.kt`** — register the engine:

```kotlin
import com.cutly.engine.VideoEnginePackage
...
override fun getPackages(): List<ReactPackage> =
    PackageList(this).packages.apply {
        add(VideoEnginePackage())
    }
```

**c) `android/app/src/main/AndroidManifest.xml`** — for saving to gallery on old phones (Android 9 and below):

```xml
<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />
```

## 6. Run

```bash
npm start          # terminal 1
npm run android    # terminal 2, phone connected with USB debugging on
```

## 7. Test the engine proof (Phase 1 goal)

1. Home → **New project** → pick 2 videos + 1 photo.
2. Editor → type a text (e.g. "Eid Mubarak") → **Export**.
3. Export screen shows progress → video saved to gallery.

If that works on a low-end phone, the free engine is proven and we move to Phase 2 (real timeline UI).

## Folder layout

```
src/
  App.tsx                 navigation container + theme
  theme.ts                colors / spacing (matches the UI canvas)
  types/project.ts        project JSON format (also used by templates later)
  store/projectStore.ts   current project state (zustand)
  engine/VideoEngine.ts   JS bridge to the Kotlin engine
  navigation/RootNavigator.tsx
  screens/                Home, MediaPicker, Editor, Export, Templates (stub), Me (stub)
android-engine/
  VideoEngineModule.kt    RN module: export(projectJson) + progress events + cancel
  VideoEnginePackage.kt   registers the module
  CompositionBuilder.kt   project JSON -> Media3 Composition
  TimedTextOverlay.kt     text that shows only between start/end time
```
