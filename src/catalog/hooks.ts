import type { HookIR } from "../ir.js";
import { HOOK_SCRIPTS } from "../hooks/embedded.js";
import type { HookRecipe } from "../spec/schema.js";
import type { Ctx } from "./context.js";

interface HookRecipeDef {
  summary: string;
  recommend(ctx: Ctx): boolean;
  /** Returns a reason string when the recipe cannot apply to this project. */
  unavailable?(ctx: Ctx): string | undefined;
  hook: Omit<HookIR, "recipe" | "script">;
}

export const HOOK_RECIPES_DEF: Record<HookRecipe, HookRecipeDef> = {
  "guard-commands": {
    summary: "Block destructive shell commands (rm -rf /, force push, push to protected branch, curl|sh, DROP TABLE…)",
    recommend: () => true,
    hook: {
      event: "PreToolUse",
      matcher: { claude: "Bash", codex: "Bash" },
      timeoutSec: 10,
      statusMessage: "Checking command safety",
    },
  },
  "protect-paths": {
    summary: "Block reading/editing secret files (.env, keys, secrets/)",
    recommend: () => true,
    hook: {
      // Codex edits via apply_patch and reads via shell; covered there by sandbox + rules instead.
      event: "PreToolUse",
      matcher: { claude: "Read|Edit|Write|MultiEdit" },
      timeoutSec: 10,
      statusMessage: "Checking protected paths",
    },
  },
  "format-on-edit": {
    summary: "Run the per-file formatter after every edit",
    recommend: (ctx) => !!ctx.cmd("formatFile"),
    unavailable: (ctx) =>
      ctx.cmd("formatFile") ? undefined : "stack.commands.formatFile is not set (needs a {file} placeholder)",
    hook: {
      event: "PostToolUse",
      matcher: { claude: "Edit|Write|MultiEdit" },
      timeoutSec: 60,
      statusMessage: "Formatting",
    },
  },
  "verify-on-stop": {
    summary: "Before the agent finishes, run typecheck/lint/test and send failures back",
    recommend: (ctx) => !!ctx.verifyCommand,
    unavailable: (ctx) =>
      ctx.verifyCommand ? undefined : "no typecheck/lint/test command in stack.commands",
    hook: {
      event: "Stop",
      matcher: { claude: "", codex: "" },
      timeoutSec: 600,
      statusMessage: "Verifying changes",
    },
  },
  "session-context": {
    summary: "On session start, inject branch, recent commits and .harness/notes.md",
    recommend: () => true,
    hook: {
      event: "SessionStart",
      matcher: { claude: "", codex: "" },
      timeoutSec: 10,
      statusMessage: "Loading project context",
    },
  },
};

export function buildHook(recipe: HookRecipe): HookIR {
  const script = HOOK_SCRIPTS[recipe];
  if (!script) throw new Error(`No embedded script for hook recipe "${recipe}"`);
  return { recipe, script, ...HOOK_RECIPES_DEF[recipe].hook };
}
