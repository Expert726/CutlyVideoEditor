# How to make and upload a Cutly template

## 1. Turn on Designer mode (once)
Me tab → tap the **"Me"** title **7 times** → **🎨 Designer mode: ON**.

## 2. Build the template in the Editor
1. Make a normal project: clips, text, music, stickers, effects, ratio. Use **Cutly's built-in fonts** (custom font files aren't packaged yet).
2. For every clip users should replace: select it → **Make slot**. A **Slot 1, 2, …** badge appears on the timeline (numbered left to right). The clip you used becomes the sample shown in the preview; its length becomes the slot length.
3. For every text users may change: select it → **Editable by user**.
4. Main toolbar → **Save as template** → name, category, Premium on/off → **Build package**.
   Cutly renders `preview.mp4` (540p), makes `cover.jpg`, copies every used file, and creates
   `<id>-v<version>.zip` (the version goes up by 1 each time you rebuild the same name).
5. Tap **Share** → save the zip to Drive / send it to your computer.

## 3. Upload in the Firebase console (one template)
Unzip the package on your computer: you need `cover.jpg` and `preview.mp4` from inside it, plus the zip itself.

**Storage** → Files → folder `templates/<id>/` (create it) → upload:
- `<version>.zip` (the whole package, e.g. `3.zip`)
- `cover.jpg`
- `preview.mp4`

For each file, click it → copy the **download URL** (the `…?alt=media` link).

**Firestore** → collection `templates` → **Add document**, Document ID = `<id>`:

| Field | Type | Example |
|---|---|---|
| id | string | `eid-glow` |
| name | string | `Eid Glow` |
| category | string | `eid` (advanced, islamic, pakistan, celebrations, days, eid, wedding, birthday, travel, love, trending, other) |
| ratio | string | `9:16` |
| durationMs | number | `15000` |
| slotCount | number | `5` |
| premium | boolean | `false` |
| coverUrl / previewUrl / packageUrl | string | the 3 download URLs |
| sizeBytes | number | zip size in bytes |
| version | number | `3` (same as the zip name) |
| order | number | `10` (lower = shown first) |
| createdAt | timestamp | now |
| published | boolean | `true` (set `false` to hide it) |

`id`, `name`, `category`, `ratio`, `durationMs`, `slotCount` and `version` are in the zip's
`recipe.json` → `"template"` block: copy them from there.

**Updating a template:** rebuild with the same name (version + 1), upload `<newVersion>.zip`,
then change `packageUrl`, `version` (and cover/preview if they changed). Phones download the new
version the next time the template is used.

## 4. Security rules (once per Firebase project)
Firestore → Rules: paste `firebase/firestore.rules`. Storage → Rules: paste `firebase/storage.rules`.
Both allow **public read** of the catalog/files and **no writes from the app**.

## 5. Connect the app (once)
In `src/config/firebase.ts` set `projectId` and `storageBucket` (Firebase console → Project settings).
Until then the app uses `src/features/templates/data/templates.json` (same fields as the Firestore document).
