import type { Capability, Tier } from "../spec/schema.js";
import type { FileMap, HarnessIR, HookIR } from "../ir.js";
import { frontmatter, instructionsDoc, json } from "./common.js";
import { simpleCommands } from "../plan.js";

const TOOLS: Record<Capability, string[]> = {
  read: ["Read", "Glob", "Grep"],
  edit: ["Edit", "Write"],
  bash: ["Bash"],
  web: ["WebFetch", "WebSearch"],
};
const MODEL: Record<Tier, string> = { fast: "haiku", balanced: "sonnet", deep: "opus" };

const bash = (cmd: string) => [`Bash(${cmd})`, `Bash(${cmd} *)`];

/** Converts a gitignore-style pattern to a Claude Read/Edit permission path. */
export function claudePath(pattern: string): string {
  const p = pattern.replace(/^\.\//, "");
  if (p.startsWith("**/") || p.startsWith("/")) return `./${p.replace(/^\//, "")}`;
  return p.includes("/") ? `./${p}` : `./**/${p}`;
}

function permissions(ir: HarnessIR) {
  const { autonomy, allowCommands, denyCommands, protectPaths } = ir.permissions;
  const install = ir.spec.stack.commands.install;
  const allow = [
    ...["git status", "git diff", "git log", "git show", "git branch"].flatMap(bash),
    ...allowCommands.flatMap(bash),
  ];
  const ask = ["git push"].flatMap(bash);
  if (autonomy === "autonomous") {
    allow.push(...["git add", "git commit", "git switch", "git checkout -b"].flatMap(bash));
    if (install) allow.push(...simpleCommands(install).flatMap(bash));
  } else if (install) {
    ask.push(...simpleCommands(install).flatMap(bash));
  }
  const deny = [
    ...["git push --force", "git push -f", "git reset --hard"].flatMap(bash),
    ...denyCommands.flatMap(bash),
    ...protectPaths.flatMap((p) => [`Read(${claudePath(p)})`, `Edit(${claudePath(p)})`]),
  ];
  return {
    defaultMode: autonomy === "conservative" ? "default" : "acceptEdits",
    allow: [...new Set(allow)],
    ask: [...new Set(ask)],
    deny: [...new Set(deny)],
  };
}

function hooks(list: HookIR[]) {
  const out: Record<string, unknown[]> = {};
  for (const h of list) {
    const matcher = h.matcher.claude;
    if (matcher === undefined) continue;
    const args = h.recipe === "session-context" ? " --no-notes" : "";
    (out[h.event] ??= []).push({
      ...(matcher ? { matcher } : {}),
      hooks: [
        {
          type: "command",
          command: `node "$CLAUDE_PROJECT_DIR/.harness/hooks/${h.recipe}.mjs"${args}`,
          timeout: h.timeoutSec,
          statusMessage: h.statusMessage,
        },
      ],
    });
  }
  return out;
}

export function renderClaude(ir: HarnessIR): FileMap {
  const files: FileMap = new Map();
  files.set("CLAUDE.md", instructionsDoc(ir, "claude"));

  for (const r of ir.rules) {
    const body = `# ${r.title}\n\n${r.body}`;
    files.set(`.claude/rules/${r.id}.md`, r.paths ? frontmatter({ paths: r.paths }, body) : body.trimEnd() + "\n");
  }

  for (const s of ir.skills) {
    files.set(
      `.claude/skills/${s.name}/SKILL.md`,
      frontmatter(
        {
          name: s.name,
          description: s.description,
          "argument-hint": s.argumentHint,
          "disable-model-invocation": s.invocation === "manual" ? true : undefined,
        },
        s.body,
      ),
    );
  }

  for (const a of ir.agents) {
    files.set(
      `.claude/agents/${a.name}.md`,
      frontmatter(
        {
          name: a.name,
          description: a.description,
          tools: a.capabilities.flatMap((c) => TOOLS[c]).join(", "),
          model: MODEL[a.tier],
        },
        a.instructions,
      ),
    );
  }

  const settings: Record<string, unknown> = {
    $schema: "https://json.schemastore.org/claude-code-settings.json",
    permissions: permissions(ir),
  };
  const h = hooks(ir.hooks);
  if (Object.keys(h).length) settings.hooks = h;
  files.set(".claude/settings.json", json(settings));

  if (ir.mcp.length) {
    const servers: Record<string, unknown> = {};
    for (const m of ir.mcp) {
      servers[m.name] =
        m.transport === "stdio"
          ? { command: m.command, args: m.args ?? [], ...(m.env && Object.keys(m.env).length ? { env: m.env } : {}) }
          : {
              type: "http",
              url: m.url,
              ...(m.bearerTokenEnv ? { headers: { Authorization: `Bearer \${${m.bearerTokenEnv}}` } } : {}),
            };
    }
    files.set(".mcp.json", json({ mcpServers: servers }));
  }
  return files;
}
