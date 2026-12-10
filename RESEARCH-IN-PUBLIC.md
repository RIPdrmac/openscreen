# OpenScreen · Research in Public

This fork of [OpenScreen](https://github.com/getopenscreen/openscreen) is set up for fast
screen recordings of Research in Public dev and creative sessions. The same repo builds
for macOS (MacBook Pro) and Windows 11 (ProArt).

## What it adds

| | |
|---|---|
| **One record key** | <kbd>⌘ ⌥ R</kbd> on macOS, <kbd>Ctrl Alt R</kbd> on Windows, from any app. It starts a take with the current preset and stops it on the next press. A press during the countdown cancels it. If the editor holds unsaved edits, it refuses and tells you why rather than closing them. |
| **Two session presets** | Tray menu → *Dev session* / *Creative session*. A preset flips the HUD's own toggles, so you can still adjust any of them by hand afterwards. |
| **One folder in Google Drive, dated names** | Every take saves under `THC_CREATIVE` in your Google Drive synced folder, on both machines, in `Dev sessions` or `Creative sessions` by the active preset, named `RiP_2026-12-10_14-03-22_481.mp4` (plus `-webcam.mp4` when the camera is on). Change it from the tray (*Change Recordings Folder…*) or in the editor's Record mode. |
| **Branding** | Title bars, the tray tooltip and the About box read *OpenScreen · Research in Public*. Updates come from this fork's releases, never upstream's. |

### The presets

| | Dev session | Creative session |
|---|---|---|
| Microphone | on | on |
| System audio | off (no pings or music) | on (DAW, video, tool sounds) |
| Camera | off | on |
| Cursor | editable overlay | system cursor, as drawn |
| Auto-zoom on clicks | on (small code readable) | off (would fight a canvas) |
| Hide desktop icons | off | on |

Presets never pick a device. Choose which mic and camera once, with the HUD's gear (*Device settings*).

### Where recordings go

```
THC_CREATIVE/
├── Dev sessions/       ← takes recorded with the Dev session preset
└── Creative sessions/  ← takes recorded with the Creative session preset
```

Switching preset in the tray switches the subfolder, and **the last take moves with it**, with all its files (video, webcam, cursor data, session file). So a take recorded as the wrong kind of session is fixed with one click, and switching back moves it back.

- **Which take moves:** only the take you just recorded (the one open in the editor) moves, and only one from this run of the app. Older recordings never move.
- **When it stays put:** if the editor has unsaved edits, or the take is part of a saved project, it stays where it is and a notification says why.
- **If the editor is open:** it closes for the move and reopens on the take's new location.
- **If a file can't move** (Windows refuses to move a file that's still open): everything stays where it was, and a notification says so.

 A folder you pick, from the tray or the editor's picker, becomes the new base, and both subfolders go inside it. Picking `Dev sessions` or `Creative sessions` itself uses its parent, so subfolders never nest.

On first launch the app looks for Google Drive for desktop and uses `THC_CREATIVE` inside it:

| | Where it looks |
|---|---|
| macOS | `~/Library/CloudStorage/GoogleDrive-<account>/My Drive`, every signed-in account, and older `~/Google Drive` layouts |
| Windows | `G:\My Drive`, or any other letter Drive streams to, then `%USERPROFILE%\My Drive` (mirror mode) |

An existing `THC_CREATIVE` wins, whether it's in My Drive or a shared drive. If there isn't one, it's created at the top of My Drive.

- **Drive isn't running yet:** takes go to `~/Movies/Research in Public` (macOS) or `Videos\Research in Public` (Windows) for now, and the next launch looks for Drive again.
- **You picked a folder yourself:** the app never moves it.
- **Drive is signed out when you hit record:** the app says the folder is unavailable before the take starts, rather than losing it.

To use a different Drive folder name, set `"driveFolderName"` in `rip-settings.json` before the first launch.

### Changing the key

Quit the app, then edit `rip-settings.json` in the app's data folder. The folder is `~/Library/Application Support/Openscreen` on macOS and `%APPDATA%\Openscreen` on Windows. Set it like this:

```json
{ "recordHotkey": "CommandOrControl+Alt+R" }
```

Any [Electron accelerator](https://www.electronjs.org/docs/latest/api/accelerator) works. If another app already holds the key, a notification says so, and the tray's *Start Recording* still works.

## Getting it onto each machine

### Easiest: let GitHub build both installers

This needs no Xcode, Rust or Visual Studio on either machine.

1. On GitHub, open **Actions → Build Electron App → Run workflow** and pick this branch.
2. When it finishes, download the artifacts:
   - **ProArt:** `openscreen-windows-x64`, which holds `Openscreen.Setup.<version>-x64.exe`.
   - **MacBook Pro:** `openscreen-mac-arm64`, which holds the DMG.

Without an Apple certificate the Mac build is ad-hoc signed, so the first launch needs
right-click → **Open**. Windows SmartScreen will warn that the installer is unsigned:
choose **More info → Run anyway**.

### From source (developers)

`npm ci && npm run dev` runs the UI on either machine. Recording, preview and export also
need the native helpers in `electron/native/bin/<platform>/`, which this repo does not
include. Building them needs full toolchains: on macOS, Xcode and Rust; on Windows,
Visual Studio C++ Build Tools and Rust (see
[build-and-packaging.md](technical-documentation/engineering/build-and-packaging.md)).
The quicker route is to copy that folder out of an installed build of the same version.

## Not done yet

- **Your own name and icon.** The installed app is still named `Openscreen` (the bundle, the
  installer, the app-data folder), because macOS lists the app in Privacy & Security under
  that name and the permission instructions must match it. Renaming it means updating
  `productName`/`appId`/icons in `electron-builder.json5` and the artifact paths in
  `.github/workflows/build.yml` together.
- **Preset in the file name.** Names carry the date and time, not the preset.
- **Recording straight into Drive is untested.** Drive uploads each file once it's closed, but a long take written directly into a streamed Drive folder (macOS File Provider, Windows `G:`) still needs a real test on both machines. If it stutters, the fix is to record locally and copy each finished take into `THC_CREATIVE`.
- **Tested on real hardware.** The checks so far ran on Linux: unit tests, plus the app
  launching with the record key registering and firing. Capture itself still needs a
  pass on the Mac and the ProArt.
