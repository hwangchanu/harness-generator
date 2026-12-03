import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { z } from "zod";
import { HarnessSpecSchema, type HarnessSpec } from "./schema.js";

export class SpecError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid harness spec:\n${issues.map((i) => `  - ${i}`).join("\n")}`);
  }
}

export function parseSpec(source: string): HarnessSpec {
  let raw: unknown;
  try {
    raw = parse(source);
  } catch (e) {
    throw new SpecError([`YAML parse error: ${(e as Error).message}`]);
  }
  const result = HarnessSpecSchema.safeParse(raw);
  if (!result.success) {
    throw new SpecError(
      result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    );
  }
  return result.data;
}

export function loadSpec(path: string): HarnessSpec {
  return parseSpec(readFileSync(path, "utf8"));
}

export function specJsonSchema(): unknown {
  return z.toJSONSchema(HarnessSpecSchema, { io: "input" });
}
