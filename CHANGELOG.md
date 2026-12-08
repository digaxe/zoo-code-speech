# Change Log

All notable changes to the Zoo Code Speech extension are documented here.

## [Unreleased]

- Recording now works on Windows, macOS and Linux using the `naudiodon` native
  library instead of a PowerShell script.
- Added **Zoo Code Speech: Download whisper**, which downloads the local model
  and the whisper engine for Windows x64, Linux x64 and macOS (Intel and Apple
  Silicon).
- Added a GitHub Actions workflow that builds those whisper engines and attaches
  them to a release.
- README rewritten: it starts with the Groq setup, describes local whisper as an
  option and has a short troubleshooting table.
- Providers are now registered in one list, so adding a provider is simpler.
- Insertion logic moved into its own module.

## [0.0.1] - 2026-12-02

- Initial release.
- Record speech on Windows and transcribe it locally with whisper.cpp or with
  the Groq API.
- Insert the transcript into the Zoo Code chat input without sending it.
- Status bar controls with a live microphone level indicator.
- Automatic stop after a configurable period of silence.
