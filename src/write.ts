import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { RenderResult } from "./render/index.js";

export const MANIFEST_PATH = ".harness/manifest.json";

export interface Manifest {
  generator: string;
  files: Record<string, string>;
}

export type Action =
  | "create" // new file
  | "update" // we generated it before, user didn't touch it, content changed
  | "unchanged"
  | "conflict" // exists and was edited by the user (or pre-existed): written to <path>.harness-new
  | "overwrite" // conflict, but --force
  | "remove" // generated before, no longer in output, untouched by user
  | "orphan" // generated before, no longer in output, but user edited it: left alone
  | "seed" // user-owned file created once
  | "patch"; // user-owned file, missing lines appended (e.g. .gitignore)

export const GITIGNORE_ENTRIES = [".harness/state/", "*.harness-new", ".claude/settings.local.json"];

export interface Change {
  path: string;
  action: Action;
}

export const sha = (s: string) => createHash("sha256").update(s.replace(/\r\n/g, "\n")).digest("hex");

export function readManifest(dir: string): Manifest | undefined {
  const p = join(dir, MANIFEST_PATH);
  if (!existsSync(p)) return undefined;
  try {
    return JSON.parse(readFileSync(p, "utf8")) as Manifest;
  } catch {
    return undefined;
  }
}

export interface ApplyOptions {
  dryRun?: boolean;
  force?: boolean;
  generator: string;
}

/**
 * Three-way-safe write: a file is only overwritten when its current content still
 * matches the hash we recorded last time, i.e. nobody edited it since.
 */
export function apply(dir: string, out: RenderResult, opts: ApplyOptions): Change[] {
  const previous = readManifest(dir)?.files ?? {};
  const next: Record<string, string> = {};
  const changes: Change[] = [];
  const write = (rel: string, content: string) => {
    if (opts.dryRun) return;
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  };

  for (const [rel, content] of out.files) {
    const abs = join(dir, rel);
    const hash = sha(content);
    next[rel] = hash;
    if (!existsSync(abs)) {
      changes.push({ path: rel, action: "create" });
      write(rel, content);
      continue;
    }
    const current = sha(readFileSync(abs, "utf8"));
    if (current === hash) {
      changes.push({ path: rel, action: "unchanged" });
    } else if (previous[rel] === current || opts.force) {
      changes.push({ path: rel, action: previous[rel] === current ? "update" : "overwrite" });
      write(rel, content);
    } else {
      changes.push({ path: rel, action: "conflict" });
      write(`${rel}.harness-new`, content);
      // Keep the old hash so a later run still sees the user's edit as an edit.
      if (previous[rel]) next[rel] = previous[rel];
      else delete next[rel];
    }
  }

  for (const rel of Object.keys(previous)) {
    if (out.files.has(rel)) continue;
    const abs = join(dir, rel);
    if (!existsSync(abs)) continue;
    if (sha(readFileSync(abs, "utf8")) === previous[rel]) {
      changes.push({ path: rel, action: "remove" });
      if (!opts.dryRun) rmSync(abs);
    } else {
      changes.push({ path: rel, action: "orphan" });
    }
  }

  for (const [rel, content] of out.seeds) {
    if (!existsSync(join(dir, rel))) {
      changes.push({ path: rel, action: "seed" });
      write(rel, content);
    }
  }

  const gitignorePath = join(dir, ".gitignore");
  const gitignore = existsSync(gitignorePath) ? readFileSync(gitignorePath, "utf8") : "";
  const missing = GITIGNORE_ENTRIES.filter((e) => !gitignore.split(/\r?\n/).includes(e));
  if (missing.length) {
    changes.push({ path: ".gitignore", action: "patch" });
    const sep = gitignore && !gitignore.endsWith("\n") ? "\n" : "";
    write(".gitignore", `${gitignore}${sep}${gitignore ? "\n" : ""}# harness-generator\n${missing.join("\n")}\n`);
  }

  write(MANIFEST_PATH, JSON.stringify({ generator: opts.generator, files: next }, null, 2) + "\n");
  return changes;
}
