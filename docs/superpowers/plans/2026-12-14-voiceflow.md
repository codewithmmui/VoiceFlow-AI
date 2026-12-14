# VoiceFlow AI implementation plan

The phased requirements and acceptance criteria supplied with the project define the scope. Phase 1 takes the browser from registration through audio capture, transcription, formatting, dictionary application, and private history.

## Phase 1

- [ ] Implement database migrations, expiring and rotating sessions, logout, and preference isolation. Verify using two independent accounts.
- [ ] Implement media validation, real speech providers and documented local inference, formatting with a fact-preservation guard, private history, vocabulary and snippets. Verify bad media, provider failure, retention, and exports.
- [ ] Build the marketing routes, interactive sample, sign-in and registration, microphone studio, and personal dashboard. Verify keyboard access, responsive layout, and the signed-in workflow.
- [ ] Add reproducible dependencies, Docker Compose, CI, and operator documentation. Run the API suite and production frontend build. Verify PostgreSQL when accessible and report real model checks separately.

## Phase 2

- [ ] Build a native desktop trial with OS-specific permission handling, non-activating indicator, shortcuts, sensitive-focus detection, and insertion. Verify each platform with actual targets before publishing downloads.
- [ ] Verify model integrity, local inference and zero network egress on supported devices.

## Phase 3

- [ ] Build shared mobile screens, compliant iOS App Group transfer, Android input method, and opt-in MV3 text insertion. Verify lifecycle and input security on each platform.
- [ ] Exercise account synchronization across devices.

## Phase 4

- [ ] Add entitlement reservation, verified and idempotent payment webhooks, sandbox checkout, organizations, privacy-scoped admin, provisioning and deployment verification.

## Phase 5

- [ ] Add notes, meeting consent and diarization, selected-text transformations, application profiles, provider key management, and a licensed multilingual evaluation suite. Measure accuracy and latency.

## Implementation checkpoint

- [x] Build the browser marketing routes, signed-in workspace, microphone UI, and real provider adapters.
- [x] Add database migrations, rotating authentication, account isolation, opt-in history, vocabulary, snippets, and transcript export.
- [x] Verify the web production build, TypeScript, SQLite migration consistency, API tests, and Compose configuration.
- [x] Compile a two-architecture macOS local dictation prototype and add the Tauri workspace launcher source.
- [x] Add shared mobile app source, native keyboard handoff, and a Manifest V3 companion.
- [x] Verify browser companion insertion logic with DOM stub tests.
- [x] Implement Stripe test mode with signature verification, deduplication, entitlement updates, and an aggregate admin route.
- [x] Add searchable notes, text transformation previews, and speech evaluation inputs.
- [ ] Run the whole suite with the declared Python dependency baseline and a disposable PostgreSQL instance.
- [ ] Verify physical microphone capture, a real local audio transcript, live OpenAI calls, Playwright, native desktop insertion, mobile handoff, and Chrome/Edge end-to-end behavior.
- [ ] Verify checkout and entitlement changes against an actual Stripe sandbox account.
- [ ] Implement the remaining Phase 2–5 capabilities and platform distribution workflows.

See [Release verification](../../VERIFICATION.md) for evidence and remaining blockers.
