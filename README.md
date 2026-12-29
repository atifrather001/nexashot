# NexaShot

NexaShot is a free, open source screenshot tool for Mac and Windows, by **NexaSecure Cloud and AI**. Capture an area, a
window, the whole screen or a long scrolling page, mark it up with arrows, text and blur, or copy the text out of it
with OCR. Nothing is uploaded.

**[Download NexaShot](https://atifrather001.github.io/nexashot/)**

![NexaShot](docs/screens/home.png)

## What it does

* **Capture**: select an area (All-in-One), the whole screen, a single window or a long
  scrolling area, from the app, the menu bar / tray icon, or a global shortcut that works from any app.
* **Grab Text**: copy the text from any part of the screen (read on your computer, nothing uploaded).
* **Mark up**: arrows, lines, shapes, callouts with text and an aimable pointer, text boxes,
  numbered steps, blur, highlight, spotlight, magnify, cut out, fill, a 54-stamp library,
  eraser, crop and resize. Every mark stays editable.
* **Selection tool**: select part of the capture to fill, delete, move, duplicate or copy it.
* **Export**: copy to the clipboard or save a PNG. Everything stays on your computer.
* **Library**: every capture is saved automatically and listed in the app.

## Download

Get the installers from [Releases](../../releases):

| File | For |
|---|---|
| `NexaShot-Setup-<version>-x64.exe` | Windows 10/11 installer |
| `NexaShot-Portable-<version>-x64.exe` | Windows, no install needed |
| `NexaShot-<version>-arm64.dmg` | Mac with Apple silicon |
| `NexaShot-<version>-x64.dmg` | Mac with an Intel chip |

* **Windows**: the installer isn't code-signed yet, so SmartScreen shows "Windows protected your PC".
  Click **More info**, then **Run anyway**.
* **Mac** (macOS 13 or later): the app isn't notarized, so macOS blocks the first launch. Open
  **System Settings → Privacy & Security**, scroll down and click **Open Anyway** (on macOS 13 and 14,
  right-click the app → **Open** also works). The first capture asks for Screen Recording permission; turn it on, then quit and reopen NexaShot.

## Updating

From version 1.11.0, click **Check for Updates** in **Settings**, in **About**, or in the menu bar / tray menu.
If there's a newer release, NexaShot downloads the right installer for your computer into Downloads, checks it
against the checksum GitHub publishes, and opens it. Quit NexaShot and finish the install as usual. NexaShot only
contacts GitHub when you click. Older versions don't have the button, so download 1.11.0 or later once by hand.

## Shortcuts

Capture shortcuts work from any app and can be changed in **Settings** (bottom of the sidebar).

| Capture | macOS | Windows |
|---|---|---|
| Select an area (All-in-One) | ⌘ ⇧ A | Ctrl+Shift+A |
| Fullscreen | ⌘ ⇧ ⌥ F | Ctrl+Shift+Alt+F |
| Front window | ⌘ ⇧ ⌥ W | Ctrl+Shift+Alt+W |
| Scrolling capture | ⌘ ⇧ ⌥ S | Ctrl+Shift+Alt+S |
| Grab Text | ⌘ ⇧ ⌥ T | Ctrl+Shift+Alt+T |

NexaShot won't let you pick keys that other capture tools or the OS already use for screenshots
(Print Screen, Ctrl+Shift+C, ⇧ ⌘ O, Win+Shift+S, ⌘ ⇧ 3/4/5), so it can run alongside them.

### Picking a window or panel

While you choose an area, NexaShot highlights the window under the pointer, or the panel inside it.
Click to capture what is highlighted, or drag to draw your own area. Turn the mouse wheel up (or press
↑) for the larger panel or whole window around it, and down (↓) to go back in. On a Mac, panels inside
windows need NexaShot switched on in System Settings > Privacy & Security > Accessibility; whole
windows work without it.

### Scrolling capture

Click the part of a window that scrolls (a web page, a chat, a long document) or drag around it, then scroll it
down with the mouse wheel or trackpad. NexaShot watches the area, finds how far the content moved
each time and joins the pieces into one tall image. A sticky header or footer appears once, at the
top or bottom. Click **Done** on the bar under the area when you reach the end (or **Cancel** / Esc).
If you scroll too fast the bar says so; scroll back up a little and carry on.

### Grab Text

Drag around any text on screen. NexaShot reads it **on your computer** (Apple's Vision framework on
macOS 13+, the OCR engine built into Windows 10/11), copies it to the clipboard and shows it so you
can edit and copy it again. **Grab Text** in the editor reads the text in an open capture.

In the editor: `V` move · `G` selection · `A` arrow · `L` line · `R` shape · `C` callout · `T` text ·
`N` step · `B` blur · `H` highlight · `S` spotlight · `M` magnify · `X` cut out · `F` fill · `P` stamp ·
`E` eraser · `K` crop · `I` resize · `⌘Z`/`⇧⌘Z` undo/redo (Ctrl on Windows) · `Esc` deselect.

## Where captures are saved

`Pictures/NexaShot`: `~/Pictures/NexaShot` on macOS, your Pictures folder on Windows (inside OneDrive
if Pictures is backed up there). **Save** in the editor writes an extra copy wherever you choose.

To keep the Library in the cloud, open **Settings → Library location** and pick a folder inside Google Drive,
OneDrive, Dropbox, iCloud Drive or another synced folder (NexaShot lists the ones it finds). You can move your
existing captures there at the same time. The provider's desktop app does the uploading. The setting is kept in
`settings.json` in NexaShot's app data folder.

Builds go to `release/unpacked.noindex/` (Spotlight skips it); the installers are moved up into `release/`.

## Build from source

```bash
npm install
npm run desktop    # build and launch the app
npm run dist:mac   # release/NexaShot-<version>-{arm64,x64}.dmg
npm run dist:win   # release/NexaShot-Setup-<version>-x64.exe + Portable .exe
npm run dist:all   # both (Windows installers cross-build on a Mac)
```

Mac builds are signed with a local "Snapshot Local Signing" certificate when one is in the keychain
(`scripts/sign-local.cjs`), so macOS keeps the Screen Recording permission across updates. Without it
the build is ad-hoc signed.

## Project layout

```
electron/main.cjs          windows, capture, global shortcuts, tray, library, About
electron/preload.cjs       the narrow bridge between the app and the system
electron/about.html        About window
electron/updates.cjs       Check for Updates: finds, downloads and verifies the new installer (test: npm run test:updates)
electron/stitch.js         scrolling capture: matches frames and joins them (test: npm run test:stitch)
electron/scrollCapture.html the bar shown during a scrolling capture; watches the screen and stitches
electron/picker/           finds windows and panels under the pointer: win-picker.ps1, mac-picker.swift (built by npm run build:ocr)
electron/ocr/              Grab Text helpers: mac-ocr.swift (Vision, built by npm run build:ocr), win-ocr.ps1
src/screens/               Home, Library, capture picker, Settings
src/editor/                editor state, canvas, export renderer, inspector, stamps
src/theme/tokens.ts        colours and fonts
scripts/sign-local.cjs     local code signing for macOS builds
```

## Credits

Fonts: Montserrat, Barlow Condensed and Noto Sans (SIL Open Font License, via `@fontsource`).
Built with Electron, React and three.js.

## License

[MIT](LICENSE) © 2026 NexaSecure Cloud and AI. The bundled fonts keep their own SIL Open Font License.
