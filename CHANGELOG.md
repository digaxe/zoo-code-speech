# Change Log

## 1.0.11 - 2026-12-27

- Fixed status bar initialization so the Run button and item order are applied on startup through the same update path used when Auto Run changes.

## 1.0.10 - 2026-12-26

- Added Disable Auto Run in the Zoo panel. Fixed the status bar order so the Run button stays before the right separator when it is shown or hidden.

## 1.0.9 - 2026-12-26

- The Zoo panel now always shows the Auto Run state: it offers Enable Auto Run when off and Add automatic Run / Clear Auto Runs when on.

## 1.0.8 - 2026-12-26

- Added Auto Run: an optional Run button in the status bar that approves the next Zoo Code command prompts automatically, with a remaining count and Clear Auto Runs in the Zoo panel.

## 1.0.7 - 2026-12-17

- Updated the README to describe the Zoo Code API insertion path and completed the change log entries for 1.0.1 – 1.0.4.

## 1.0.6 - 2026-12-16

- Insert and send now use the Zoo Code extension API (sendMessage / setChatBoxMessage) instead of clipboard paste, so no Accessibility permission is needed on macOS. Clipboard paste remains as a fallback.

## 1.0.5 - 2026-12-14

- macOS: recording now uses ffmpeg or sox instead of naudiodon, which crashes on newer macOS.
- macOS: one-click install of the recording tool via Homebrew, with an action in the Zoo panel.
- Whisper: the executable is validated with execute permission, and Download whisper repairs the execute bit of existing downloads.

## 1.0.4 - 2026-12-14

- Whisper executable and model paths are machine-scoped, and the Download whisper action is available from the Zoo panel.

## 1.0.2 - 2026-12-14

- Improved dictation flow.

## 1.0.1 - 2026-12-14

- Updated the marketplace icon.

## 1.0.0 - 2026-12-11

- First public release.
