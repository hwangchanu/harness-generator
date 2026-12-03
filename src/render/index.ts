import type { FileMap, HarnessIR } from "../ir.js";
import { renderCi } from "./ci.js";
import { renderClaude } from "./claude.js";
import { renderCodex } from "./codex.js";
import { renderShared } from "./common.js";

export interface RenderResult {
  /** Managed files: overwritten on regenerate unless the user edited them. */
  files: FileMap;
  /** Seed files: created once if missing, then owned by the user. */
  seeds: FileMap;
  warnings: string[];
}

export function render(ir: HarnessIR): RenderResult {
  const shared = renderShared(ir);
  const files: FileMap = new Map(shared.files);
  const warnings = [...ir.warnings];
  const add = (m: FileMap) => m.forEach((v, k) => files.set(k, v));

  if (ir.spec.targets.includes("claude")) add(renderClaude(ir));
  if (ir.spec.targets.includes("codex")) {
    const codex = renderCodex(ir);
    add(codex.files);
    warnings.push(...codex.warnings);
  }
  add(renderCi(ir));

  return { files: new Map([...files].sort(([a], [b]) => a.localeCompare(b))), seeds: shared.seeds, warnings };
}
