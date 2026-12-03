# API design

- Treat request/response shapes as contracts: changing them is a breaking change and needs user sign-off.
- Errors return a consistent JSON shape with a stable machine-readable code; never leak stack traces.
- Every endpoint that changes data checks authorization, not only authentication.
- Database schema changes go through migrations, never manual edits.
