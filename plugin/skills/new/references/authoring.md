# Authoring project-specific content

The engine handles formats. Your writing decides whether the harness helps. These are the quality bars.

## Context budget

Always-loaded content (the instructions file plus rules without `paths`) is paid for on every turn and competes with the actual task.

- Aim for **under ~200 lines** of always-loaded rules in total. Codex truncates `AGENTS.md` at 32 KiB.
- Put language/framework/area rules behind `paths:` globs. Claude loads them only for matching files.
- Never restate what a catalog rule already says, and never write generic advice ("write clean code", "follow best practices").

## Rules

A good rule is **specific, checkable, and explains the non-obvious why** in a few words.

- ✗ "Be careful with money."
- ✓ "Money is integer minor units (`amountCents`) plus an ISO currency code; never floats. Rounding happens only in `formatMoney()`."

Checklist:
- Names real files, functions, or commands in this repo.
- Could be verified by a reviewer looking at a diff.
- One concern per rule; 3–7 bullets.
- Scoped with `paths` when it applies to only part of the tree.

## Skills (repeatable workflows)

- `description` decides when the model triggers the skill. Say **when to use it and when not to**.
- `invocation: manual` for anything with side effects or that the user should start deliberately (deploy, release, migrations, commits). `auto` for ways of working (TDD, debugging approach).
- The body is a numbered procedure with real commands and paths, ending in a verification step.
- Skill bodies are shared by Claude and Codex. Do not use tool-specific syntax (`$ARGUMENTS`, `/command`, tool names). Write "the target given by the user" instead.

## Subagents

- Create one only for a clearly different job that benefits from a fresh context: review, audit, research, planning.
- Give it the **fewest capabilities** that work: reviewers get `read` (plus `bash` for git); writers get `edit`.
- `tier: deep` for judgment-heavy review or planning, `fast` for mechanical lookups.
- Instructions state the role, the process, and the **exact output format** the main agent will consume.

## Project notes (`project.notes`)

Use notes for facts every session needs that are not rules: key design decisions and why, known gotchas, "this looks wrong but is intentional". Keep them short. Agents keep the evolving log in `.harness/notes.md` themselves.

## Safety defaults

- Never lower safety below what the user explicitly chose. If unsure, choose `balanced`, keep `guard-commands` and `protect-paths`, and require approval for shared environments.
- Never write secrets or tokens into the spec. MCP credentials go through env var names (`bearerTokenEnv`, `env: { KEY: "${KEY}" }`).
