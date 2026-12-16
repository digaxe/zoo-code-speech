# Change Log

## 1.0.6 - 2026-12-16

- Insert and send now use the Zoo Code extension API (sendMessage / setChatBoxMessage) instead of clipboard paste, so no Accessibility permission is needed on macOS. Clipboard paste remains as a fallback.

## 1.0.5 - 2026-12-14

- macOS: recording now uses ffmpeg or sox instead of naudiodon, which crashes on newer macOS.
- macOS: one-click install of the recording tool via Homebrew, with an action in the Zoo panel.
- Whisper: the executable is validated with execute permission, and Download whisper repairs the execute bit of existing downloads.

## 1.0.0 - 2026-12-11

- First public release.
