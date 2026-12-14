#!/bin/sh
set -eu
repo=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
output=${1:-"$repo/apps/desktop/build"}
app="$output/VoiceFlow AI.app"
mkdir -p "$app/Contents/MacOS"
cp "$repo/native/macos/Info.plist" "$app/Contents/Info.plist"
sdk=$(xcrun --sdk macosx --show-sdk-path)
for arch in arm64 x86_64; do
  xcrun swiftc -swift-version 5 -O -target "$arch-apple-macosx13.0" -sdk "$sdk" \
    -module-cache-path "$output/module-cache" \
    "$repo/native/macos/FocusedText.swift" "$repo/native/macos/LocalModel.swift" "$repo/native/macos/main.swift" \
    -o "$output/voiceflow-$arch"
done
xcrun lipo -create "$output/voiceflow-arm64" "$output/voiceflow-x86_64" -output "$app/Contents/MacOS/VoiceFlowAI"
printf '%s\n' "$app"
