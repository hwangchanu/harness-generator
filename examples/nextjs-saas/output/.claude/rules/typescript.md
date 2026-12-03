---
paths:
  - "**/*.ts"
  - "**/*.tsx"
---

# TypeScript

- Strict typing: no `any` (use `unknown` and narrow), no non-null `!` without a comment explaining why it is safe.
- Prefer discriminated unions and `as const` over enums and stringly-typed flags.
- Validate untrusted data at runtime at the boundary (e.g. zod) and derive types from the schema.
- Type errors are failures: `pnpm typecheck` must pass.
