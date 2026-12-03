---
name: update
description: Update an existing generated harness after the project changed (new stack, conventions, environments, workflows) or the user wants different rules/skills/hooks. Use when .harness/spec.yaml exists and the user asks to change, extend, or refresh the harness.
argument-hint: "[what changed]"
---

# Update the harness

**Engine:** `node <this skill's directory>/../../engine/harnessgen.mjs` (below: `ENGINE`), or `npx -y harness-gen` if that file is missing.

The spec (`.harness/spec.yaml`) is the source of truth. Change the spec, never the generated files.

For substantial changes (new conventions, new workflows, a re-interview), first mention once, in the user's language, that the most capable model with high reasoning effort gives the best results, and that `/model` switches it in Claude Code or Codex. Skip this for small edits, and continue with whatever the user decides.

1. Read `.harness/spec.yaml` and run `ENGINE doctor --dir <project>`.
   - "edited by hand" findings: someone changed a generated file. Read the diff and fold the intent into the spec (usually `project.notes` or a custom rule), so the next generate keeps it.
2. Find out what changed:
   - If the user said what they want, do that.
   - Otherwise run `ENGINE detect --dir <project>` and compare it with the spec (new dependencies, commands, deploy files), and read `.harness/notes.md` for learnings worth promoting into rules or skills. Propose the changes and ask before applying them.
3. Edit the spec following the authoring guide in the `new` skill (`references/authoring.md`), then run `ENGINE validate --dir <project>`.
4. Show the user a short summary of the spec changes, then run `ENGINE generate --dir <project> --dry-run` followed by `ENGINE generate --dir <project>`.
5. Resolve any `*.harness-new` conflicts as described in the `new` skill, then run `ENGINE doctor --dir <project>` again.
