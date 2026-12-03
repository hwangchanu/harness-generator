import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import type { HarnessSpec } from "./spec/schema.js";

type Commands = HarnessSpec["stack"]["commands"];

export interface Detection {
  name: string;
  languages: string[];
  frameworks: string[];
  packageManager?: string;
  commands: Commands;
  projectType: HarnessSpec["project"]["type"];
  monorepo: boolean;
  topLevelDirs: string[];
  ci: string[];
  deployHints: string[];
  existingHarness: string[];
}

const read = (p: string) => {
  try {
    return readFileSync(p, "utf8");
  } catch {
    return "";
  }
};

const NODE_FRAMEWORKS: Record<string, string> = {
  next: "nextjs",
  react: "react",
  vue: "vue",
  svelte: "svelte",
  "@angular/core": "angular",
  express: "express",
  fastify: "fastify",
  "@nestjs/core": "nestjs",
  hono: "hono",
  vite: "vite",
  electron: "electron",
  "react-native": "react-native",
  expo: "expo",
  prisma: "prisma",
  "drizzle-orm": "drizzle",
  tailwindcss: "tailwind",
};
const PY_FRAMEWORKS = ["fastapi", "django", "flask", "torch", "pandas", "sqlalchemy", "pydantic"];
const FRONTEND = ["nextjs", "react", "vue", "svelte", "angular"];
const BACKEND = ["express", "fastify", "nestjs", "hono", "fastapi", "django", "flask"];

