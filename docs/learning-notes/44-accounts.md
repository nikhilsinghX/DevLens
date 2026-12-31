# Local invite-only API

The optional gateway serves multiple API users on one loopback address. The existing desktop API remains a single-user application. No public login or cloud account was created.

Each account requires a separate staging process, isolated database and database role. Use python -m uvicorn app.staging:create_app --factory --host 127.0.0.1 --port PORT with a different PORT, DATABASE_URL and DEVLENS_INVITE for each process. Use the rehearsal provisioning logic for disposable testing. Never reuse a database or let a worker inherit another account's configuration.

The gateway process alone receives DEVLENS_ACCOUNTS, a JSON array of objects with the following fields.

- digest is the lowercase SHA-256 hex digest of an independently generated secrets.token_urlsafe(32) API key. This design requires random credentials. Do not use passwords.
- port is the integer loopback port of that user's staging service.
- invite is the worker's internal DEVLENS_INVITE. Generate it separately. Keep the array in private process configuration.

Run python -m uvicorn app.gateway:create_app --factory --host 127.0.0.1 --port 8100 in backend. Send the original user key in the Authorization bearer header. Rotate or remove a digest and restart the gateway to revoke access. Never put keys into URLs, public assets or source control.

The gateway rejects duplicate routes, authenticates before forwarding and constructs a fresh upstream request with the worker's credential. It never uses a client-supplied host or account selector. Requests are limited to 16 KiB. Responses omit upstream cookies and are marked no-store. The workers enforce their own quotas and database boundaries. Separate processes on the same operating system account are not separate machines. External use still needs TLS, secret management, identity lifecycle and a deployment review.
