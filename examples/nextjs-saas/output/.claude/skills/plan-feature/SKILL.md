---
name: plan-feature
description: Plan a feature or non-trivial change before implementing it. Use when the user asks to plan, design, or scope work. Not for one-line fixes.
argument-hint: <feature description>
disable-model-invocation: true
---

# Plan a feature

Produce a plan the user can approve before any code is written.

1. Restate the goal in one or two sentences and list explicit non-goals.
2. Read the code involved. Name the files and modules that will change and why.
3. Identify risks: data migrations, API contract changes, security-sensitive paths, performance.
4. Break the work into small steps, each independently verifiable with `pnpm typecheck && pnpm lint && pnpm test`.
5. List the tests that will prove it works.
6. Save the plan to `.harness/plans/<short-slug>.md` and ask the user to approve or adjust it.

Do not start implementing until the user approves.
