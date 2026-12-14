# Zoo Code Speech

Record your voice and the text ends up in the Zoo Code chat. Works on Windows, macOS and Linux.

Developed and maintained by Sikira. Published by digAXE.

## Setup (once)

1. Install the extension.
2. Choose a provider in the settings:
   - **Groq** (default) — run **Zoo Code Speech: Enter Groq API Key** and enter the key.
     The key is stored in VS Code secret storage, not in the settings. If the key is not
     set, the extension shows a message with an **Enter Groq API Key** button; the same
     action is in the Zoo button hover panel.
   - **Local whisper** — run **Zoo Code Speech: Download whisper**.
     It downloads the model and engine and fills in the settings itself. The recording never leaves the machine.
   - **macOS only** — recording uses the `ffmpeg` or `sox` command line tool. If neither is
     installed, the extension offers an **Install recording tool** button that runs
     `brew install ffmpeg` for you (or you can choose sox).

## Usage

- Click **Zoo** in the status bar, speak, then click stop to insert the text,
  or the up arrow to send it right away.
- Language: the **Language** setting; the default `auto` detects it automatically.
- Auto-stop: the **Auto Stop Enabled** setting (off by default) stops
  recording after silence (duration in **Silence Timeout Seconds**).

## Known limitation

Zoo Code has no public API for inserting text into its chat input. Zoo Code Speech
therefore uses the clipboard and simulated keyboard shortcuts (paste, then Enter for
Send). If focus moves to another window, the text or Enter may go there. This is a
known limitation of the current integration. Use Stop (insert only) to review the text
before sending.

## Privacy

- **Local whisper:** the audio is transcribed on your computer and never leaves it.
- **Groq:** the audio is sent to Groq for transcription using your API key. See Groq's
  data policy for how long it retains data. The key is stored in VS Code secret storage.
- Temporary recordings are deleted after the text is inserted. After a failure the
  recording is kept so you can retry or discard it.
- The last transcript is kept in memory for recovery.
- Inserting text temporarily uses the system clipboard and restores its previous content.

## Platform notes

| Problem | Solution |
|---|---|
| Linux: the text is not inserted and `xdotool` is reported | Install it: `sudo apt install xdotool`. Works on X11. |
| macOS: the text is not inserted | Allow VS Code in System Settings → Privacy & Security → Accessibility, and Microphone. |
| macOS: recording does not start | Recording needs `ffmpeg` (or `sox`). Use the Install button shown by the extension, or run `brew install ffmpeg`. |
| ARM machines (Windows/Linux) | Local whisper has no prebuilt engine for them — a knowingly accepted trade-off, not addressed for now. |

## Local build

1. `npm install`
2. `npm run compile`
3. `npx --yes @vscode/vsce package` then install the `.vsix` file.
