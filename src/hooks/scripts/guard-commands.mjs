#!/usr/bin/env node
// harness-generator hook: PreToolUse(Bash) — blocks destructive shell commands.
// Exit code 2 blocks the tool call; stderr is shown to the agent as the reason.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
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

const raw = input.tool_input?.command ?? input.tool_input?.cmd;
const command = Array.isArray(raw) ? raw.join(" ") : typeof raw === "string" ? raw : "";
if (!command) process.exit(0);

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const branches = (config.protectedBranches ?? ["main"]).map(esc).join("|");

const checks = [
  [/\brm\s+-[a-zA-Z]*[rR][a-zA-Z]*\s+(\/|~|\$HOME|\*|\.)\/?\*?(\s|$)/, "recursive delete of root, home, or a whole directory"],
  [/\bgit\s+push\b(?=.*\s(--force|-f)(\s|$))/, "force push (only the user may decide to rewrite remote history)"],
  [new RegExp(`\\bgit\\s+push\\b[^|;&]*\\s(HEAD:)?(${branches})(\\s|$)`), "direct push to a protected branch"],
  [/\bgit\s+reset\s+--hard\b/, "git reset --hard discards uncommitted work"],
  [/\bgit\s+clean\s+-[a-zA-Z]*f/, "git clean -f deletes untracked files"],
  [/\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z|da)?sh\b/, "piping a remote script into a shell"],
  [/\bdrop\s+(database|schema|table)\b/i, "destructive SQL"],
  [/\bchmod\s+(-R\s+)?777\b/, "world-writable permissions"],
  [/\b(cat|less|more|head|tail|type|bat)\s+[^|;&]*\.env(\.(?!example\b|sample\b|template\b)\w+)?(\s|$)/, "printing an env file (secrets)"],
];
for (const deny of config.denyCommands ?? []) {
  checks.push([new RegExp(`(^|[\\s;&|(])${esc(deny)}(\\s|$)`), `denied by project policy (${deny})`]);
}

for (const [re, why] of checks) {
  if (re.test(command)) {
    process.stderr.write(
      `Blocked by harness guard-commands: ${why}.\nCommand: ${command}\n` +
        "If this is truly intended, explain why and ask the user to run it themselves.\n",
    );
    process.exit(2);
  }
}
process.exit(0);
