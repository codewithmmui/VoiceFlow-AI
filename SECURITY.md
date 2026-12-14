# VoiceFlow security

The web client uses Argon2id passwords and short-lived opaque access credentials. The server stores credential digests. Browser refresh credentials rotate and use HttpOnly, SameSite cookies. The mobile client stores its independent session in Keychain or Android Keystore through SecureStore. Browser mutations require the configured origin. Native mutations use bearer authorization and omit cookies. Public deployment requires TLS and secure cookies.

Account queries are scoped by user ID. Platform administrators can view aggregate counts through a role-checked and audited API. The administration interface has no private-transcript access path. Stripe credentials stay on the server, and the sandbox webhook verifies signatures against the request body before processing.

History is off at registration. When history is enabled, raw and formatted text are stored in the database. Audio used for local inference or seekable media decoding can exist briefly in a private temporary directory. The mobile recorder uses its app cache. The processes remove temporary audio on ordinary completion and cancellation. An operator must secure temporary storage and account for abnormal termination when defining retention.

Use encrypted storage for the database and backups. The Compose configuration is intended for local development or deployment behind a trusted TLS terminator. Provider model output is untrusted text. The UI renders it as text, and rewrites are previewed for user review. Numeric and technical token checks reduce some formatting mistakes, and the original transcript remains available. Native insertion and keyboard handoff are limited to permitted input fields. They do not generate Enter key events.

Report suspected issues privately to the deployment operator with the affected release and minimal evidence. Avoid sharing API keys, credentials, recordings, or transcripts in public issues.
