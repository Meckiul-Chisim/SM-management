# Services

This folder contains browser-side service adapters for backend and external-platform
communication. Keep network calls and API contracts here rather than inside page or
UI components.

The server-side API lives in `api/`. It owns privileged operations such as billing and
subscription entitlement checks. Never move service-role credentials or Dodo secrets
into browser code. (The only platform connections are YouTube and Instagram. Its saved login stays on the server; the browser
only receives a short-lived upload token, see `publishApi.js`.)

When adding a new service:
- keep credentials server-side;
- validate user identity and authorization on every privileged endpoint;
- treat frontend plan checks as presentation only;
- add tests for unauthorized users, plan restrictions and failure responses.
