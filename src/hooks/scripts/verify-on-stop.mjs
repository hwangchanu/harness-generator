#!/usr/bin/env node
// harness-generator hook: Stop — runs the project's verify command when the tree has changes.
// On failure, exit 2 sends the error tail back to the agent so it keeps working.
// A per-session counter stops after 3 consecutive failures to avoid infinite loops.
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const MAX_ATTEMPTS = 3;
const here = dirname(fileURLToPath(import.meta.url));
const readJson = (src) => {
  try {
    return JSON.parse(src) ?? {};
  } catch {
    return {};
  }
};
const config = (() => {
  try {
    return readJson(readFileSync(join(here, "config.json"), "utf8"));
  } catch {
    return {};
  }
})();
const input = readJson(readFileSync(0, "utf8") || "{}");

if (input.stop_hook_active || !config.verifyCommand) process.exit(0);

const cwd = input.cwd || process.cwd();
const status = spawnSync("git", ["status", "--porcelain"], { cwd, encoding: "utf8" });
if (status.status !== 0 || !status.stdout.trim()) process.exit(0);

const stateDir = join(here, "..", "state");
const key = String(input.session_id || "default").replace(/[^\w-]/g, "_");
const stateFile = join(stateDir, `verify-${key}.json`);
const attempts = existsSync(stateFile) ? (readJson(readFileSync(stateFile, "utf8")).attempts ?? 0) : 0;

const run = spawnSync(config.verifyCommand, {
  cwd,
  shell: true,
  encoding: "utf8",
  timeout: (config.verifyTimeoutSec ?? 300) * 1000,
});

if (run.status === 0) {
  rmSync(stateFile, { force: true });
  process.exit(0);
}
if (attempts >= MAX_ATTEMPTS) {
  rmSync(stateFile, { force: true });
  process.exit(0);
}
mkdirSync(stateDir, { recursive: true });
writeFileSync(stateFile, JSON.stringify({ attempts: attempts + 1 }));

const tail = `${run.stdout ?? ""}${run.stderr ?? ""}`.trim().split("\n").slice(-40).join("\n");
process.stderr.write(
  `Verification failed: \`${config.verifyCommand}\` (attempt ${attempts + 1}/${MAX_ATTEMPTS}).\n` +
    "Fix the failures below before finishing, or tell the user exactly why they cannot be fixed.\n\n" +
    tail +
    "\n",
);
process.exit(2);
