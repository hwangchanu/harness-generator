---
name: tdd
description: Test-driven implementation loop. Use when implementing new behavior or fixing a bug in code that has tests. Not for docs or config-only changes.
---

# Test-driven development

1. **Red** — write the smallest test that expresses the next piece of behavior. Run `pnpm exec vitest run {file}` and confirm it fails for the expected reason.
2. **Green** — write the minimum code to make it pass. Run the test again.
3. **Refactor** — clean up with tests green. Run `pnpm test`.
4. Repeat until the behavior is complete, then run `pnpm typecheck && pnpm lint && pnpm test`.

Never write implementation code before a failing test exists for it.
