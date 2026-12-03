import type { SkillIR } from "../ir.js";
import { dedent, type CatalogEntry } from "./context.js";

export const SKILLS: CatalogEntry<SkillIR>[] = [
  {
    id: "plan-feature",
    summary: "Write an implementation plan to .harness/plans/ before coding (manual)",
    recommend: () => true,
    build: (ctx) => ({
      name: "plan-feature",
      description:
        "Plan a feature or non-trivial change before implementing it. Use when the user asks to plan, design, or scope work. Not for one-line fixes.",
      invocation: "manual",
      argumentHint: "<feature description>",
      body: dedent(`
        # Plan a feature

        Produce a plan the user can approve before any code is written.

        1. Restate the goal in one or two sentences and list explicit non-goals.
        2. Read the code involved. Name the files and modules that will change and why.
        3. Identify risks: data migrations, API contract changes, security-sensitive paths, performance.
        4. Break the work into small steps, each independently verifiable${ctx.verifyCommand ? ` with \`${ctx.verifyCommand}\`` : ""}.
        5. List the tests that will prove it works.
        6. Save the plan to \`.harness/plans/<short-slug>.md\` and ask the user to approve or adjust it.

        Do not start implementing until the user approves.
      `),
    }),
  },
  {
    id: "tdd",
    summary: "Red → green → refactor loop using the project's test command (auto)",
    recommend: (ctx) => ctx.spec.conventions.testing.tdd && !!ctx.cmd("test"),
    build: (ctx) => ({
      name: "tdd",
      description:
        "Test-driven implementation loop. Use when implementing new behavior or fixing a bug in code that has tests. Not for docs or config-only changes.",
      invocation: "auto",
      body: dedent(`
        # Test-driven development

        1. **Red** — write the smallest test that expresses the next piece of behavior. Run ${ctx.cmd("testFile") ? `\`${ctx.cmd("testFile")}\`` : ctx.show("test")} and confirm it fails for the expected reason.
        2. **Green** — write the minimum code to make it pass. Run the test again.
        3. **Refactor** — clean up with tests green. Run ${ctx.show("test")}.
        4. Repeat until the behavior is complete, then run ${ctx.verifyCommand ? `\`${ctx.verifyCommand}\`` : "all checks"}.

        Never write implementation code before a failing test exists for it.
      `),
    }),
  },
  {
    id: "verify",
    summary: "Run every check (typecheck, lint, test, build) and fix failures (manual)",
    recommend: (ctx) => !!ctx.verifyCommand,
    build: (ctx) => {
      const steps = (["typecheck", "lint", "test", "build"] as const)
        .filter((k) => ctx.cmd(k))
        .map((k, i) => `${i + 1}. ${k}: \`${ctx.cmd(k)}\``);
      return {
        name: "verify",
        description:
          "Run the project's full verification pipeline and fix what fails. Use before declaring work done or before opening a PR.",
        invocation: "manual",
        body: dedent(`
          # Verify

          Run these in order and stop at the first failure:

          ${steps.join("\n          ")}

          For each failure: read the error, fix the root cause (not the symptom), and rerun from that step.
          Report the final status of every step honestly, including anything you could not fix.
        `),
      };
    },
  },
  {
    id: "code-review",
    summary: "Review the current diff against this project's rules (manual)",
    recommend: () => true,
    build: () => ({
      name: "code-review",
      description:
        "Review uncommitted changes or the current branch against this project's rules. Use when the user asks for a review or before committing.",
      invocation: "manual",
      argumentHint: "[base branch]",
      body: dedent(`
        # Code review

        1. Get the diff: \`git diff\` for uncommitted work, or \`git diff <base>...HEAD\` if a base branch was given.
        2. Delegate the review to the \`code-reviewer\` subagent if available; otherwise review it yourself.
        3. Check, in priority order: correctness bugs, security (see the security rules), broken contracts, missing tests, then project conventions.
        4. Report findings as a list: \`file:line — problem — why it matters — suggested fix\`. Most severe first.
        5. Do not modify code during review unless the user asks you to apply fixes.
      `),
    }),
  },
  {
    id: "commit",
    summary: "Stage and commit with the project's message style (manual)",
    recommend: () => true,
    build: (ctx) => ({
      name: "commit",
      description: "Create a commit for the current changes following project conventions. Only when the user asks to commit.",
      invocation: "manual",
      body: dedent(`
        # Commit

        1. Run \`git status\` and \`git diff\`; make sure no secrets or unrelated files are included.
        2. ${ctx.verifyCommand ? `Run \`${ctx.verifyCommand}\`; do not commit if it fails unless the user says so.` : "Run the project's checks if any exist."}
        3. Stage only the files that belong to this change.
        4. Write the message${ctx.spec.conventions.git.commitStyle === "conventional" ? " as a Conventional Commit (`type(scope): summary`)" : ""}; the body explains *why*.
        5. Never push unless explicitly asked; never commit to ${ctx.spec.conventions.git.protectedBranches.map((b) => `\`${b}\``).join(", ")} directly.
      `),
    }),
  },
  {
    id: "deploy",
    summary: "Pre-deploy checklist per environment (manual; needs deploy.environments)",
    recommend: (ctx) => ctx.spec.deploy.environments.length > 0,
    build: (ctx) => {
      const envs = ctx.spec.deploy.environments.map((e) =>
        [
          `## ${e.name}`,
          `- Platform: ${e.platform}`,
          `- Trigger: ${e.trigger}`,
          e.command ? `- Command: \`${e.command}\`` : undefined,
          e.url ? `- URL: ${e.url}` : undefined,
          `- Approval: ${e.requiresApproval ? "**required** — get explicit confirmation before running anything" : "not required"}`,
          ...(e.checks.length ? ["- Checklist:", ...e.checks.map((c) => `  - [ ] ${c}`)] : []),
        ]
          .filter(Boolean)
          .join("\n"),
      );
      return {
        name: "deploy",
        description:
          "Prepare or perform a deployment to a named environment. Use only when the user explicitly asks to deploy or check deploy readiness.",
        invocation: "manual",
        argumentHint: `<${ctx.spec.deploy.environments.map((e) => e.name).join("|")}>`,
        body: [
          "# Deploy",
          "",
          "1. Identify the target environment from the request. If none is given, ask.",
          `2. Run the full verification${ctx.verifyCommand ? ` (\`${ctx.verifyCommand}\`${ctx.cmd("build") ? ` and \`${ctx.cmd("build")}\`` : ""})` : ""} and confirm the working tree is clean.`,
          "3. Walk through that environment's checklist below and report each item.",
          "4. If approval is required, summarize what will happen and wait for an explicit yes.",
          "5. Deploy, then verify the result (health check / URL) and report.",
          "",
          ...envs,
        ].join("\n"),
      };
    },
  },
];
