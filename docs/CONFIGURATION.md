# Configuration and troubleshooting

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | SQLAlchemy URL. Default is `sqlite:///./voiceflow.db`. Compose uses PostgreSQL and psycopg. |
| `APP_ORIGIN` | Exact browser origin for session writes and Stripe return links. Default is `http://localhost:3000`. |
| `COOKIE_SECURE` | Require HTTPS to transmit browser cookies. Enable on public HTTPS deployments. |
| `NEXT_PUBLIC_BRAND_NAME` | Web product name. Rebuild web assets after changing it. |
| `NEXT_PUBLIC_SITE_URL` | Base URL for SEO and social metadata. |
| `API_INTERNAL_URL` | Next.js server proxy destination. Default is `http://127.0.0.1:8000`. |
| `SPEECH_PROVIDER` | `disabled`, `openai`, `whisper_cpp`, or `whisper`. |
| `OPENAI_API_KEY` | Optional server-side provider secret. |
| `OPENAI_TRANSCRIPTION_MODEL` | Cloud batch speech model. Default is `gpt-transcribe`. |
| `OPENAI_LANGUAGE_FIELD` | `languages` for the current model, or `language` for explicitly configured providers with a singular language parameter. |
| `OPENAI_FORMAT_MODEL` | Chat Completions model for cleanup and scratchpad transforms. |
| `WHISPER_BINARY`, `WHISPER_MODEL_PATH` | Local speech executable and existing model. Paths refer to the API host. |
| `WHISPER_MAX_CONCURRENCY` | Concurrent local inference processes. Default is one per API process. |
| `FFMPEG_BINARY` | Decoder executable. Defaults to `ffmpeg` on PATH. |
| `MAX_UPLOAD_BYTES`, `MAX_AUDIO_SECONDS` | Decoder input and duration limits. Update NGINX limits alongside changes. |
| `MAXIMUM_DAILY_AUDIO_SECONDS` | Baseline per-account server dictation allowance. Default is 1800 seconds per UTC day. |
| `MAX_MANUAL_AI_REQUESTS_PER_DAY` | Per-account cap on cloud reformat and transformation requests. Default is 40. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe sandbox credentials. Only test secret keys are accepted. |
| `STRIPE_API_VERSION` | Stripe API version. Defaults to the version used by this integration. |
| `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_ANNUAL` | Sandbox Price IDs representing recurring Pro checkout options. |
| `STRIPE_PRO_DAILY_AUDIO_SECONDS` | Pro sandbox allowance, granted only after webhook reconciliation. |
| `EXPO_PUBLIC_API_ORIGIN` | Full HTTPS workspace origin used by mobile. |

The root `.env` is used by Compose. Direct API runs load `services/api/.env` when started from that directory. Keep provider secrets on the server. Public build variables contain names and origins only.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| The studio reports setup required | Confirm `SPEECH_PROVIDER`, then check `/api/v1/dictation/capabilities`. It checks configuration without billing the provider for a request. |
| Recording permission was denied | Allow the microphone from site controls, reload, and select a known working input. Confirm HTTPS or localhost. |
| An audio upload fails | Check its duration and size. Export to 16-bit PCM WAV if the original contains unsupported tracks or codecs. |
| The app origin is rejected | Use the exact configured origin including scheme, host, and port. For example, set `APP_ORIGIN=http://127.0.0.1:3000` to use that hostname. |
| A local model fails to load | Verify the executable, model format, checksum, file permissions, and available memory. Start with a smaller multilingual model. |
| The provider times out | Try a shorter recording and check provider status and deployment CPU usage. |
| The macOS shortcut reports an unavailable target | Check Accessibility access and test a standard text editor. Use the menu copy command after a successful transcription if automatic insertion is unavailable. |
| A sandbox subscription remains free | Check Stripe webhook delivery, the configured Stripe Price ID, and the subscription status. A checkout return alone does not activate the entitlement. |
