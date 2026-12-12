# Services

This folder contains browser-side service adapters for backend and external-platform
communication. Keep network calls and API contracts here rather than inside page or
UI components.

The server-side API lives in `api/`. It owns privileged operations such as billing,
subscription entitlement checks, OAuth token refresh and encrypted connected-account
storage. Never move service-role credentials, Dodo secrets, OAuth client secrets or
refresh tokens into browser code.

When adding a new service:
- keep credentials server-side;
- validate user identity and authorization on every privileged endpoint;
- treat frontend plan checks as presentation only;
- add tests for unauthorized users, plan restrictions and failure responses.
