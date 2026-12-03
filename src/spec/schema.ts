import { z } from "zod";

/**
 * harness-spec: the single, tool-agnostic description of a project's harness.
 * The LLM (via the plugin interview) writes this file; the engine turns it
 * into Claude Code / Codex files deterministically.
 */

export const Kebab = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]*$/, "must be kebab-case (a-z, 0-9, -)");

export const TargetSchema = z.enum(["claude", "codex"]);
export const CapabilitySchema = z
  .enum(["read", "edit", "bash", "web"])
  .describe("Abstract tool capability; mapped to each tool's own tool names");
export const TierSchema = z
  .enum(["fast", "balanced", "deep"])
  .describe("Abstract model tier; mapped to model / reasoning effort per tool");

export const HOOK_RECIPES = [
  "guard-commands",
  "protect-paths",
  "format-on-edit",
  "verify-on-stop",
  "session-context",
] as const;

const CommandsSchema = z
  .object({
    install: z.string(),
    dev: z.string(),
    build: z.string(),
    test: z.string(),
    testFile: z.string().describe("Run tests for one file; use {file} as placeholder"),
    lint: z.string(),
    format: z.string(),
    formatFile: z.string().describe("Format one file; use {file} as placeholder"),
    typecheck: z.string(),
  })
  .partial();

const ProjectSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  type: z.enum([
    "web-app",
    "api",
    "cli",
    "library",
    "mobile",
    "desktop",
    "data",
    "ml",
    "monorepo",
    "other",
  ]),
  domain: z.string().optional(),
  glossary: z.array(z.object({ term: z.string(), meaning: z.string() })).default([]),
  structure: z
    .array(z.object({ path: z.string(), purpose: z.string() }))
    .default([])
    .describe("Repository map: important paths and what lives there"),
  notes: z
    .string()
    .optional()
    .describe("Project-specific guidance (markdown) placed verbatim in the instructions file"),
});

const StackSchema = z.object({
  languages: z.array(z.string()).min(1),
  frameworks: z.array(z.string()).default([]),
  packageManager: z.string().optional(),
  runtime: z.object({ node: z.string(), python: z.string() }).partial().default({}),
  commands: CommandsSchema.default({}),
});

const ConventionsSchema = z.object({
  git: z
    .object({
      commitStyle: z.enum(["conventional", "free"]).default("conventional"),
      branchPrefix: z.string().optional(),
      protectedBranches: z.array(z.string()).default(["main"]),
    })
    .default({ commitStyle: "conventional", protectedBranches: ["main"] }),
  testing: z
    .object({
      tdd: z.boolean().default(false),
      coverageTarget: z.number().min(0).max(100).optional(),
    })
    .default({ tdd: false }),
});

const CatalogRef = z.object({ catalog: Kebab });

const RuleSpec = z.union([
  CatalogRef,
  z.object({
    id: Kebab,
    title: z.string(),
    body: z.string(),
    paths: z.array(z.string()).optional().describe("Globs; rule applies only to matching files"),
  }),
]);

const SkillSpec = z.union([
  CatalogRef,
  z.object({
    name: Kebab,
    description: z.string().describe("When to use this skill (and when not)"),
    body: z.string(),
    invocation: z
      .enum(["auto", "manual"])
      .default("auto")
      .describe("auto: model may trigger it; manual: only as a slash command"),
    argumentHint: z.string().optional(),
  }),
]);

const AgentSpec = z.union([
  CatalogRef,
  z.object({
    name: Kebab,
    description: z.string(),
    capabilities: z.array(CapabilitySchema).default(["read"]),
    tier: TierSchema.default("balanced"),
    instructions: z.string(),
  }),
]);

const HookSpec = z.object({ recipe: z.enum(HOOK_RECIPES) });

const McpSpec = z.union([
  z.object({ preset: Kebab }),
  z.object({
    name: Kebab,
    transport: z.literal("stdio"),
    command: z.string(),
    args: z.array(z.string()).default([]),
    env: z.record(z.string(), z.string()).default({}),
  }),
  z.object({
    name: Kebab,
    transport: z.literal("http"),
    url: z.string().url(),
    bearerTokenEnv: z.string().optional().describe("Env var holding a bearer token"),
  }),
]);

const PermissionsSchema = z.object({
  autonomy: z
    .enum(["conservative", "balanced", "autonomous"])
    .default("balanced")
    .describe("conservative: ask before edits; balanced: auto-accept edits; autonomous: also allow git add/commit"),
  allowCommands: z.array(z.string()).default([]),
  denyCommands: z.array(z.string()).default([]),
  protectPaths: z
    .array(z.string())
    .default([".env", ".env.*", "**/secrets/**", "**/*.pem", "**/*.key"]),
});

const EnvironmentSchema = z.object({
  name: Kebab,
  platform: z.string().describe("e.g. vercel, aws-ecs, fly, k8s, docker-compose, app-store"),
  trigger: z.string().describe("How a deploy happens, e.g. 'merge to main', 'manual'"),
  command: z.string().optional(),
  url: z.string().optional(),
  requiresApproval: z.boolean().default(true),
  checks: z.array(z.string()).default([]).describe("Pre-deploy checklist items"),
});

const DeploySchema = z.object({
  environments: z.array(EnvironmentSchema).default([]),
  ci: z
    .object({ provider: z.enum(["github-actions", "none"]).default("none") })
    .default({ provider: "none" }),
});

export const HarnessSpecSchema = z.object({
  version: z.literal(1),
  targets: z.array(TargetSchema).min(1).default(["claude", "codex"]),
  project: ProjectSchema,
  stack: StackSchema,
  conventions: ConventionsSchema.default({
    git: { commitStyle: "conventional", protectedBranches: ["main"] },
    testing: { tdd: false },
  }),
  rules: z.array(RuleSpec).default([]),
  skills: z.array(SkillSpec).default([]),
  agents: z.array(AgentSpec).default([]),
  hooks: z.array(HookSpec).default([]),
  mcp: z.array(McpSpec).default([]),
  permissions: PermissionsSchema.default({
    autonomy: "balanced",
    allowCommands: [],
    denyCommands: [],
    protectPaths: [".env", ".env.*", "**/secrets/**", "**/*.pem", "**/*.key"],
  }),
  deploy: DeploySchema.default({ environments: [], ci: { provider: "none" } }),
});

export type HarnessSpec = z.output<typeof HarnessSpecSchema>;
export type HarnessSpecInput = z.input<typeof HarnessSpecSchema>;
export type Target = z.infer<typeof TargetSchema>;
export type Capability = z.infer<typeof CapabilitySchema>;
export type Tier = z.infer<typeof TierSchema>;
export type HookRecipe = (typeof HOOK_RECIPES)[number];
export type McpSpecT = z.infer<typeof McpSpec>;
export type Environment = z.infer<typeof EnvironmentSchema>;
