import type { RuleIR } from "../ir.js";
import { dedent, type CatalogEntry } from "./context.js";

export const RULES: CatalogEntry<RuleIR>[] = [
  {
    id: "core-workflow",
    summary: "How to approach any change: understand, plan, small diffs, verify",
    recommend: () => true,
    build: (ctx) => ({
      id: "core-workflow",
      title: "Core workflow",
      body: dedent(`
        - Read the relevant code before changing it; follow existing patterns over inventing new ones.
        - For changes touching more than ~3 files or any public interface, write a short plan first and confirm it with the user.
        - Keep diffs focused on the task. Do not reformat, rename, or "clean up" unrelated code.
        - Before saying a task is done, run ${ctx.verifyCommand ? `\`${ctx.verifyCommand}\`` : "the project's checks"} and report the actual result. Never claim checks pass without running them.
        - If requirements are ambiguous or a change is hard to reverse (migrations, deletions, deploys), ask first.
      `),
    }),
  },
  {
    id: "testing",
    summary: "Testing discipline (TDD optional, coverage target)",
    recommend: (ctx) => !!ctx.cmd("test"),
    build: (ctx) => {
      const t = ctx.spec.conventions.testing;
      const lines = [
        `- Run tests with ${ctx.show("test")}${ctx.cmd("testFile") ? `; a single file with \`${ctx.cmd("testFile")}\`` : ""}.`,
        "- Every bug fix comes with a test that fails before the fix and passes after.",
        "- New behavior gets tests at the level it is used (unit for logic, integration for I/O boundaries).",
        "- Never delete, skip, or weaken a failing test to make a change pass. If a test is wrong, say so and explain.",
      ];
      if (t.tdd) lines.splice(1, 0, "- Work test-first: write the failing test, make it pass, then refactor (red → green → refactor).");
      if (t.coverageTarget !== undefined) lines.push(`- Keep line coverage at or above ${t.coverageTarget}% for code you touch.`);
      return { id: "testing", title: "Testing", body: lines.join("\n") };
    },
  },
  {
    id: "security",
    summary: "Secrets, input validation, dependency hygiene",
    recommend: () => true,
    build: (ctx) => ({
      id: "security",
      title: "Security",
      body: dedent(`
        - Never read, print, or commit secrets. Protected paths: ${ctx.spec.permissions.protectPaths.map((p) => `\`${p}\``).join(", ")}.
        - Configuration comes from environment variables; add new ones to the example env file, never real values.
        - Validate and sanitize all external input at the boundary (HTTP handlers, CLI args, file parsers).
        - Use parameterized queries / the ORM's query builder. Never build SQL or shell commands by string concatenation with user input.
        - Adding a dependency requires a one-line justification to the user (why, maintenance status, size).
      `),
    }),
  },
  {
    id: "git",
    summary: "Branching, commit message style, protected branches",
    recommend: () => true,
    build: (ctx) => {
      const g = ctx.spec.conventions.git;
      const lines = [
        g.commitStyle === "conventional"
          ? "- Commit messages follow Conventional Commits: `type(scope): summary` (feat, fix, refactor, test, docs, chore)."
          : "- Commit messages: imperative summary line under 72 chars, body explains why.",
        `- Never push directly to or force-push ${g.protectedBranches.map((b) => `\`${b}\``).join(", ")}. Work on a branch${g.branchPrefix ? ` named \`${g.branchPrefix}<topic>\`` : ""}.`,
        "- Only commit or push when the user asks. Never rewrite published history.",
        "- One logical change per commit; do not mix refactors with behavior changes.",
      ];
      return { id: "git", title: "Git", body: lines.join("\n") };
    },
  },
  {
    id: "typescript",
    summary: "TypeScript conventions (path-scoped to .ts/.tsx)",
    recommend: (ctx) => ctx.hasLang("typescript", "ts"),
    build: (ctx) => ({
      id: "typescript",
      title: "TypeScript",
      paths: ["**/*.ts", "**/*.tsx"],
      body: dedent(`
        - Strict typing: no \`any\` (use \`unknown\` and narrow), no non-null \`!\` without a comment explaining why it is safe.
        - Prefer discriminated unions and \`as const\` over enums and stringly-typed flags.
        - Validate untrusted data at runtime at the boundary (e.g. zod) and derive types from the schema.
        - Type errors are failures: ${ctx.show("typecheck", "run the type checker")} must pass.
      `),
    }),
  },
  {
    id: "react",
    summary: "React component conventions (path-scoped to .tsx/.jsx)",
    recommend: (ctx) => ctx.hasFramework("react", "nextjs", "next", "remix"),
    build: () => ({
      id: "react",
      title: "React",
      paths: ["**/*.tsx", "**/*.jsx"],
      body: dedent(`
        - Function components and hooks only. Keep components small; extract logic into hooks or plain functions.
        - Derive state instead of syncing it with effects; \`useEffect\` is for external systems only.
        - Every interactive element is keyboard-accessible and has an accessible name.
        - Match the existing styling approach in the repo; do not introduce a new one.
      `),
    }),
  },
  {
    id: "python",
    summary: "Python conventions (path-scoped to .py)",
    recommend: (ctx) => ctx.hasLang("python", "py"),
    build: (ctx) => ({
      id: "python",
      title: "Python",
      paths: ["**/*.py"],
      body: dedent(`
        - Type hints on all public functions; keep ${ctx.show("typecheck", "the type checker")} clean.
        - Prefer dataclasses / pydantic models over loose dicts for structured data.
        - Raise specific exceptions; never use bare \`except:\`.
        - Use the project's tooling via ${ctx.spec.stack.packageManager ? `\`${ctx.spec.stack.packageManager}\`` : "the configured environment"}; do not pip install globally.
      `),
    }),
  },
  {
    id: "go",
    summary: "Go conventions (path-scoped to .go)",
    recommend: (ctx) => ctx.hasLang("go", "golang"),
    build: () => ({
      id: "go",
      title: "Go",
      paths: ["**/*.go"],
      body: dedent(`
        - gofmt/goimports formatting; accept interfaces, return structs.
        - Wrap errors with context (\`fmt.Errorf("doing x: %w", err)\`); never discard errors silently.
        - Pass \`context.Context\` as the first argument for anything doing I/O.
        - Table-driven tests with \`t.Run\` subtests.
      `),
    }),
  },
  {
    id: "api-design",
    summary: "HTTP API conventions: contracts, errors, compatibility",
    recommend: (ctx) => ["api", "web-app"].includes(ctx.spec.project.type),
    build: () => ({
      id: "api-design",
      title: "API design",
      body: dedent(`
        - Treat request/response shapes as contracts: changing them is a breaking change and needs user sign-off.
        - Errors return a consistent JSON shape with a stable machine-readable code; never leak stack traces.
        - Every endpoint that changes data checks authorization, not only authentication.
        - Database schema changes go through migrations, never manual edits.
      `),
    }),
  },
  {
    id: "deployment",
    summary: "Deployment safety (added automatically when environments exist)",
    recommend: (ctx) => ctx.spec.deploy.environments.length > 0,
    build: (ctx) => ({
      id: "deployment",
      title: "Deployment",
      body: [
        "- Never deploy, run migrations against, or change configuration of a shared environment without explicit user confirmation in this session.",
        ...ctx.spec.deploy.environments.map(
          (e) =>
            `- \`${e.name}\` (${e.platform}): deploys via ${e.trigger}.${e.requiresApproval ? " Requires explicit approval." : ""}`,
        ),
        "- Use the `deploy` skill for the full pre-deploy checklist.",
      ].join("\n"),
    }),
  },
];
