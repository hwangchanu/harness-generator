# Core workflow

- Read the relevant code before changing it; follow existing patterns over inventing new ones.
- For changes touching more than ~3 files or any public interface, write a short plan first and confirm it with the user.
- Keep diffs focused on the task. Do not reformat, rename, or "clean up" unrelated code.
- Before saying a task is done, run `pnpm typecheck && pnpm lint && pnpm test` and report the actual result. Never claim checks pass without running them.
- If requirements are ambiguous or a change is hard to reverse (migrations, deletions, deploys), ask first.