function detectNode(dir: string, d: Detection) {
  const pkgSrc = read(join(dir, "package.json"));
  if (!pkgSrc) return;
  let pkg: Record<string, any>;
  try {
    pkg = JSON.parse(pkgSrc);
  } catch {
    return;
  }
  if (typeof pkg.name === "string") d.name = pkg.name.replace(/^@[^/]+\//, "");
  const deps = { ...pkg.dependencies, ...pkg.devDependencies } as Record<string, string>;
  d.languages.push(existsSync(join(dir, "tsconfig.json")) || deps.typescript ? "typescript" : "javascript");
  for (const [dep, fw] of Object.entries(NODE_FRAMEWORKS)) if (deps[dep]) d.frameworks.push(fw);

  const pmField = typeof pkg.packageManager === "string" ? pkg.packageManager.split("@")[0] : undefined;
  const pm =
    pmField ??
    (existsSync(join(dir, "pnpm-lock.yaml"))
      ? "pnpm"
      : existsSync(join(dir, "yarn.lock"))
        ? "yarn"
        : existsSync(join(dir, "bun.lockb")) || existsSync(join(dir, "bun.lock"))
          ? "bun"
          : "npm");
  d.packageManager = pm;
  const run = (s: string) => (pm === "npm" ? (s === "test" ? "npm test" : `npm run ${s}`) : pm === "bun" ? `bun run ${s}` : `${pm} ${s}`);
  const exec = pm === "npm" ? "npx" : pm === "bun" ? "bunx" : pm === "pnpm" ? "pnpm exec" : "yarn";
  const scripts = (pkg.scripts ?? {}) as Record<string, string>;
  const pick = (...names: string[]) => names.find((n) => scripts[n]);

  d.commands.install = `${pm} install`;
  for (const [key, names] of [
    ["dev", ["dev", "start"]],
    ["build", ["build"]],
    ["test", ["test"]],
    ["lint", ["lint"]],
    ["typecheck", ["typecheck", "type-check", "tsc", "check-types"]],
    ["format", ["format", "fmt"]],
  ] as const) {
    const s = pick(...names);
    if (s && !(key === "test" && /no test specified/.test(scripts[s] ?? ""))) d.commands[key] = run(s);
  }
  if (!d.commands.typecheck && d.languages.includes("typescript")) d.commands.typecheck = `${exec} tsc --noEmit`;
  if (deps.vitest) d.commands.testFile = `${exec} vitest run {file}`;
  else if (deps.jest) d.commands.testFile = `${exec} jest {file}`;
  if (deps.prettier) d.commands.formatFile = `${exec} prettier --write {file}`;
  else if (deps["@biomejs/biome"]) d.commands.formatFile = `${exec} biome format --write {file}`;

  if (pkg.workspaces || existsSync(join(dir, "pnpm-workspace.yaml")) || existsSync(join(dir, "turbo.json")) || existsSync(join(dir, "nx.json"))) {
    d.monorepo = true;
  }
  if (pkg.bin) d.projectType = "cli";
}

function detectPython(dir: string, d: Detection) {
  const sources = ["pyproject.toml", "requirements.txt", "setup.py", "Pipfile"].map((f) => read(join(dir, f))).join("\n").toLowerCase();
  if (!sources.trim()) return;
  d.languages.push("python");
  for (const fw of PY_FRAMEWORKS) if (new RegExp(`\\b${fw}\\b`).test(sources)) d.frameworks.push(fw);
  const pm = existsSync(join(dir, "uv.lock")) ? "uv" : existsSync(join(dir, "poetry.lock")) ? "poetry" : "pip";
  d.packageManager ??= pm;
  const r = pm === "uv" ? "uv run " : pm === "poetry" ? "poetry run " : "";
  d.commands.install ??= pm === "uv" ? "uv sync" : pm === "poetry" ? "poetry install" : "pip install -r requirements.txt";
  if (/\bpytest\b/.test(sources)) {
    d.commands.test ??= `${r}pytest`;
    d.commands.testFile ??= `${r}pytest {file}`;
  }
  if (/\bruff\b/.test(sources)) {
    d.commands.lint ??= `${r}ruff check .`;
    d.commands.formatFile ??= `${r}ruff format {file}`;
  }
  if (/\bmypy\b/.test(sources)) d.commands.typecheck ??= `${r}mypy .`;
  else if (/\bpyright\b/.test(sources)) d.commands.typecheck ??= `${r}pyright`;
  if (sources.includes("torch") || sources.includes("scikit-learn")) d.projectType = "ml";
}

function detectOther(dir: string, d: Detection) {
  if (existsSync(join(dir, "go.mod"))) {
    d.languages.push("go");
    d.commands.test ??= "go test ./...";
    d.commands.build ??= "go build ./...";
    d.commands.lint ??= "go vet ./...";
    d.commands.formatFile ??= "gofmt -w {file}";
  }
  if (existsSync(join(dir, "Cargo.toml"))) {
    d.languages.push("rust");
    d.commands.test ??= "cargo test";
    d.commands.build ??= "cargo build";
    d.commands.lint ??= "cargo clippy -- -D warnings";
    d.commands.formatFile ??= "rustfmt {file}";
  }
}

export function detect(dirArg: string): Detection {
  const dir = resolve(dirArg);
  const d: Detection = {
    name: basename(dir),
    languages: [],
    frameworks: [],
    commands: {},
    projectType: "other",
    monorepo: false,
    topLevelDirs: [],
    ci: [],
    deployHints: [],
    existingHarness: [],
  };
  detectNode(dir, d);
  detectPython(dir, d);
  detectOther(dir, d);

  if (d.projectType === "other") {
    const fe = d.frameworks.some((f) => FRONTEND.includes(f));
    const be = d.frameworks.some((f) => BACKEND.includes(f));
    if (d.frameworks.includes("electron")) d.projectType = "desktop";
    else if (d.frameworks.includes("react-native") || d.frameworks.includes("expo")) d.projectType = "mobile";
    else if (fe) d.projectType = "web-app";
    else if (be) d.projectType = "api";
  }
  if (d.monorepo) d.projectType = "monorepo";

  try {
    d.topLevelDirs = readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith(".") && !["node_modules", "dist", "build", "target", "venv", "__pycache__"].includes(e.name))
      .map((e) => e.name)
      .sort();
  } catch {}

  const wf = join(dir, ".github", "workflows");
  if (existsSync(wf)) d.ci.push(...readdirSync(wf).map((f) => `github-actions:${f}`));
  if (existsSync(join(dir, ".gitlab-ci.yml"))) d.ci.push("gitlab-ci");

  for (const [file, hint] of [
    ["vercel.json", "vercel"],
    ["fly.toml", "fly"],
    ["netlify.toml", "netlify"],
    ["render.yaml", "render"],
    ["railway.json", "railway"],
    ["Dockerfile", "docker"],
    ["docker-compose.yml", "docker-compose"],
    ["compose.yaml", "docker-compose"],
    ["serverless.yml", "serverless"],
    ["app.yaml", "gcp-app-engine"],
    ["Procfile", "heroku"],
    ["k8s", "kubernetes"],
    ["helm", "kubernetes"],
  ] as const) {
    if (existsSync(join(dir, file)) && !d.deployHints.includes(hint)) d.deployHints.push(hint);
  }
  for (const f of ["CLAUDE.md", "AGENTS.md", ".claude", ".codex", ".agents", ".cursor", ".mcp.json", ".harness"]) {
    if (existsSync(join(dir, f))) d.existingHarness.push(f);
  }
  if (!d.languages.length) d.languages.push("unknown");
  return d;
}
