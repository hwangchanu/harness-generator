#!/usr/bin/env node
// harness-generator hook: SessionStart — injects git state and project notes as context.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8") || "{}") ?? {};
} catch {}

const cwd = input.cwd || process.cwd();
const git = (...args) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : "";
};

const out = ["## Session context (harness)"];
const branch = git("branch", "--show-current");
if (branch) out.push(`- Branch: \`${branch}\``);
const changes = git("status", "--short");
out.push(`- Uncommitted changes: ${changes ? changes.split("\n").length + " file(s)" : "none"}`);
const log = git("log", "--oneline", "-5");
if (log) out.push("- Recent commits:", ...log.split("\n").map((l) => `  - ${l}`));

// Claude imports notes.md via CLAUDE.md, so its hook passes --no-notes to avoid duplication.
const notesPath = join(here, "..", "notes.md");
if (!process.argv.includes("--no-notes") && existsSync(notesPath)) {
  const notes = readFileSync(notesPath, "utf8").trim();
  if (notes) out.push("", "## Project notes (.harness/notes.md)", notes.slice(0, 4000));
}
process.stdout.write(out.join("\n") + "\n");
process.exit(0);
