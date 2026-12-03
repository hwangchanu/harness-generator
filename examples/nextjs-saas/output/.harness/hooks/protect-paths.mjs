#!/usr/bin/env node
// harness-generator hook: PreToolUse(Read|Edit|Write) — keeps agents away from secret files.
// Patterns without "/" match the file name anywhere (gitignore-style); others match the repo-relative path.
import { readFileSync } from "node:fs";
import { dirname, join, relative, isAbsolute, basename } from "node:path";
import { fileURLToPath } from "node:url";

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

const target = input.tool_input?.file_path ?? input.tool_input?.path ?? input.tool_input?.notebook_path;
if (typeof target !== "string" || !target) process.exit(0);

const cwd = input.cwd || process.cwd();
const rel = (isAbsolute(target) ? relative(cwd, target) : target).replace(/\\/g, "/").replace(/^\.\//, "");
const name = basename(rel);

function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        i++;
        if (glob[i + 1] === "/") {
          i++;
          re += "(?:.*/)?";
        } else re += ".*";
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

const allowed = /\.(example|sample|template)$/;
for (const pattern of config.protectPaths ?? []) {
  const re = globToRegExp(pattern.replace(/^\.\//, ""));
  const hit = pattern.includes("/") ? re.test(rel) : re.test(name);
  if (hit && !allowed.test(name)) {
    process.stderr.write(
      `Blocked by harness protect-paths: "${rel}" matches protected pattern "${pattern}".\n` +
        "These files may contain secrets. Ask the user for the specific non-secret value you need.\n",
    );
    process.exit(2);
  }
}
process.exit(0);
