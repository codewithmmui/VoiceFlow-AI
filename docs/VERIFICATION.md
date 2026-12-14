# Release verification

## Phase 1 — Browser MVP

Implemented the marketing routes and sample, browser microphone and file-upload flows, accounts, API authorization, transcript history and export, vocabulary, snippets, usage, and PostgreSQL/SQLite migrations. Main files are under `apps/web`, `services/api`, and `tests`.

The Next.js production build and TypeScript checks passed. The Python suite passed all 15 unit and integration tests using SQLite and controlled provider responses. Alembic upgrade, model comparison, and downgrade passed against SQLite. Docker Compose configuration validated. The shell sandbox denied Docker socket access, local HTTP binds, and Chromium startup. PostgreSQL container runtime, physical microphone capture, Playwright, and a live OpenAI request remain pending. API checks used cached Python packages, including Alembic 1.14, while the install manifest requires newer versions. The regular package install could not reach PyPI.

Run the app using the Docker or host commands in [README](../README.md).

## Phase 2 — Desktop

Implemented a Swift macOS menu bar prototype in `native/macos`. It supports Option–Space, an alternate shortcut, permission checks, a non-activating indicator, microphone recording, cancellation, local whisper.cpp inference, and guarded accessibility insertion. The React/Tauri workspace launcher lives in `apps/desktop`.

`scripts/build-macos-local.sh` compiled Apple Silicon and Intel slices. `lipo -info` confirmed both architectures in the universal binary. The SDK linker reported a compatibility archive with an Apple Silicon slice only while building the Intel target. The executable is an ad hoc development build. Distribution signing and notarization are pending. Running on Intel hardware, real target-field insertion, microphone permissions, and speech inference were not tested. Tauri builds require a Rust toolchain and platform SDKs. Native Windows and Linux insertion, updater, and signed installers remain open.

Run `./scripts/build-macos-local.sh` on macOS. Follow client setup in [Desktop README](../apps/desktop/README.md).

## Phase 3 — Mobile and browser companion

Added the React Native app and Android input method in `apps/mobile`, the iOS read-only keyboard target inputs in `native/ios`, and the Manifest V3 companion in `apps/browser-extension`. The web and mobile clients use the same account data. The keyboards consume text explicitly prepared in the containing app. The browser companion opens the web recorder and inserts manually supplied reviewed text after checking the destination field.

Mobile TypeScript syntax transpiled using the available compiler. Property lists and Android XML passed local parsing. Browser companion JavaScript syntax checks and two DOM stub tests passed. A native or emulator build, app-group provisioning, mobile device behavior, and browser-level insertion checks remain pending. Xcode, Android SDK and fresh mobile dependencies were unavailable. The Android input method uses containing-app recording. The iOS archive target must be added in Xcode as documented.

Run `npm install` and `npx expo run:ios` or `npx expo run:android` from the mobile directory after provisioning. Load `apps/browser-extension` as an unpacked Chrome or Edge extension.

## Phase 4 — Commercial SaaS foundations

Added a Stripe sandbox integration, aggregate platform administration, daily audio entitlements, monitoring, a backup command, and an EC2 infrastructure template. Main changes are in `services/api/voiceflow/billing.py`, `services/api/voiceflow/admin.py`, `infrastructure`, and `apps/web/components/commercial.tsx`.

The backend tests checked Stripe signature rejection, event deduplication, and entitlement updates using controlled provider responses. The admin endpoint denied access to ordinary accounts. Compose validated the monitoring profile. A live Stripe sandbox run requires account credentials. Terraform execution, real checkout, live payments, organization management, Razorpay, mobile billing, and production CI/CD deployment remain pending.

See [Deployment and recovery](DEPLOYMENT.md) for configuration and run commands.

## Phase 5 — Scratchpad and text tools

Added private searchable notes, text export, clipboard actions, developer-prompt and rewrite previews, translation, and a synthetic speech evaluation manifest and scoring script. Main changes are in `apps/web/components/scratchpad.tsx`, `services/api/voiceflow/notes.py`, and `tests/transcription-evaluation`.

Backend integration tests verified owner-scoped notes and account export. Provider contract tests used mock HTTP responses. The synthetic scripts and evaluator are available. The eSpeak NG executable was unavailable, and macOS speech synthesis returned an empty sandbox recording. A real offline speech success, generated speech corpus, and AI quality/performance benchmarks remain unverified.

WebSocket streaming, meeting capture and diarization, system-wide voice commands and selected-text rewrites, application profiles, BYOK and provider fallback, offline model management, and the remaining provider integrations are open.

## Version control

The workspace was empty and Git initialization was denied because the workspace Git metadata path is read-only. Source files and the tracked checklist are present in the workspace. Commits and release tags are pending.
