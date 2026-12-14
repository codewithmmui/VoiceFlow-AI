# Architecture

```mermaid
flowchart LR
  Browser --> NextJS["Next.js marketing and studio"]
  Browser --> Gateway["Same-origin API gateway"]
  Gateway --> API["FastAPI"]
  API --> DB["PostgreSQL"]
  API --> Audio["Bounded ffmpeg normalization"]
  Audio --> Speech["Configured speech adapter"]
  Speech --> Text["Vocabulary and formatting pipeline"]
  Text --> API
```

The browser captures media after an explicit gesture and sends a bounded recording to the API. A same-origin proxy connects the web client to the API. Web sessions use opaque random credentials in HttpOnly cookies. The database stores their hashes. Cross-origin browser writes are rejected.

The API normalizes audio before inference and stores only transcript text when the user enables history. Usage metadata is persisted separately. Local inference runs through a configured whisper.cpp binary invoked as a subprocess. In local-server deployments the database, API, and browser run on the user's machine. Provider choice is an operator setting for Phase 1.

PostgreSQL is the deployment database. SQLite makes local integration tests portable. Alembic owns schema creation for both. The initial adapter boundary lives inside the API until measured workload justifies separate workers. Native clients, realtime transport, and billing require separate integration and acceptance checks.

The mobile token channel uses separate credentials from the browser and independent refresh rotation. The Android keyboard prepares an in-process transfer. The iOS keyboard reads an expiring app-group transfer produced only after explicit user action. The native macOS prototype starts an operator-configured local whisper.cpp process and inserts through AX only after rechecking the original focus. The Tauri launcher opens the web workspace without granting the remote content local capabilities.

Stripe is a sandbox integration. A signed webhook triggers server-side reconciliation, and entitlement follows the current recurring subscription state and end date. PostgreSQL row locks serialize billing updates and usage reservations. Paid accounts use the configured daily audio allowance. Aggregate metrics are collected without user IDs, filenames, or transcripts as label values.
