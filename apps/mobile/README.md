# VoiceFlow for iOS and Android

The Expo app uses React Native, foreground native audio capture, and device-secured storage for rotating API tokens. It connects to a deployed HTTPS VoiceFlow workspace. Create the account in the web app and use the same credentials on the device.

```sh
cd apps/mobile
npm install
npx expo install --fix
EXPO_PUBLIC_API_ORIGIN=https://voiceflow.example npx expo run:android
# For iOS, use the same environment variable with npx expo run:ios on a Mac with Xcode.
```

Full Android and iOS builds require the corresponding SDK and signing configuration. Expo Go can only exercise the containing app features supported by its bundled modules.

## Android handoff

The local Expo module adds an Input Method Service through manifest merging. Enable the VoiceFlow keyboard in Android Settings. In the containing app, record and review a transcript, then tap **Prepare text for VoiceFlow keyboard**. Switch to VoiceFlow in a supported text field and tap **Insert prepared text**. Transfer is single-use and in memory, so Android may discard it if the process is reclaimed. The containing app handles microphone access.

## iOS handoff

Use Xcode to add a Custom Keyboard target to the generated iOS workspace. Add `native/ios/KeyboardViewController.swift`, use the provided extension Info.plist values, attach the provided entitlements, and enable the same App Group on the application and extension in Apple Developer. Replace the bundle and group identifiers consistently for your signing team. Build the containing app with the embedded extension.

Recording happens in the containing application. Tap **Prepare text for VoiceFlow keyboard**, then switch to the VoiceFlow keyboard and choose **Insert prepared text**. The protected App Group transfer expires after five minutes. The keyboard requests neither microphone permission nor network access. iOS controls where third-party keyboards are permitted.

iOS and Android builds, permission behavior, and text insertion await device verification.
