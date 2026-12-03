import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse as parseToml } from "smol-toml";
import { parse as parseYaml } from "yaml";
import { afterEach, describe, expect, it } from "vitest";
import { detect } from "../src/detect.js";
import { starterSpec } from "../src/init.js";
import { PlanError, plan } from "../src/plan.js";
import { claudePath } from "../src/render/claude.js";
import { render } from "../src/render/index.js";
import { SpecError, loadSpec, parseSpec } from "../src/spec/load.js";
import { apply } from "../src/write.js";

const EXAMPLE = join(import.meta.dirname, "..", "examples", "nextjs-saas", "spec.yaml");
const MINIMAL = `
version: 1
project: { name: Tiny, description: A tiny lib, type: library }
stack: { languages: [typescript], commands: { test: npm test } }
`;

const tmp: string[] = [];
const tempDir = () => {
  const d = mkdtempSync(join(tmpdir(), "harnessgen-"));
  tmp.push(d);
  return d;
};
afterEach(() => tmp.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

describe("spec", () => {
  it("accepts the example spec and fills defaults", () => {
    const spec = loadSpec(EXAMPLE);
    expect(spec.targets).toEqual(["claude", "codex"]);
    expect(parseSpec(MINIMAL).permissions.protectPaths).toContain(".env");
  });

  it("reports precise paths for invalid specs", () => {
    const bad = MINIMAL.replace("library", "spaceship") + "\nskills: [{ name: Bad Name, description: x, body: y }]";
    try {
      parseSpec(bad);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(SpecError);
      const issues = (e as SpecError).issues.join("\n");
      expect(issues).toContain("project.type");
      expect(issues).toContain("skills.0");
    }
  });
});

describe("plan", () => {
  it("rejects unknown catalog ids with the available list", () => {
    expect(() => plan(parseSpec(MINIMAL + "rules: [{ catalog: nope }]"))).toThrow(PlanError);
  });

  it("adds deployment rule and deploy skill when environments exist", () => {
    const ir = plan(
      parseSpec(MINIMAL + "deploy: { environments: [{ name: prod, platform: fly, trigger: manual }] }"),
    );
    expect(ir.rules.map((r) => r.id)).toContain("deployment");
    expect(ir.skills.map((s) => s.name)).toContain("deploy");
  });

  it("skips hooks that cannot work and says why", () => {
    const ir = plan(parseSpec(MINIMAL + "hooks: [{ recipe: format-on-edit }, { recipe: guard-commands }]"));
    expect(ir.hooks.map((h) => h.recipe)).toEqual(["guard-commands"]);
    expect(ir.warnings.join()).toMatch(/format-on-edit.*formatFile/);
  });

  it("rejects duplicate skill names", () => {
    const dup = MINIMAL + "skills: [{ catalog: commit }, { name: commit, description: d, body: b }]";
    expect(() => plan(parseSpec(dup))).toThrow(/duplicate skill "commit"/);
  });
});

describe("render", () => {
  const out = render(plan(loadSpec(EXAMPLE)));

  it("is deterministic", () => {
    const again = render(plan(loadSpec(EXAMPLE)));
    expect([...again.files]).toEqual([...out.files]);
  });

  it("emits both targets from one spec", () => {
    for (const p of [
      "CLAUDE.md",
      "AGENTS.md",
      ".claude/settings.json",
      ".claude/rules/multi-tenancy.md",
      ".claude/skills/add-migration/SKILL.md",
      ".claude/agents/code-reviewer.md",
      ".agents/skills/add-migration/SKILL.md",
      ".codex/agents/code-reviewer.toml",
      ".codex/config.toml",
      ".codex/hooks.json",
      ".codex/rules/harness.rules",
      ".mcp.json",
      ".github/workflows/harness-ci.yml",
      ".harness/hooks/guard-commands.mjs",
    ]) {
      expect(out.files.has(p), p).toBe(true);
    }
  });

  it("produces parseable config files", () => {
    for (const [p, c] of out.files) {
      if (p.endsWith(".json")) expect(() => JSON.parse(c), p).not.toThrow();
      if (p.endsWith(".toml")) expect(() => parseToml(c), p).not.toThrow();
      if (p.endsWith(".yml") || p.endsWith(".yaml")) expect(() => parseYaml(c), p).not.toThrow();
    }
  });

  it("maps manual skills to each tool's invocation control", () => {
    expect(out.files.get(".claude/skills/commit/SKILL.md")).toContain("disable-model-invocation: true");
    expect(out.files.get(".agents/skills/commit/agents/openai.yaml")).toContain("allow_implicit_invocation: false");
    expect(out.files.has(".agents/skills/tdd/agents/openai.yaml")).toBe(false);
  });

  it("inlines path-scoped rules for Codex and points to them for Claude", () => {
    expect(out.files.get("AGENTS.md")).toContain("withOrg(session)");
    expect(out.files.get("CLAUDE.md")).not.toContain("withOrg(session)");
    expect(out.files.get(".claude/rules/multi-tenancy.md")).toMatch(/^---\npaths:\n {2}- src\/server/);
  });

  it("translates abstract capabilities and tiers", () => {
    expect(out.files.get(".claude/agents/planner.md")).toContain("tools: Read, Glob, Grep\nmodel: opus");
    const toml = parseToml(out.files.get(".codex/agents/planner.toml")!);
    expect(toml.model_reasoning_effort).toBe("high");
    expect(String(toml.developer_instructions)).toMatch(/^You are read-only/);
  });

  it("denies protected paths and destructive commands", () => {
    const settings = JSON.parse(out.files.get(".claude/settings.json")!);
    expect(settings.permissions.deny).toContain("Read(./**/.env)");
    expect(settings.permissions.deny).toContain("Bash(prisma migrate reset *)");
    expect(settings.permissions.ask).toContain("Bash(pnpm install)");
    expect(out.files.get(".codex/rules/harness.rules")).toContain(
      'prefix_rule(pattern = ["git", "push", "--force"], decision = "forbidden"',
    );
  });

  it("converts gitignore-style patterns to Claude permission paths", () => {
    expect(claudePath(".env")).toBe("./**/.env");
    expect(claudePath("**/secrets/**")).toBe("./**/secrets/**");
    expect(claudePath("config/prod.json")).toBe("./config/prod.json");
  });
});

describe("write (manifest-guarded)", () => {
  const spec = () => loadSpec(EXAMPLE);
  const opts = { generator: "test" };

  it("creates, then reports unchanged on re-run", () => {
    const dir = tempDir();
    const first = apply(dir, render(plan(spec())), opts);
    expect(first.every((c) => ["create", "seed", "patch"].includes(c.action))).toBe(true);
    const second = apply(dir, render(plan(spec())), opts);
    expect(second.every((c) => c.action === "unchanged")).toBe(true);
  });

  it("appends missing .gitignore entries without touching existing lines", () => {
    const dir = tempDir();
    writeFileSync(join(dir, ".gitignore"), "node_modules/\n*.harness-new");
    apply(dir, render(plan(spec())), opts);
    const gi = readFileSync(join(dir, ".gitignore"), "utf8");
    expect(gi.startsWith("node_modules/\n*.harness-new\n")).toBe(true);
    expect(gi.match(/\*\.harness-new/g)).toHaveLength(1);
    expect(gi).toContain(".harness/state/");
  });

  it("never clobbers a hand-edited file", () => {
    const dir = tempDir();
    apply(dir, render(plan(spec())), opts);
    writeFileSync(join(dir, "CLAUDE.md"), "my own notes\n");
    const s = spec();
    s.project.description = "Changed description.";
    const changes = apply(dir, render(plan(s)), opts);
    expect(changes.find((c) => c.path === "CLAUDE.md")?.action).toBe("conflict");
    expect(readFileSync(join(dir, "CLAUDE.md"), "utf8")).toBe("my own notes\n");
    expect(readFileSync(join(dir, "CLAUDE.md.harness-new"), "utf8")).toContain("Changed description.");
    expect(changes.find((c) => c.path === "AGENTS.md")?.action).toBe("update");
  });

  it("removes files the spec no longer produces, unless edited", () => {
    const dir = tempDir();
    apply(dir, render(plan(spec())), opts);
    writeFileSync(join(dir, ".claude/agents/planner.md"), "edited");
    const s = spec();
    s.agents = s.agents.filter((a) => !("catalog" in a) || !["planner", "test-writer"].includes(a.catalog));
    const changes = apply(dir, render(plan(s)), opts);
    expect(changes.find((c) => c.path === ".claude/agents/test-writer.md")?.action).toBe("remove");
    expect(existsSync(join(dir, ".claude/agents/test-writer.md"))).toBe(false);
    expect(changes.find((c) => c.path === ".claude/agents/planner.md")?.action).toBe("orphan");
  });

  it("dry-run writes nothing", () => {
    const dir = tempDir();
    apply(dir, render(plan(spec())), { ...opts, dryRun: true });
    expect(existsSync(join(dir, "CLAUDE.md"))).toBe(false);
  });
});

describe("detect + init", () => {
  it("detects a pnpm Next.js project and drafts a valid spec", () => {
    const dir = tempDir();
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({
        name: "@acme/shop",
        scripts: { dev: "next dev", build: "next build", test: "vitest", lint: "eslint ." },
        dependencies: { next: "15", react: "19" },
        devDependencies: { typescript: "5", vitest: "3", prettier: "3" },
      }),
    );
    writeFileSync(join(dir, "pnpm-lock.yaml"), "");
    writeFileSync(join(dir, "vercel.json"), "{}");
    const d = detect(dir);
    expect(d).toMatchObject({
      name: "shop",
      languages: ["typescript"],
      packageManager: "pnpm",
      projectType: "web-app",
      deployHints: ["vercel"],
    });
    expect(d.commands).toMatchObject({
      test: "pnpm test",
      typecheck: "pnpm exec tsc --noEmit",
      formatFile: "pnpm exec prettier --write {file}",
    });
    const spec = parseSpec(starterSpec(d));
    const ir = plan(spec);
    expect(ir.rules.map((r) => r.id)).toEqual(expect.arrayContaining(["core-workflow", "typescript", "react"]));
    expect(ir.hooks.map((h) => h.recipe)).toContain("format-on-edit");
  });

  it("detects a uv Python project", () => {
    const dir = tempDir();
    writeFileSync(join(dir, "pyproject.toml"), '[project]\ndependencies=["fastapi"]\n[dependency-groups]\ndev=["pytest","ruff","mypy"]\n');
    writeFileSync(join(dir, "uv.lock"), "");
    const d = detect(dir);
    expect(d.projectType).toBe("api");
    expect(d.commands).toMatchObject({ test: "uv run pytest", lint: "uv run ruff check .", typecheck: "uv run mypy ." });
  });
});
