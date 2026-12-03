#!/usr/bin/env node
// harness-generator hook: PostToolUse(Edit|Write) — formats the edited file. Never blocks.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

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

const template = config.formatFileCommand;
const file = input.tool_input?.file_path ?? input.tool_input?.path;
if (!template || typeof file !== "string") process.exit(0);

const cwd = input.cwd || process.cwd();
if (!existsSync(resolve(cwd, file))) process.exit(0);

const quoted = `"${file.replace(/"/g, '\\"')}"`;
spawnSync(template.replaceAll("{file}", quoted), { cwd, shell: true, stdio: "ignore", timeout: 60_000 });
process.exit(0);
