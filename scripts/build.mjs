// Bundles the engine into one dependency-free file, used both as the npm bin
// and vendored into the plugin so the plugin works without a network install.
import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";

await build({
  entryPoints: ["src/cli.ts"],
  outfile: "dist/harnessgen.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  minify: true,
  legalComments: "none",
  // CJS dependencies (yaml) call require(); give the ESM bundle a real one.
  banner: { js: 'import { createRequire as __hgCreateRequire } from "node:module"; const require = __hgCreateRequire(import.meta.url);' },
});
mkdirSync("plugin/engine", { recursive: true });
copyFileSync("dist/harnessgen.mjs", "plugin/engine/harnessgen.mjs");
console.log("built dist/harnessgen.mjs and plugin/engine/harnessgen.mjs");
