# VoiceFlow desktop

## macOS offline dictation prototype

Install whisper.cpp and a compatible local model. Verify the model checksum against its publisher before use. Build the app with the Apple command line tools.

```sh
./scripts/build-macos-local.sh
defaults write ai.voiceflow.localstudio WhisperBinary -string "/absolute/path/to/whisper-cli"
defaults write ai.voiceflow.localstudio WhisperModel -string "/absolute/path/to/model.bin"
open "apps/desktop/build/VoiceFlow AI.app"
```

Grant Accessibility and microphone access in System Settings when prompted. Focus a supported editable field and press Option–Space to start or stop recording. Use the floating controls to pause, stop or cancel. The menu includes Control–Shift–Space as an alternate shortcut and a command to copy the latest result if the original field can no longer accept insertion.

The Swift prototype records up to 60 seconds, calls a local whisper.cpp binary, and writes through the accessibility selected-text attribute. It avoids clipboard or key events during automatic insertion and cancels recording when it detects changed focus. Temporary audio is removed when the operation completes or is cancelled. This prototype has been compiled as an Apple Silicon and Intel universal binary. Runtime microphone, shortcut and accessibility checks still require a user session with the relevant permissions.

## Tauri workspace client

The React launcher opens a configured VoiceFlow workspace in an isolated webview. That remote window has no native command capability. This provides a desktop entry point as the Windows and Linux native capture and insertion integrations are developed.

Install the Tauri prerequisites for the target OS, then run the following from this directory.

```sh
npm install
npm run tauri -- dev
npm run tauri -- build
```

Windows, Linux and Tauri macOS builds, WebView microphone behavior, installer packaging and code signing are pending verification.
