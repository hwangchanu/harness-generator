import type { Capability, HarnessSpec, HookRecipe, Target, Tier } from "./spec/schema.js";

/**
 * Intermediate representation: the spec with catalog references resolved and
 * project values interpolated. Renderers only ever see the IR, never the spec's
 * catalog references, so each renderer is a pure IR -> files function.
 */

export interface RuleIR {
  id: string;
  title: string;
  body: string;
  paths?: string[];
}

export interface SkillIR {
  name: string;
  description: string;
  body: string;
  invocation: "auto" | "manual";
  argumentHint?: string;
}

export interface AgentIR {
  name: string;
  description: string;
  capabilities: Capability[];
  tier: Tier;
  instructions: string;
}

export type HookEvent = "SessionStart" | "PreToolUse" | "PostToolUse" | "Stop";

export interface HookIR {
  recipe: HookRecipe;
  event: HookEvent;
  /** Tool matcher per target; a target missing here does not get this hook. */
  matcher: Partial<Record<Target, string>>;
  script: string;
  timeoutSec: number;
  statusMessage: string;
}

export interface McpIR {
  name: string;
  transport: "stdio" | "http";
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  bearerTokenEnv?: string;
  note?: string;
}

export interface PermissionsIR {
  autonomy: HarnessSpec["permissions"]["autonomy"];
  allowCommands: string[];
  denyCommands: string[];
  protectPaths: string[];
}

export interface HookRuntimeConfig {
  protectedBranches: string[];
  protectPaths: string[];
  denyCommands: string[];
  verifyCommand?: string;
  formatFileCommand?: string;
}

export interface HarnessIR {
  spec: HarnessSpec;
  rules: RuleIR[];
  skills: SkillIR[];
  agents: AgentIR[];
  hooks: HookIR[];
  hookConfig: HookRuntimeConfig;
  mcp: McpIR[];
  permissions: PermissionsIR;
  /** Non-fatal problems found while planning (e.g. hook skipped: no formatter). */
  warnings: string[];
}

/** Rendered output: posix relative path -> file content. */
export type FileMap = Map<string, string>;
