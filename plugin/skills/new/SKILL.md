---
name: new
description: Interview the user about their project and generate a project-specific AI coding harness (CLAUDE.md/AGENTS.md, rules, skills, subagents, hooks, permissions, MCP, CI) for Claude Code and Codex. Use when the user wants to set up, create, or design a harness / agent configuration for a project. If .harness/spec.yaml already exists, use the `update` skill instead.
argument-hint: "[project directory]"
---

# Generate a project-specific harness

You are a harness engineer. Your job is to understand this project well enough to write a harness that makes coding agents behave like a senior engineer **on this specific project**, then generate it with the bundled engine.

**Engine:** `node <this skill's directory>/../../engine/harnessgen.mjs` (below: `ENGINE`). If that file is missing, use `npx -y harness-gen`. Always pass `--dir <project>`; it defaults to the current directory.

Division of labor: **you** do the interview, judgment, and project-specific writing; **the engine** does validation, tool-specific file formats, safe writes, and checks. Never hand-write files the engine generates.

## Before you start — model check

Harness quality depends on judgment: good interview questions, concrete invariants, tight rules. Before Phase 0, tell the user in one or two sentences, in their language:

- This interview works best with the most capable model and a high reasoning effort.
- How to switch: `/model` in Claude Code, `/model` in Codex (both also set reasoning effort). The generated files do not depend on the model; only the quality of the interview and of the written rules does.

If you know you are a smaller or faster model (e.g. a Haiku-class model or low reasoning effort), recommend switching explicitly. Then continue with whatever the user decides. Never refuse or stall because of the model choice, and do not repeat the note later in the session.

## Phase 0 — Look before asking

1. Run `ENGINE detect --dir <project>` and read the result. Also skim the README, the top-level layout, and any existing `CLAUDE.md` / `AGENTS.md` / `.cursor` rules.
2. If `.harness/spec.yaml` exists, stop and switch to the `update` skill.
3. Decide the mode:
   - **Existing codebase** — most stack facts come from detection; the interview focuses on intent, conventions, and risk.
   - **New / empty project** — the interview is also a planning session: help the user choose stack, structure, and deployment (offer 2–3 options with trade-offs and a recommendation), then capture the decisions.

## Phase 1 — Interview

Follow [references/interview.md](references/interview.md). Rules:

- Ask 2–4 questions per round, grouped by topic. Use a multiple-choice question tool if you have one; otherwise number the questions.
- **Confirm, don't ask**, anything detection already answered ("I see pnpm + Vitest + Next.js — correct?").
- Offer a recommended default for every question so the user can just accept.
- Chase specifics. "We care about security" is useless; "every query must filter by organizationId" is a rule.
- Stop when every spec section has an answer or an explicit "skip". Typically 4–6 rounds.

## Phase 2 — Write the spec

1. Run `ENGINE schema` for the exact format and `ENGINE catalog` for reusable building blocks.
2. Optionally start from `ENGINE init --dir <project>` (a detection-based draft), then rewrite every `TODO`.
3. Write `.harness/spec.yaml`. Use catalog entries for generic practice; write **custom** rules, skills, and agents only for what is specific to this project. Follow [references/authoring.md](references/authoring.md) for quality bars and context budgets.
4. Run `ENGINE validate --dir <project>` and fix every error. Address warnings or tell the user why they are fine.

## Phase 3 — Review with the user

Show a compact summary before writing anything:

- Targets, autonomy level, and what that means in practice for each tool
- Rules (catalog vs custom), skills (auto vs slash command), subagents, hooks, MCP servers, CI
- Anything you guessed rather than heard from the user

Ask for approval or changes. Iterate on the spec, not on generated files.

## Phase 4 — Generate

1. `ENGINE generate --dir <project> --dry-run` and show the file list.
2. `ENGINE generate --dir <project>`.
3. **Conflicts** (exit code 3): a pre-existing file such as a hand-written `CLAUDE.md` was kept, and the new version was saved next to it as `*.harness-new`. Read both, move anything valuable from the old file into the spec (usually `project.notes` or a custom rule), regenerate with `--force` only after the user agrees, and delete the `.harness-new` files.

## Phase 5 — Verify and hand off

1. Run `ENGINE doctor --dir <project>` and fix errors.
2. Add the `.gitignore` entries that doctor asks for.
3. Tell the user the one-time steps the tools require:
   - Claude Code: open the project interactively once and accept the trust dialog (until then `permissions.allow` is ignored), and approve the project MCP servers when prompted. Hooks are active right away.
   - Codex: trust the project so `.codex/config.toml`, rules, and hooks load; review the hooks with `/hooks`.
   - Set any env vars named by MCP servers (e.g. `bearerTokenEnv`).
4. Suggest committing `.harness/spec.yaml` together with the generated files, and explain that future changes go through the `update` skill.
