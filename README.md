# VoiceFlow AI

**Your voice. Your words. Effortlessly.**

VoiceFlow AI includes a marketing site, signed-in browser Dictation Studio, FastAPI service, database migrations, privacy controls, personal dictionary, snippets, scratchpad, and usage reporting. This is a development release. The [verification report](docs/VERIFICATION.md) records the coverage of each phase.

## Start the browser workspace with Docker

You need Docker with Compose. From the repository root:

```sh
cp .env.example .env
```

Set `POSTGRES_PASSWORD` in `.env` to a long URL-safe value. Set `SPEECH_PROVIDER=openai` and `OPENAI_API_KEY` to enable real cloud transcription. The app can start with speech disabled so account and workspace features remain accessible while the provider is configured.

```sh
docker compose up --build
```

Open <http://localhost:3000>, create an account, and open Dictation Studio. Microphone capture requires HTTPS or localhost. Click **Start recording**, grant access, speak, then click **Stop and transcribe**. Review the raw and formatted versions, copy or export them, or save a note. Enable transcript history from Settings if you want both versions saved.

Set `OPENAI_FORMAT_MODEL` to a supported Chat Completions model in your account to enable model-based cleanup and the scratchpad transformations. An empty value uses basic deterministic formatting. For `gpt-transcribe`, leave `OPENAI_LANGUAGE_FIELD=languages`. See the [OpenAI transcription guide](https://developers.openai.com/api/docs/guides/speech-to-text).

## Start without Docker

You need Python 3.12, Node.js 22, npm, and ffmpeg. The API uses SQLite by default for a single-process local workspace.

In one terminal:

```sh
cd services/api
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install .
alembic upgrade head
uvicorn voiceflow.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

Place any API configuration in `services/api/.env` or the shell environment before starting uvicorn. The OpenAPI UI is at <http://127.0.0.1:8000/docs> and the schema is at <http://127.0.0.1:8000/openapi.json>.

In another terminal:

```sh
cd apps/web
npm ci
npm run dev
```

Use <http://localhost:3000>. `APP_ORIGIN` must match the browser address exactly. A different backend address requires setting `API_INTERNAL_URL` when building or starting the development server.

## Local speech processing

Install whisper.cpp or OpenAI Whisper. Download the appropriate model separately and verify its checksum from the publisher. Use absolute paths in `services/api/.env`:

```dotenv
SPEECH_PROVIDER=whisper_cpp
WHISPER_BINARY=/absolute/path/to/whisper-cli
WHISPER_MODEL_PATH=/absolute/path/to/ggml-base.bin
```

For Python OpenAI Whisper, set `SPEECH_PROVIDER=whisper`, point the binary at the installed `whisper` CLI, and supply the absolute path to a local checkpoint such as `small.pt`. Use a multilingual model for non-English dictation. The adapter requires an existing local file. Both local modes use deterministic formatting and make no cloud speech or LLM requests. Run the API and browser client on the same machine for local processing. The macOS offline prototype can operate without the web stack.

The decoder accepts WAV, MP3, M4A, FLAC, WebM, and OGG, with default limits of 16 MiB and five minutes. The studio shows the active provider configuration. The initial release uses recorded batches and does not provide live partial text.

## Clients and operations

- [Desktop and the macOS local prototype](apps/desktop/README.md)
- [iPhone, iPad, and Android source](apps/mobile/README.md)
- [Chrome and Edge companion](apps/browser-extension/README.md)
- [Administration access](apps/admin/README.md)
- [Deployment, backup, and Stripe sandbox setup](docs/DEPLOYMENT.md)
- [Environment variables and troubleshooting](docs/CONFIGURATION.md)
- [Architecture](ARCHITECTURE.md)
- [Security](SECURITY.md)
- [Contributing and test commands](CONTRIBUTING.md)
