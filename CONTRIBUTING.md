# Contributing

Use Python 3.12, Node.js 22, and ffmpeg. Keep model credentials out of version control. Add or update tests for changed behaviors, and document the platform and permissions used for runtime verification.

```sh
cd services/api
python -m pip install . pytest ruff
ruff check voiceflow migrations ../../tests
PYTHONPATH=. pytest ../../tests/unit ../../tests/integration
```

Integration tests upgrade and downgrade their database. If setting `DATABASE_URL` for CI, use a disposable PostgreSQL database only. API integration tests use controlled responses for cloud providers by default.

```sh
cd apps/web
npm ci
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

Set `VOICEFLOW_TEST_API=1` with a migrated, reachable test API for the Playwright account workflow. For real provider tests use an isolated account, explicit API credentials, appropriately licensed speech fixtures, and spending limits.
