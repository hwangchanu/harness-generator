#!/usr/bin/env node
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import pkg from "../package.json" with { type: "json" };
import { AGENTS } from "./catalog/agents.js";
import { HOOK_RECIPES_DEF } from "./catalog/hooks.js";
import { MCP_PRESETS } from "./catalog/mcp.js";
import { RULES } from "./catalog/rules.js";
import { SKILLS } from "./catalog/skills.js";
import { detect } from "./detect.js";
import { doctor } from "./doctor.js";
import { starterSpec } from "./init.js";
import { PlanError, plan } from "./plan.js";
import { render } from "./render/index.js";
import { SpecError, loadSpec, specJsonSchema } from "./spec/load.js";
import { apply, type Change } from "./write.js";

const GENERATOR = `harness-gen@${pkg.version}`;

const HELP = `harnessgen ${pkg.version} — project-specific AI coding harness generator

Usage: harnessgen <command> [options]

Commands:
  detect                 Print detected project facts as JSON
  init                   Write a starter .harness/spec.yaml from detection
  catalog                List reusable rules, skills, agents, hooks, MCP presets
  schema                 Print the harness-spec JSON Schema
  validate               Validate the spec
  generate               Write harness files (Claude Code + Codex) from the spec
  doctor                 Check the generated harness for drift and problems

Options:
  --dir <path>           Project directory (default: .)
  --spec <path>          Spec file (default: <dir>/.harness/spec.yaml)
  --dry-run              generate: show changes without writing
  --force                generate: overwrite hand-edited files; init: replace spec
  --json                 Machine-readable output
  -h, --help             Show help
`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    dir: { type: "string", default: "." },
    spec: { type: "string" },
    "dry-run": { type: "boolean", default: false },
    force: { type: "boolean", default: false },
    json: { type: "boolean", default: false },
    help: { type: "boolean", short: "h", default: false },
    version: { type: "boolean", short: "v", default: false },
  },
});

const dir = resolve(values.dir!);
const specPath = resolve(values.spec ?? join(dir, ".harness", "spec.yaml"));
const out = (v: unknown) => process.stdout.write(typeof v === "string" ? v : JSON.stringify(v, null, 2) + "\n");

const SYMBOL: Record<Change["action"], string> = {
  create: "+",
  update: "~",
  overwrite: "!",
  unchanged: "=",
  conflict: "?",
  remove: "-",
  orphan: "·",
  seed: "+",
  patch: "~",
};

function main(): number {
  const cmd = positionals[0];
  if (values.version) return out(`${pkg.version}\n`), 0;
  if (!cmd || values.help) return out(HELP), 0;

  switch (cmd) {
    case "detect":
      out(detect(dir));
      return 0;

    case "init": {
      if (existsSync(specPath) && !values.force) {
        console.error(`${specPath} already exists (use --force to replace it).`);
        return 1;
      }
      mkdirSync(join(specPath, ".."), { recursive: true });
      writeFileSync(specPath, starterSpec(detect(dir)));
      out(values.json ? { spec: specPath } : `Wrote starter spec: ${specPath}\n`);
      return 0;
    }

    case "catalog": {
      const data = {
        rules: RULES.map((e) => ({ id: e.id, summary: e.summary })),
        skills: SKILLS.map((e) => ({ id: e.id, summary: e.summary })),
        agents: AGENTS.map((e) => ({ id: e.id, summary: e.summary })),
        hooks: Object.entries(HOOK_RECIPES_DEF).map(([id, d]) => ({ id, summary: d.summary })),
        mcp: Object.entries(MCP_PRESETS).map(([id, d]) => ({ id, summary: d.summary })),
      };
      if (values.json) return out(data), 0;
      for (const [kind, items] of Object.entries(data)) {
        out(`\n${kind}\n`);
        for (const i of items) out(`  ${i.id.padEnd(20)} ${i.summary}\n`);
      }
      return 0;
    }

    case "schema":
      out(specJsonSchema());
      return 0;

    case "validate": {
      const ir = plan(loadSpec(specPath));
      const warnings = render(ir).warnings;
      if (values.json) return out({ valid: true, warnings }), 0;
      out(`✓ ${specPath} is valid\n`);
      for (const w of warnings) out(`  ⚠ ${w}\n`);
      return 0;
    }

    case "generate": {
      const result = render(plan(loadSpec(specPath)));
      const changes = apply(dir, result, { dryRun: values["dry-run"], force: values.force, generator: GENERATOR });
      if (values.json) return out({ dryRun: values["dry-run"], changes, warnings: result.warnings }), 0;
      out(values["dry-run"] ? "Dry run — nothing written.\n" : "");
      for (const c of changes) if (c.action !== "unchanged") out(`  ${SYMBOL[c.action]} ${c.action.padEnd(9)} ${c.path}\n`);
      const n = (a: Change["action"]) => changes.filter((c) => c.action === a).length;
      out(`\n${n("create") + n("seed")} created, ${n("update") + n("overwrite")} updated, ${n("unchanged")} unchanged, ${n("remove")} removed, ${n("conflict")} conflicts\n`);
      if (n("conflict")) out("Conflicts: your edited files were kept; the new version is next to them as *.harness-new.\n");
      for (const w of result.warnings) out(`  ⚠ ${w}\n`);
      return n("conflict") ? 3 : 0;
    }

    case "doctor": {
      const findings = doctor(dir, specPath);
      if (values.json) out(findings);
      else for (const f of findings) out(`  ${f.level === "ok" ? "✓" : f.level === "warn" ? "⚠" : "✗"} ${f.message}\n`);
      return findings.some((f) => f.level === "error") ? 1 : 0;
    }

    default:
      console.error(`Unknown command "${cmd}".\n\n${HELP}`);
      return 1;
  }
}

try {
  process.exitCode = main();
} catch (e) {
  if (e instanceof SpecError || e instanceof PlanError) {
    if (values.json) out({ valid: false, errors: e instanceof SpecError ? e.issues : e.problems });
    else console.error(e.message);
    process.exitCode = 2;
  } else throw e;
}
