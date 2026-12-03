import { stringify as toml } from "smol-toml";
import type { Capability, Tier } from "../spec/schema.js";
import type { FileMap, HarnessIR } from "../ir.js";
import { GENERATED_NOTE, frontmatter, instructionsDoc, json } from "./common.js";
import { simpleCommands } from "../plan.js";

/** Codex stops reading AGENTS.md chains past project_doc_max_bytes (default 32 KiB). */
export const AGENTS_MD_LIMIT = 32 * 1024;

const EFFORT: Record<Tier, string> = { fast: "low", balanced: "medium", deep: "high" };

// Codex subagents cannot restrict tools or sandbox; state the intended limits instead.
function capabilityNote(caps: Capability[]): string {
  if (!caps.includes("edit") && !caps.includes("bash")) return "You are read-only: never modify files or run commands that change state.";
  if (!caps.includes("edit")) return "Do not modify files. You may run read-only commands.";
  return "";
}

const APPROVAL = {
  conservative: { approval_policy: "on-request", sandbox_mode: "read-only" },
  balanced: { approval_policy: "on-request", sandbox_mode: "workspace-write" },
  autonomous: { approval_policy: "never", sandbox_mode: "workspace-write" },
} as const;

const starlark = (s: string) => JSON.stringify(s);

function rule(cmd: string, decision: "allow" | "prompt" | "forbidden", why: string): string {
  const pattern = cmd.split(" ").map(starlark).join(", ");
  return `prefix_rule(pattern = [${pattern}], decision = ${starlark(decision)}, justification = ${starlark(why)})`;
}

function rulesFile(ir: HarnessIR): string {
  const lines = [`# ${GENERATED_NOTE}`, "# Experimental Codex feature: loaded only for trusted projects.", ""];
  for (const c of ["git status", "git diff", "git log", "git show"]) lines.push(rule(c, "allow", "read-only git"));
  for (const c of ir.permissions.allowCommands) lines.push(rule(c, "allow", "project command"));
  lines.push(rule("git push", "prompt", "pushing is outward-facing; confirm with the user"));
  const install = ir.spec.stack.commands.install;
  if (install && ir.permissions.autonomy !== "autonomous") {
    for (const c of simpleCommands(install)) lines.push(rule(c, "prompt", "changes dependencies"));
  }
  for (const c of ["git push --force", "git push -f", "git reset --hard"]) lines.push(rule(c, "forbidden", "destroys history or work"));
  for (const c of ir.permissions.denyCommands) {
    for (const s of simpleCommands(c)) lines.push(rule(s, "forbidden", "denied by project policy"));
  }
  return lines.join("\n") + "\n";
}

function hooksFile(ir: HarnessIR): string | undefined {
  const out: Record<string, unknown[]> = {};
  for (const h of ir.hooks) {
    const matcher = h.matcher.codex;
    if (matcher === undefined) continue;
    (out[h.event] ??= []).push({
      ...(matcher ? { matcher } : {}),
      hooks: [
        {
          type: "command",
          // Resolve from the git root so hooks work when Codex starts in a subdirectory.
          // "$(...)" works in both POSIX shells and PowerShell.
          command: `node "$(git rev-parse --show-toplevel)/.harness/hooks/${h.recipe}.mjs"`,
          timeout: h.timeoutSec,
          statusMessage: h.statusMessage,
        },
      ],
    });
  }
  return Object.keys(out).length ? json({ hooks: out }) : undefined;
}

export function renderCodex(ir: HarnessIR): { files: FileMap; warnings: string[] } {
  const files: FileMap = new Map();
  const warnings: string[] = [];

  const agentsMd = instructionsDoc(ir, "codex");
  const size = Buffer.byteLength(agentsMd, "utf8");
  if (size > AGENTS_MD_LIMIT) {
    warnings.push(`AGENTS.md is ${size} bytes; Codex truncates past ${AGENTS_MD_LIMIT}. Trim rules/notes or raise project_doc_max_bytes.`);
  }
  files.set("AGENTS.md", agentsMd);

  for (const s of ir.skills) {
    files.set(`.agents/skills/${s.name}/SKILL.md`, frontmatter({ name: s.name, description: s.description }, s.body));
    if (s.invocation === "manual") {
      files.set(`.agents/skills/${s.name}/agents/openai.yaml`, "policy:\n  allow_implicit_invocation: false\n");
    }
  }

  for (const a of ir.agents) {
    const note = capabilityNote(a.capabilities);
    files.set(
      `.codex/agents/${a.name}.toml`,
      `# ${GENERATED_NOTE}\n` +
        toml({
          name: a.name,
          description: a.description,
          model_reasoning_effort: EFFORT[a.tier],
          developer_instructions: note ? `${note}\n\n${a.instructions}` : a.instructions,
        }) +
        "\n",
    );
  }

  const config: Record<string, unknown> = { ...APPROVAL[ir.permissions.autonomy] };
  if (ir.mcp.length) {
    config.mcp_servers = Object.fromEntries(
      ir.mcp.map((m) => [
        m.name,
        m.transport === "stdio"
          ? { command: m.command, args: m.args ?? [], ...(m.env && Object.keys(m.env).length ? { env: m.env } : {}) }
          : { url: m.url, ...(m.bearerTokenEnv ? { bearer_token_env_var: m.bearerTokenEnv } : {}) },
      ]),
    );
  }
  files.set(
    ".codex/config.toml",
    `# ${GENERATED_NOTE}\n# Project config is only loaded when the project is trusted in Codex.\n${toml(config)}\n`,
  );

  files.set(".codex/rules/harness.rules", rulesFile(ir));
  const hooks = hooksFile(ir);
  if (hooks) files.set(".codex/hooks.json", hooks);

  return { files, warnings };
}
