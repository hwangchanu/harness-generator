# Interview guide

Each topic lists what to find out, good questions, and where the answer goes in the spec. Skip questions that detection or the codebase already answered — confirm those instead.

## A. Product and domain → `project.*`

| Find out | Ask | Spec |
| --- | --- | --- |
| What it is, for whom, why | "In two sentences: what does this do, and who uses it?" | `project.description` |
| Domain | "What business domain? Any regulation (payments, health, PII)?" | `project.domain`, security rules |
| Core vocabulary | "Which domain terms would a new engineer misunderstand?" | `project.glossary` |
| Invariants | "What must **never** break or happen? (money, data isolation, ordering…)" | custom rules, `project.notes` |

Invariants are the most valuable answers in the whole interview. Push for concrete ones.

## B. Architecture → `project.structure`, custom rules

- "Walk me through the main directories. Where does business logic live?"
- "Are there layering rules — what may import what?" (e.g. UI must not call the DB directly)
- "Data stores and external services?" → MCP candidates, rules on access patterns
- "Which interfaces are contracts others depend on (public API, events, DB schema)?" → `api-design` rule, custom rules

For a **new project**, propose a structure instead of asking for one, explain it, and get agreement.

## C. Stack and commands → `stack.*`

- Confirm detected languages, frameworks, and package manager.
- Confirm each command: install, dev, build, test, lint, typecheck, format.
- Ask for **single-file** variants: `testFile` and `formatFile` with a `{file}` placeholder. They enable fast hooks and a tight TDD loop.
- "How long does the full test suite take?" — if more than ~2 minutes, `verify-on-stop` should use a faster subset; tell the user.

## D. Team workflow → `conventions.*`, skills

- Solo or team? Is code review required?
- Branching model, branch prefix, protected branches.
- Commit message style (Conventional Commits or free).
- TDD expected? A coverage target?
- "What do you or your team do repeatedly that an agent could do the same way every time?" (add an endpoint, add a migration, release, write a changelog, triage a bug…) → **custom skills**. This is where project-specific value comes from.
- "Is there a specialist you wish you had on call?" (DB reviewer, accessibility auditor, performance reviewer…) → **custom agents**.

## E. Autonomy and safety → `permissions.*`, `hooks`

Explain the three levels plainly and recommend one:

| Level | Claude Code | Codex | Good for |
| --- | --- | --- | --- |
| conservative | asks before every edit | read-only sandbox, asks to escalate | unfamiliar or critical repos |
| balanced *(default)* | auto-accepts edits, asks for push/installs | workspace-write, asks when needed | most projects |
| autonomous | also allows git add/commit, installs | never asks; sandbox still applies | solo prototypes |

Then ask:

- "Commands an agent must never run here?" (`prisma migrate reset`, `terraform apply`, prod scripts…) → `permissions.denyCommands`
- "Where do secrets live beyond `.env`?" → `permissions.protectPaths`
- Hooks — recommend all that apply and explain the costs:
  - `guard-commands`, `protect-paths`, `session-context`: always useful, near-zero cost.
  - `format-on-edit`: needs `formatFile`.
  - `verify-on-stop`: catches broken work before the agent says "done", but adds verify time to each finished turn.

## F. Deployment and CI → `deploy.*`

- Environments (local, preview, staging, production…): platform, how a deploy is triggered, URL.
- Which need explicit human approval? (Default: anything shared.)
- Pre-deploy checklist items people forget (migrations, feature flags, secrets, announcements).
- CI: generate a GitHub Actions workflow running the same checks? (Skip it if good CI already exists.)

## G. Integrations → `mcp`

- Offer `harnessgen catalog` MCP presets that fit (docs lookup, browser testing for web apps, issue tracker, error monitoring).
- Each server costs context on every turn. Recommend at most 3–4 and explain why.
- For custom servers, get transport, URL or command, and the env var holding credentials. Never put secrets in the spec.

## Closing check

Before drafting, read back the five most important facts (invariants, autonomy, forbidden commands, environments, custom workflows) and ask: "Anything an agent must know that we haven't covered?"
