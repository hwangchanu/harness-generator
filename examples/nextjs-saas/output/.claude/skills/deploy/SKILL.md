---
name: deploy
description: Prepare or perform a deployment to a named environment. Use only when the user explicitly asks to deploy or check deploy readiness.
argument-hint: <preview|production>
disable-model-invocation: true
---

# Deploy

1. Identify the target environment from the request. If none is given, ask.
2. Run the full verification (`pnpm typecheck && pnpm lint && pnpm test` and `pnpm build`) and confirm the working tree is clean.
3. Walk through that environment's checklist below and report each item.
4. If approval is required, summarize what will happen and wait for an explicit yes.
5. Deploy, then verify the result (health check / URL) and report.

## preview
- Platform: vercel
- Trigger: every pull request (automatic)
- Approval: not required
## production
- Platform: vercel
- Trigger: merge to main
- URL: https://app.billflow.example
- Approval: **required** — get explicit confirmation before running anything
- Checklist:
  - [ ] Pending Prisma migrations reviewed and backward compatible
  - [ ] Stripe webhook secret configured for production
  - [ ] Feature flags for unfinished work are off
