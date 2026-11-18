# Zoo Code Speech

A VS Code extension that records speech on Windows, transcribes it locally with
whisper.cpp, and inserts the text into the Zoo Code chat input without sending it.
If the transcript ends with **please send**, that phrase is removed and the message
is submitted through Zoo Code.
The status bar shows **Zoo**, microphone and stop controls between two separators.
Inactive controls are dimmed.

## Requirements

- Windows desktop VS Code or Cursor, with Zoo Code installed.
- A microphone enabled in Windows privacy settings. The Windows waveform-audio
  input is used; change the input device in Windows if necessary.
- A local `whisper-cli.exe` and a multilingual whisper.cpp GGML model. Neither
  is bundled with the extension. The recommended starting model is `small`;
  it requires a download of approximately 466 MiB.

For example, build the CLI using Git, CMake and the Visual Studio C++ build
tools, and download the model using the official script:

```powershell
git clone https://github.com/ggml-org/whisper.cpp.git
Set-Location whisper.cpp
cmake -S . -B build
cmake --build build --config Release -j
.\models\download-ggml-model.cmd small
```

See the [whisper.cpp instructions](https://github.com/ggml-org/whisper.cpp)
for prerequisites, other builds, and models. For Bosnian, Croatian or Serbian,
use a multilingual model such as `small`, not `small.en`.

## Getting started

1. Run `npm install` in this extension folder and press F5 to open an Extension
   Development Host. Alternatively, package and install the extension.
2. In VS Code settings, set **Zoo Code Speech: Whisper Executable** to the full
   path of `whisper-cli.exe` (normally `build\bin\Release\whisper-cli.exe`), or
   put it on PATH. Set **Zoo Code Speech: Whisper Model** to the full path of
   `models\ggml-small.bin`.
3. Optionally set **Zoo Code Speech: Language** to `bs`, `hr`, `sr`, `en`, or
   another supported Whisper language code. The default `auto` detects language.
4. Open Zoo Code and focus its chat input. Click the microphone, speak, and click
   stop. Recording also stops automatically after 5 seconds of quiet following
   detected audio activity. The text is inserted, not sent, unless you end the
   utterance with **please send** (case-insensitive; trailing punctuation is
   allowed), optionally followed by a final Whisper sound annotation in brackets.

The extension uses the Zoo Code command `zoo-code.focusInput` and a paste
shortcut; it restores the clipboard unless something else changed it meanwhile.
While transcribing, both controls are disabled. If transcription or insertion
fails, click stop to retry. The saved audio and any transcript remain available
for retry; run **Zoo Code Speech: Discard recording after an error** to discard
them instead. Settings can be corrected before retrying transcription.

Audio and transcript files are stored in a temporary directory on the local
machine and deleted after success or discard. If deletion fails, the extension
reports the path for manual removal. An abnormal editor or system termination
may leave temporary files behind. Audio is not sent to any external service.
Silence is estimated from microphone audio level, so loud background noise can
delay automatic stopping. Recording is currently Windows-only; cloud providers
are not yet implemented.
