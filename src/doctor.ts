import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parse as parseToml } from "smol-toml";
import { plan } from "./plan.js";
import { render } from "./render/index.js";
import { AGENTS_MD_LIMIT } from "./render/codex.js";
import { loadSpec } from "./spec/load.js";
import { GITIGNORE_ENTRIES, readManifest, sha } from "./write.js";

export interface Finding {
  level: "ok" | "warn" | "error";
  message: string;
}

function walk(dir: string, root: string, out: string[] = [], depth = 0): string[] {
  if (depth > 6) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".git") continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, root, out, depth + 1);
    else if (e.name.endsWith(".harness-new")) out.push(relative(root, p).replace(/\\/g, "/"));
  }
  return out;
}

export function doctor(dir: string, specPath: string): Finding[] {
  const f: Finding[] = [];
  const ok = (message: string) => f.push({ level: "ok", message });
  const warn = (message: string) => f.push({ level: "warn", message });
  const error = (message: string) => f.push({ level: "error", message });

  if (!existsSync(specPath)) {
    error(`No spec at ${specPath}. Run \`harnessgen init\` or the /harness:new interview.`);
    return f;
  }
  let expected;
  try {
    expected = render(plan(loadSpec(specPath)));
    ok("spec is valid");
  } catch (e) {
    error((e as Error).message);
    return f;
  }

  const manifest = readManifest(dir);
  if (!manifest) {
    warn("no .harness/manifest.json — harness has not been generated yet (`harnessgen generate`)");
    return f;
  }

  let stale = 0;
  for (const [rel, content] of expected.files) {
    if (manifest.files[rel] !== sha(content)) stale++;
  }
  if (stale) warn(`${stale} file(s) differ from what the current spec produces — run \`harnessgen generate\``);
  else ok("generated files match the spec");

  for (const [rel, hash] of Object.entries(manifest.files)) {
    const abs = join(dir, rel);
    if (!existsSync(abs)) warn(`managed file missing: ${rel}`);
    else if (sha(readFileSync(abs, "utf8")) !== hash) warn(`managed file edited by hand: ${rel} (move the change into the spec, or it will conflict)`);
  }

  for (const rel of [".claude/settings.json", ".mcp.json", ".codex/hooks.json", ".harness/hooks/config.json"]) {
    const abs = join(dir, rel);
    if (!existsSync(abs)) continue;
    try {
      JSON.parse(readFileSync(abs, "utf8"));
    } catch (e) {
      error(`${rel} is not valid JSON: ${(e as Error).message}`);
    }
  }
  const tomlFiles = [".codex/config.toml"];
  const agentsDir = join(dir, ".codex/agents");
  if (existsSync(agentsDir)) tomlFiles.push(...readdirSync(agentsDir).map((n) => `.codex/agents/${n}`));
  for (const rel of tomlFiles) {
    const abs = join(dir, rel);
    if (!existsSync(abs)) continue;
    try {
      parseToml(readFileSync(abs, "utf8"));
    } catch (e) {
      error(`${rel} is not valid TOML: ${(e as Error).message}`);
    }
  }

  const agentsMd = join(dir, "AGENTS.md");
  if (existsSync(agentsMd)) {
    const size = Buffer.byteLength(readFileSync(agentsMd, "utf8"));
    if (size > AGENTS_MD_LIMIT) warn(`AGENTS.md is ${size} bytes (> ${AGENTS_MD_LIMIT}); Codex will truncate it`);
  }

  // Smoke-test the command guard: it must block a force push and allow `git status`.
  const guard = join(dir, ".harness/hooks/guard-commands.mjs");
  if (existsSync(guard)) {
    const run = (command: string) =>
      spawnSync(process.execPath, [guard], { input: JSON.stringify({ tool_input: { command } }), encoding: "utf8" }).status;
    if (run("git push --force origin main") === 2 && run("git status") === 0) ok("guard-commands hook blocks force push and allows safe commands");
    else error("guard-commands hook did not behave as expected (force push should exit 2, git status exit 0)");
  }

  const gitignore = existsSync(join(dir, ".gitignore")) ? readFileSync(join(dir, ".gitignore"), "utf8") : "";
  for (const entry of GITIGNORE_ENTRIES) {
    if (!gitignore.split(/\r?\n/).includes(entry)) warn(`.gitignore should include \`${entry}\` (re-run generate to add it)`);
  }

  const leftovers = walk(dir, dir);
  if (leftovers.length) warn(`unresolved conflicts (merge then delete): ${leftovers.join(", ")}`);

  return f;
}
