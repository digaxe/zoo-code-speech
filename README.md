# Zoo Code Speech

A VS Code extension that records your speech, transcribes it with the Groq API
or with a local whisper.cpp, and inserts the text into the Zoo Code chat input.
It works on Windows, macOS and Linux.

## Requirements

- VS Code or Cursor, with Zoo Code installed.
- A microphone enabled in the operating system sound settings.
- A Groq API key (quick start below), or a local whisper.cpp setup (optional).

## Quick start (Groq)

1. Install the extension from the VS Code Marketplace (or package and install it
   manually as described at the end).
2. Run **Zoo Code Speech: Set Groq API Key** and enter your key. It is stored in
   VS Code secret storage, not in settings.
3. Set **Zoo Code Speech: Provider** to `groq`. Choose the model with
   **Zoo Code Speech: Groq Model** (`whisper-large-v3-turbo` by default, or
   `whisper-large-v3`).
4. Open Zoo Code and focus its chat input. Click the microphone, speak, then
   click stop to insert the text, or the upward-arrow button to insert it and
   press Enter.

Optionally set **Zoo Code Speech: Language** to `bs`, `hr`, `sr`, `en` or another
Whisper language code. The default `auto` detects the language.

Groq limits uploads to 25 MB per request on the free tier, which is roughly 13
minutes of recorded audio.

## Local transcription (optional)

With **Zoo Code Speech: Provider** set to `whisperCpp` (the current default), the
audio never leaves your computer.

1. Run **Zoo Code Speech: Download whisper**. It downloads the `small` model
   (about 466 MiB) and the whisper engine for Windows x64, Linux x64 and macOS
   (Intel and Apple Silicon), and fills in the settings for you.
2. On other systems, install `whisper-cli` yourself (see the
   [whisper.cpp source](https://github.com/ggml-org/whisper.cpp)) and set
   **Zoo Code Speech: Whisper Executable** to its full path.

For Bosnian, Croatian or Serbian, use a multilingual model such as `small`, not
`small.en`.

## Using it

- The status bar shows a microphone icon, the **Zoo** button and the stop and
  send controls. Hover over **Zoo** for the current status and actions.
- While recording, the microphone icon brightens as the input gets louder. Turn
  this off with `zooCodeSpeech.showLevelMeter`.
- To stop recording automatically after a pause, enable **Zoo Code Speech: Auto
  Stop Enabled** and set **Zoo Code Speech: Silence Timeout Seconds** (default
  `5`). Loud background noise can delay the automatic stop.
- If transcription or insertion fails, click stop to retry. The recording stays
  available. Run **Zoo Code Speech: Discard recording after an error** to throw
  it away instead.
- The text is inserted by putting it on the clipboard and pressing paste in the
  Zoo Code input. The clipboard is restored unless something else changed it in
  the meantime.

## Privacy

Audio and transcripts are kept in a temporary folder and deleted after success or
discard. With local whisper.cpp the audio is not sent anywhere. With Groq the
recorded audio is uploaded to Groq over HTTPS, and Groq's data handling policies
apply.

## Troubleshooting

| Problem | What to do |
|---|---|
| Linux: inserting text fails and the error mentions `xdotool` | Install it, for example `sudo apt install xdotool`. It works on X11 and may not work in a Wayland session. |
| macOS: the text is not inserted | Allow VS Code under System Settings, Privacy & Security, Accessibility, and allow Microphone access there too. |
| The downloaded whisper engine does not start | Use the Groq provider, or install your own `whisper-cli` and set **Zoo Code Speech: Whisper Executable**. |
| The download fails or stops | Run **Zoo Code Speech: Download whisper** again. |

## Building and installing locally

1. Run `npm install` in this extension folder.
2. Run `npm run compile`.
3. Package with `npx --yes @vscode/vsce package` (add `--allow-missing-repository`
   if the repository field is not set) and install the produced `.vsix` with
   `code --install-extension zoo-code-speech.vsix --force`.
