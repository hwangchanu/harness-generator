---
name: add-migration
description: Create and apply a Prisma migration. Use when the user asks to change the database schema.
argument-hint: <migration-name>
disable-model-invocation: true
---

# Add a Prisma migration

1. Edit `prisma/schema.prisma`. New columns on existing tables must be nullable or have a default.
2. Run `pnpm exec prisma migrate dev --name <migration-name>` against the local database only.
3. Review the generated SQL in `prisma/migrations/`; call out anything destructive (drops, type changes) to the user.
4. Update affected services in `src/server/` and their tests, then run the `verify` skill.
