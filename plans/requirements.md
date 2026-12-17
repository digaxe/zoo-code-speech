# Zoo Code Speech — Requirements

## What the plugin does (essentials only)

1. **Audio recording is built in.** Install the plugin, it records right away. No configuration needed.
2. **The same on all platforms.** Windows, macOS, Linux — the same principle of operation.
3. **The recording is sent to a provider** that converts it to text. The provider is a replaceable and unimportant detail.
4. **The user chooses the provider in the settings:**
   - **Groq** — primary (API key, once; when the key is missing the extension shows a message
     with an Enter Groq API Key button, and the same action is in the hover panel and Command Palette).
   - **Local whisper** — audio stays on the machine.
   - **Third** — a slot to add later, without touching the rest.
5. **The "Download whisper" command must exist.** It downloads the model and engine for the local provider and fills in the settings itself.
6. **The text goes into the Zoo Code chat.** Stop = insert. Arrow = insert and send.
7. **Status bar:** Zoo button, stop, send, microphone level.
8. **Auto-stop after silence** (optional, off by default).
9. **The Whisper engine is built once** and downloaded from the release. It is not built every time.
10. **No CHANGELOG, versions or "this/that is done"** until it is ready for release.

## Status

| Item | Status |
|---|---|
| 1, 2, 6, 7, 8 | OK (with notes below) |
| 3, 4 Groq | OK |
| 4 Local whisper + provider selection | OK |
| 4 Third provider (slot) | OK ([`src/providers.ts`](../src/providers.ts)) |
| 5 Download whisper | OK |
| 9 Build workflow | OK |
| 10 CHANGELOG empty | Released — CHANGELOG is now active (1.0.0+) |

## Notes (current state)

- Item 1 ("records right away, no configuration"): macOS recording needs `ffmpeg` or
  `sox` (one-click Homebrew install from the Zoo panel), and Groq needs an API key
  entered once.
- Item 2 ("same on all platforms"): macOS records through `ffmpeg`/`sox` instead of
  `naudiodon`, which crashes on newer macOS.
- Item 6 (text into Zoo Code chat): inserted through the Zoo Code extension API
  (`sendMessage` / `setChatBoxMessage`); clipboard and simulated keystrokes remain only
  as fallback.
