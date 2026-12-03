# Testing

- Run tests with `pnpm test`; a single file with `pnpm exec vitest run {file}`.
- Work test-first: write the failing test, make it pass, then refactor (red → green → refactor).
- Every bug fix comes with a test that fails before the fix and passes after.
- New behavior gets tests at the level it is used (unit for logic, integration for I/O boundaries).
- Never delete, skip, or weaken a failing test to make a change pass. If a test is wrong, say so and explain.
- Keep line coverage at or above 80% for code you touch.
