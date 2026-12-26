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

## Auto Run

When **Auto Run Enabled** is on (off by default), a **Run** button appears in the
status bar next to the other Zoo Code Speech buttons. Each click adds one
automatic approval. When Zoo Code shows its **Run** button for a command prompt,
the extension clicks it for you and uses one approval. If you clicked Run five
times, the next five Zoo Code Run prompts are approved automatically.

The Zoo button hover panel always shows the Auto Run state: when it is off it
offers **Enable Auto Run**, and when it is on it shows how many automatic runs
are left plus **Add automatic Run**, **Clear Auto Runs** and **Disable Auto Run**.
The counter is kept in memory and resets to zero on restart.

## Known limitation

Text is inserted through the Zoo Code extension API (`sendMessage` /
`setChatBoxMessage`), so inserting and sending need no special system permissions.

Only if that API is unavailable does the extension fall back to the clipboard and
simulated keyboard shortcuts (paste, then Enter for Send). In the fallback path, if
focus moves to another window, the text or Enter may go there. Use Stop (insert only)
to review the text before sending.

## Privacy

- **Local whisper:** the audio is transcribed on your computer and never leaves it.
- **Groq:** the audio is sent to Groq for transcription using your API key. See Groq's
  data policy for how long it retains data. The key is stored in VS Code secret storage.
- Temporary recordings are deleted after the text is inserted. After a failure the
  recording is kept so you can retry or discard it.
- The last transcript is kept in memory for recovery.
- Only in the clipboard fallback path, inserting temporarily uses the system clipboard
  and restores its previous content.

## Platform notes

| Problem | Solution |
|---|---|
| Linux: the text is not inserted and `xdotool` is reported | The Zoo Code API path was unavailable and the clipboard fallback ran. Install `xdotool`: `sudo apt install xdotool`. Works on X11. |
| macOS: the text is not inserted | The Zoo Code API path was unavailable and the clipboard fallback ran. Allow VS Code in System Settings → Privacy & Security → Accessibility. (Microphone is always needed for recording.) |
| macOS: recording does not start | Recording needs `ffmpeg` (or `sox`). Use the Install button shown by the extension, or run `brew install ffmpeg`. |
| ARM machines (Windows/Linux) | Local whisper has no prebuilt engine for them — a knowingly accepted trade-off, not addressed for now. |

## Local build

1. `npm install`
2. `npm run compile`
3. `npx --yes @vscode/vsce package` then install the `.vsix` file.
