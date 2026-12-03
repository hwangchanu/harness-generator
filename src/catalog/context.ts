import type { HarnessSpec } from "../spec/schema.js";

type CommandKey = keyof HarnessSpec["stack"]["commands"];

export interface Ctx {
  spec: HarnessSpec;
  cmd(key: CommandKey): string | undefined;
  /** Inline-code rendering of a command, or a fallback phrase when undefined. */
  show(key: CommandKey, fallback?: string): string;
  /** Fast "is the tree healthy" command: typecheck + lint + test, whichever exist. */
  verifyCommand?: string;
  hasLang(...names: string[]): boolean;
  hasFramework(...names: string[]): boolean;
}

export function makeCtx(spec: HarnessSpec): Ctx {
  const commands = spec.stack.commands;
  const lower = (xs: string[]) => xs.map((x) => x.toLowerCase());
  const langs = lower(spec.stack.languages);
  const fws = lower(spec.stack.frameworks);
  const verifyParts = [commands.typecheck, commands.lint, commands.test].filter(
    (c): c is string => !!c,
  );
  return {
    spec,
    cmd: (k) => commands[k],
    show: (k, fallback = "(not configured — ask the user)") =>
      commands[k] ? `\`${commands[k]}\`` : fallback,
    verifyCommand: verifyParts.length ? verifyParts.join(" && ") : undefined,
    hasLang: (...names) => names.some((n) => langs.includes(n)),
    hasFramework: (...names) => names.some((n) => fws.includes(n)),
  };
}

/** Catalog entry shared shape. `recommend` drives `harnessgen init` defaults. */
export interface CatalogEntry<T> {
  id: string;
  summary: string;
  recommend(ctx: Ctx): boolean;
  build(ctx: Ctx): T;
}

export function dedent(s: string): string {
  const lines = s.replace(/^\n/, "").replace(/\s+$/, "").split("\n");
  const indent = Math.min(
    ...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)![0].length),
  );
  return lines.map((l) => l.slice(indent)).join("\n");
}
