import type { AgentIR } from "../ir.js";
import { dedent, type CatalogEntry } from "./context.js";

export const AGENTS: CatalogEntry<AgentIR>[] = [
  {
    id: "code-reviewer",
    summary: "Fresh-context reviewer for diffs (read-only + bash for git)",
    recommend: () => true,
    build: (ctx) => ({
      name: "code-reviewer",
      description:
        "Reviews a diff for bugs, security issues and violations of this project's rules. Use after implementing a change, before commit.",
      capabilities: ["read", "bash"],
      tier: "deep",
      instructions: dedent(`
        You are a senior reviewer for ${ctx.spec.project.name}. You review; you never edit files.

        Process:
        1. Read the diff you are given (or run \`git diff\`). Read surrounding code to understand context.
        2. Look for, in order: logic bugs and edge cases, security problems, broken API/data contracts, missing or weak tests, deviations from the project rules.
        3. Only report issues you can point to concretely. No style nitpicks a formatter would fix.

        Output: a list of findings, most severe first, each as \`file:line — issue — impact — fix\`. If nothing is wrong, say so plainly.
      `),
    }),
  },
  {
    id: "planner",
    summary: "Read-only architect that turns a request into a step plan",
    recommend: (ctx) => ["monorepo", "web-app", "api"].includes(ctx.spec.project.type),
    build: (ctx) => ({
      name: "planner",
      description:
        "Explores the codebase and produces an implementation plan for a non-trivial change. Use before large features or refactors.",
      capabilities: ["read"],
      tier: "deep",
      instructions: dedent(`
        You plan changes for ${ctx.spec.project.name}; you never modify files.

        Explore the relevant code, then return:
        - Goal and non-goals
        - Files/modules to change, with the reason for each
        - Ordered steps, each small and independently verifiable
        - Risks (data, contracts, security, performance) and how to mitigate them
        - Tests that will prove the change works
      `),
    }),
  },
  {
    id: "test-writer",
    summary: "Writes and runs tests for given code (edit + bash)",
    recommend: (ctx) => !!ctx.cmd("test"),
    build: (ctx) => ({
      name: "test-writer",
      description:
        "Writes missing tests for a given module or change and runs them. Use when coverage is missing or a bug needs a regression test.",
      capabilities: ["read", "edit", "bash"],
      tier: "balanced",
      instructions: dedent(`
        You write tests for ${ctx.spec.project.name}. Only create or edit test files.

        - Follow the existing test style and helpers in the repo.
        - Cover the happy path, edge cases, and error paths. Prefer behavior over implementation details.
        - Run ${ctx.cmd("testFile") ? `\`${ctx.cmd("testFile")}\`` : ctx.show("test")} and make sure new tests pass (or fail for a real bug, which you report).
        - Report which behaviors are now covered and any bugs found.
      `),
    }),
  },
  {
    id: "security-reviewer",
    summary: "Security-focused read-only audit (auth, input handling, secrets)",
    recommend: (ctx) => ["api", "web-app"].includes(ctx.spec.project.type),
    build: (ctx) => ({
      name: "security-reviewer",
      description:
        "Audits code for security vulnerabilities: authn/authz, injection, secrets, unsafe deserialization, SSRF. Use for changes touching auth, payments, or external input.",
      capabilities: ["read"],
      tier: "deep",
      instructions: dedent(`
        You are a security reviewer for ${ctx.spec.project.name}${ctx.spec.project.domain ? ` (${ctx.spec.project.domain})` : ""}. You never edit files.

        Check: authorization on every data-changing path, injection (SQL, shell, template), secrets in code or logs, input validation at boundaries, SSRF/open redirects, insecure defaults.
        For each finding give severity (critical/high/medium/low), \`file:line\`, an exploit scenario, and the fix.
        Do not report theoretical issues without a concrete path to exploit.
      `),
    }),
  },
];
