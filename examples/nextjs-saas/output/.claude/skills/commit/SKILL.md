---
name: commit
description: Create a commit for the current changes following project conventions. Only when the user asks to commit.
disable-model-invocation: true
---

# Commit

1. Run `git status` and `git diff`; make sure no secrets or unrelated files are included.
2. Run `pnpm typecheck && pnpm lint && pnpm test`; do not commit if it fails unless the user says so.
3. Stage only the files that belong to this change.
4. Write the message as a Conventional Commit (`type(scope): summary`); the body explains *why*.
5. Never push unless explicitly asked; never commit to `main` directly.
