# Change Log

All notable changes to the Zoo Code Speech extension are documented here.

## [Unreleased]

- Recording now works on Windows, macOS and Linux using the `naudiodon` native
  library instead of a PowerShell script.
- Added **Zoo Code Speech: Download whisper** to fetch the local model and the
  whisper engine automatically on Windows x64, Linux x64 and macOS (Intel and
  Apple Silicon).
- Added a GitHub Actions workflow that builds standalone whisper.cpp engines for
  those systems and attaches the binaries to a release.
- Added a README section with the manual steps and troubleshooting for each
  system.
- Providers are now registered in one list, so adding a provider is simpler.
- Insertion logic moved into its own module.

## [0.0.1] - 2026-12-02

- Initial release.
- Record speech on Windows and transcribe it locally with whisper.cpp or with
  the Groq API.
- Insert the transcript into the Zoo Code chat input without sending it.
- Status bar controls with a live microphone level indicator.
- Automatic stop after a configurable period of silence.
