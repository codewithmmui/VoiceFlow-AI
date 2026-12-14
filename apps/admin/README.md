# Administration

The dedicated administration route runs in the Next.js app at `/admin`, sharing its same-origin session. The API checks the platform administrator role for every request and records successful overview access. The endpoint aggregates counts and never returns transcripts or recordings.

To grant role access to an existing account from a trusted operator shell, run `python -m voiceflow.manage grant-platform-admin account@example.com` with the same database settings as the API. Use `revoke-platform-admin` to remove access.
