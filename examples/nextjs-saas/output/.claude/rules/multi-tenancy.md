---
paths:
  - src/server/**/*.ts
  - src/app/api/**/*.ts
---

# Multi-tenancy

- Every Prisma query on tenant data filters by `organizationId` taken from the session, never from the request body.
- Use the `withOrg(session)` helper in `src/server/db.ts`; do not import `prisma` directly in route handlers.
- Add a test proving a user from org A cannot read or modify org B's data for every new endpoint.
