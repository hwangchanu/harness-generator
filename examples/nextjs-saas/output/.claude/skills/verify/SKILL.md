---
name: verify
description: Run the project's full verification pipeline and fix what fails. Use before declaring work done or before opening a PR.
disable-model-invocation: true
---

# Verify

Run these in order and stop at the first failure:

1. typecheck: `pnpm typecheck`
2. lint: `pnpm lint`
3. test: `pnpm test`
4. build: `pnpm build`

For each failure: read the error, fix the root cause (not the symptom), and rerun from that step.
Report the final status of every step honestly, including anything you could not fix.
