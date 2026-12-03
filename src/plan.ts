import { AGENTS } from "./catalog/agents.js";
import { makeCtx, type CatalogEntry, type Ctx } from "./catalog/context.js";
import { HOOK_RECIPES_DEF, buildHook } from "./catalog/hooks.js";
import { MCP_PRESETS } from "./catalog/mcp.js";
import { RULES } from "./catalog/rules.js";
import { SKILLS } from "./catalog/skills.js";
import type { AgentIR, HarnessIR, HookIR, McpIR, RuleIR, SkillIR } from "./ir.js";
import type { HarnessSpec } from "./spec/schema.js";

export class PlanError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Cannot plan harness:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  }
}

function resolve<T>(
  kind: string,
  entries: CatalogEntry<T>[],
  items: ({ catalog: string } | T)[],
  ctx: Ctx,
  problems: string[],
): T[] {
  const out: T[] = [];
  for (const item of items) {
    if (item && typeof item === "object" && "catalog" in item) {
      const entry = entries.find((e) => e.id === item.catalog);
      if (!entry) {
        problems.push(
          `${kind} catalog entry "${item.catalog}" does not exist (available: ${entries.map((e) => e.id).join(", ")})`,
        );
        continue;
      }
      out.push(entry.build(ctx));
    } else {
      out.push(item as T);
    }
  }
  return out;
}

function ensure<T>(list: T[], key: (t: T) => string, id: string, entries: CatalogEntry<T>[], ctx: Ctx) {
  if (!list.some((x) => key(x) === id)) {
    const entry = entries.find((e) => e.id === id);
    if (entry) list.push(entry.build(ctx));
  }
}

function checkUnique(kind: string, names: string[], problems: string[]) {
  const seen = new Set<string>();
  for (const n of names) {
    if (seen.has(n)) problems.push(`duplicate ${kind} "${n}"`);
    seen.add(n);
  }
}

/** Splits "a && b; c | d" into simple commands for permission rules. */
export function simpleCommands(cmd: string): string[] {
  return cmd
    .replace(/\{file\}/g, "")
    .split(/&&|\|\||;|\|/)
    .map((c) => c.trim().replace(/\s+/g, " "))
    .filter(Boolean);
}

export function plan(spec: HarnessSpec): HarnessIR {
  const ctx = makeCtx(spec);
  const problems: string[] = [];
  const warnings: string[] = [];

  const rules = resolve<RuleIR>("rule", RULES, spec.rules, ctx, problems);
  const skills = resolve<SkillIR>(
    "skill",
    SKILLS,
    spec.skills.map((s) => ("catalog" in s ? s : { ...s, invocation: s.invocation ?? "auto" })),
    ctx,
    problems,
  );
  const agents = resolve<AgentIR>("agent", AGENTS, spec.agents, ctx, problems);

  // Deployment environments are data; make sure they surface in the harness.
  if (spec.deploy.environments.length) {
    ensure(rules, (r) => r.id, "deployment", RULES, ctx);
    ensure(skills, (s) => s.name, "deploy", SKILLS, ctx);
  }
  if (skills.some((s) => s.name === "code-review") && !agents.some((a) => a.name === "code-reviewer")) {
    warnings.push('skill "code-review" works best with the "code-reviewer" agent; consider adding it');
  }

  const hooks: HookIR[] = [];
  for (const { recipe } of spec.hooks) {
    const reason = HOOK_RECIPES_DEF[recipe].unavailable?.(ctx);
    if (reason) {
      warnings.push(`hook "${recipe}" skipped: ${reason}`);
      continue;
    }
    if (!hooks.some((h) => h.recipe === recipe)) hooks.push(buildHook(recipe));
  }

  const mcp: McpIR[] = [];
  for (const m of spec.mcp) {
    if ("preset" in m) {
      const preset = MCP_PRESETS[m.preset];
      if (!preset) {
        problems.push(`MCP preset "${m.preset}" does not exist (available: ${Object.keys(MCP_PRESETS).join(", ")})`);
        continue;
      }
      mcp.push({ name: m.preset, ...preset.server });
    } else {
      mcp.push({ ...m });
    }
  }
  if (mcp.length > 5) warnings.push(`${mcp.length} MCP servers configured; each adds tool definitions to context`);

  checkUnique("rule", rules.map((r) => r.id), problems);
  checkUnique("skill", skills.map((s) => s.name), problems);
  checkUnique("agent", agents.map((a) => a.name), problems);
  checkUnique("MCP server", mcp.map((m) => m.name), problems);
  if (problems.length) throw new PlanError(problems);

  const c = spec.stack.commands;
  const allowCommands = [
    ...new Set(
      [c.test, c.testFile, c.lint, c.typecheck, c.build, c.format, c.formatFile, ...spec.permissions.allowCommands]
        .filter((x): x is string => !!x)
        .flatMap(simpleCommands),
    ),
  ];

  return {
    spec,
    rules,
    skills,
    agents,
    hooks,
    hookConfig: {
      protectedBranches: spec.conventions.git.protectedBranches,
      protectPaths: spec.permissions.protectPaths,
      denyCommands: spec.permissions.denyCommands,
      verifyCommand: ctx.verifyCommand,
      formatFileCommand: c.formatFile,
    },
    mcp,
    permissions: {
      autonomy: spec.permissions.autonomy,
      allowCommands,
      denyCommands: spec.permissions.denyCommands,
      protectPaths: spec.permissions.protectPaths,
    },
    warnings,
  };
}
