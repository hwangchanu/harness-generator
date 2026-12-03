---
name: doctor
description: Check a generated harness for problems — spec/output drift, hand-edited generated files, invalid JSON/TOML, oversized AGENTS.md, broken hooks, missing .gitignore entries. Use when the user asks to check, diagnose, or verify their harness, or when agent behavior suggests the harness is stale.
---

# Harness doctor

**Engine:** `node <this skill's directory>/../../engine/harnessgen.mjs` (below: `ENGINE`), or `npx -y harness-gen` if that file is missing.

1. Run `ENGINE doctor --dir <project> --json`.
2. Explain each `warn` or `error` in one line: what it means and the fix.
3. Offer to apply the fixes. Spec changes go through the `update` skill. Ask before regenerating.
4. If everything is `ok`, say so in one line.
