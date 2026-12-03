import type { McpIR } from "../ir.js";
import type { Ctx } from "./context.js";

interface McpPreset {
  summary: string;
  recommend(ctx: Ctx): boolean;
  server: Omit<McpIR, "name">;
}

/** Well-known MCP servers. Keep this list short: every server costs context. */
export const MCP_PRESETS: Record<string, McpPreset> = {
  context7: {
    summary: "Up-to-date library documentation lookup",
    recommend: () => true,
    server: { transport: "http", url: "https://mcp.context7.com/mcp" },
  },
  github: {
    summary: "GitHub issues, PRs, and repo data (needs GITHUB_PAT)",
    recommend: () => false,
    server: {
      transport: "http",
      url: "https://api.githubcopilot.com/mcp/",
      bearerTokenEnv: "GITHUB_PAT",
      note: "Set GITHUB_PAT to a fine-grained personal access token.",
    },
  },
  playwright: {
    summary: "Browser automation for checking web UIs",
    recommend: (ctx) => ctx.spec.project.type === "web-app",
    server: { transport: "stdio", command: "npx", args: ["-y", "@playwright/mcp@latest"] },
  },
  sentry: {
    summary: "Production errors and traces from Sentry (OAuth on first use)",
    recommend: () => false,
    server: { transport: "http", url: "https://mcp.sentry.dev/mcp" },
  },
};
