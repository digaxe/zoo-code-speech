# Zoo Code Speech

A VS Code extension that records speech and transcribes it with whisper.cpp
(locally) or the Groq API (cloud), then inserts the text into the Zoo Code chat
input. Recording works on Windows, macOS and Linux. The stop control only
inserts the text; the send control (an upward arrow next to stop) also presses
Enter to send it right away.
The status bar shows a microphone level icon, the **Zoo** button and the stop
and send controls between two separators.
While recording, the microphone icon brightens smoothly as the input gets
louder, from dim when quiet to full brightness when loud. The **Zoo** text stays
fixed, so its hover panel remains stable. Turn the level display off with the
`zooCodeSpeech.showLevelMeter` setting.
Inactive controls are dimmed. Hovering over **Zoo** opens a panel with the
current status, the Whisper model, language and executable, buttons for the
actions that apply to the current state (start, finish, retry, discard), and a
link to settings.

## Requirements

- VS Code or Cursor, with Zoo Code installed.
- A microphone enabled in the operating system sound settings.
- A transcription provider, either:
  - a local whisper.cpp CLI and a multilingual GGML model (the default
    provider). The model can be downloaded with one command; see below. The
    recommended starting model is `small`, which is about 466 MiB.
  - or a Groq API key, for the **Groq** provider. Audio is uploaded to Groq for
    transcription. Groq limits uploads to 25 MB per request on the free tier,
    which is roughly 13 minutes of recorded audio.

For Bosnian, Croatian or Serbian, use a multilingual model such as `small`, not
`small.en`.

## Getting started

1. Install the extension from the VS Code Marketplace (or package and install it
   manually as described below).
2. For the local provider, run **Zoo Code Speech: Download whisper** and wait.
   It downloads the model and the whisper engine for your system (Windows x64,
   Linux x64, and macOS Intel or Apple Silicon) and fills in the settings
   automatically. The steps are the same on every system.
3. On other systems, such as ARM Windows or ARM Linux, the engine is not
   downloaded. Install `whisper-cli` yourself (build it from the
   [whisper.cpp source](https://github.com/ggml-org/whisper.cpp) or use your
   package manager) and set **Zoo Code Speech: Whisper Executable** to its full
   path.
   For Groq instead, run **Zoo Code Speech: Set Groq API Key** and enter your
   key; it is stored in VS Code secret storage, not in settings. Choose the
   model with **Zoo Code Speech: Groq Model** (`whisper-large-v3-turbo` by
   default, or `whisper-large-v3`).
4. Choose **Zoo Code Speech: Provider** (`whisperCpp` by default, or `groq`).
5. Optionally set **Zoo Code Speech: Language** to `bs`, `hr`, `sr`, `en`, or
   another supported Whisper language code. The default `auto` detects language.
6. Open Zoo Code and focus its chat input. Click the microphone, speak, and
   click stop to insert the text, or the upward-arrow send button to insert and
   send it immediately. If you want recording to end on its own after a pause,
   enable **Zoo Code Speech: Auto Stop Enabled** and choose the length of the
   pause with **Zoo Code Speech: Silence Timeout Seconds** (default `5`). With
   auto stop off, recording continues until you click stop.

The extension uses the Zoo Code command `zoo-code.focusInput` and a paste
shortcut; it restores the clipboard unless something else changed it meanwhile.
While transcribing, both controls are disabled. If transcription or insertion
fails, click stop to retry. The saved audio and any transcript remain available
for retry; run **Zoo Code Speech: Discard recording after an error** to discard
them instead. Settings can be corrected before retrying transcription.

Audio and transcript files are stored in a temporary directory on the local
machine and deleted after success or discard. If deletion fails, the extension
reports the path for manual removal. An abnormal editor or system termination
may leave temporary files behind. With the whisper.cpp provider, audio is not
sent to any external service. With the Groq provider, the recorded audio is sent
to Groq over HTTPS for transcription, and Groq's data handling policies apply.
Silence is estimated from microphone audio level, so loud background noise can
delay automatic stopping.

## Manual steps and troubleshooting

Most people only need **Zoo Code Speech: Download whisper**. These situations need
a manual step:

| Situation | What to do |
|---|---|
| Linux: inserting text fails and the error mentions `xdotool` | Install it with your package manager, for example `sudo apt install xdotool`. The extension uses it to send the paste shortcut. It works on X11. In a native Wayland session the shortcut may not reach VS Code, so use an X11 session. |
| macOS: the text is not inserted, or macOS asks for permission | The extension sends the paste shortcut with `osascript`, which macOS usually only allows after you enable VS Code under System Settings, Privacy & Security, Accessibility. Allow Microphone access for VS Code in the same place. |
| ARM Windows or ARM Linux: no engine is downloaded | Build or install `whisper-cli` yourself (see the [whisper.cpp source](https://github.com/ggml-org/whisper.cpp)) and set **Zoo Code Speech: Whisper Executable** to its full path. |
| The downloaded engine closes immediately on an old computer | The Windows, Linux and Intel Mac engines need a CPU with AVX2. Build whisper.cpp for your own CPU and set **Zoo Code Speech: Whisper Executable**, or switch to the Groq provider. |
| Linux: the engine fails with a `GLIBC` version error | The Linux engine is built on Ubuntu 22.04 and needs glibc 2.35 or newer. Build whisper.cpp on your system and set **Zoo Code Speech: Whisper Executable**. |
| The download fails with HTTP 404 | The engine file is not on the release this extension version points to. Update the extension, or set **Zoo Code Speech: Whisper Executable** to an engine you installed yourself. |
| The model download was interrupted or failed | Run **Zoo Code Speech: Download whisper** again. |
| You do not want a local engine or model at all | Use the Groq provider: run **Zoo Code Speech: Set Groq API Key**, set **Zoo Code Speech: Provider** to `groq`, and nothing needs to be downloaded. Audio is uploaded to Groq. |

## Building and installing locally

1. Run `npm install` in this extension folder.
2. Run `npm run compile`.
3. Package with `npx --yes @vscode/vsce package` (add `--allow-missing-repository`
   if the repository field is not set) and install the produced `.vsix` with
   `code --install-extension zoo-code-speech.vsix --force`.
