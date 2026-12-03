import { stringify } from "yaml";
import type { FileMap, HarnessIR } from "../ir.js";
import { GENERATED_NOTE } from "./common.js";

const NODE_PMS = ["npm", "pnpm", "yarn", "bun"];
const PY_PMS = ["uv", "pip", "poetry", "pipenv"];

/** GitHub Actions workflow running the same checks the agents are told to run. */
export function renderCi(ir: HarnessIR): FileMap {
  const files: FileMap = new Map();
  const { stack, deploy, conventions } = ir.spec;
  if (deploy.ci.provider !== "github-actions") return files;

  const pm = stack.packageManager?.toLowerCase();
  const node = pm ? NODE_PMS.includes(pm) : stack.languages.some((l) => /^(typescript|javascript|ts|js)$/i.test(l));
  const python = pm ? PY_PMS.includes(pm) : stack.languages.some((l) => /^(python|py)$/i.test(l));

  const steps: Record<string, unknown>[] = [{ uses: "actions/checkout@v4" }];
  if (node) {
    if (pm === "pnpm") steps.push({ uses: "pnpm/action-setup@v4" });
    if (pm === "bun") steps.push({ uses: "oven-sh/setup-bun@v2" });
    else steps.push({ uses: "actions/setup-node@v4", with: { "node-version": stack.runtime.node ?? "22", ...(pm && pm !== "npm" && pm !== "bun" ? { cache: pm } : { cache: "npm" }) } });
  }
  if (python) {
    if (pm === "uv") steps.push({ uses: "astral-sh/setup-uv@v6" });
    steps.push({ uses: "actions/setup-python@v5", with: { "python-version": stack.runtime.python ?? "3.12" } });
  }
  const c = stack.commands;
  for (const [name, cmd] of [
    ["Install", c.install],
    ["Lint", c.lint],
    ["Typecheck", c.typecheck],
    ["Test", c.test],
    ["Build", c.build],
  ] as const) {
    if (cmd) steps.push({ name, run: cmd });
  }

  const workflow = {
    name: "harness-ci",
    on: {
      pull_request: {},
      push: { branches: conventions.git.protectedBranches },
    },
    permissions: { contents: "read" },
    jobs: { verify: { "runs-on": "ubuntu-latest", steps } },
  };
  files.set(".github/workflows/harness-ci.yml", `# ${GENERATED_NOTE}\n${stringify(workflow, { lineWidth: 0 })}`);
  return files;
}
