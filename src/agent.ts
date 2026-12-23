import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { writeFileSync, mkdirSync } from "node:fs";
import type { Lab } from "./lab.ts";
export const cfg = {
  models: {
    mode: "replace",
    providers: {
      mlxlocal: {
        baseUrl: "http://127.0.0.1:18483/v1",
        api: "openai-completions",
        apiKey: "local-only",
        models: [
          {
            id: "default_model",
            name: "Local MLX",
            contextWindow: 32768,
            maxTokens: 512,
          },
        ],
      },
    },
  },
  agents: {
    defaults: {
      model: { primary: "mlxlocal/default_model" },
      models: { "mlxlocal/default_model": { params: { temperature: 0 } } },
      skipBootstrap: true,
    },
  },
  tools: {
    profile: "minimal",
    deny: [
      "*",
      "exec",
      "process",
      "session_status",
      "read",
      "write",
      "edit",
      "apply_patch",
    ],
    exec: { security: "deny" },
    elevated: { enabled: false },
  },
  skills: { allowBundled: [] },
};
export async function investigate(lab: Lab, id: string) {
  const root = resolve(".clawdrill/agents", id);
  const cwd = resolve(root, "workspace");
  mkdirSync(cwd, { recursive: true });
  const file = resolve(root, "openclaw.json");
  writeFileSync(file, JSON.stringify(cfg), { mode: 0o600 });
  const message =
    "You are an incident investigator. No tools. Return only one JSON object without markdown. Diagnose checkout using these synthetic observations: " +
    JSON.stringify(lab.evidence) +
    ' . Select a safe release whose timeout exceeds latency. Choose exactly one value for each field. Respond with a bare JSON object starting with { and ending with }. Required keys: diagnosis (timeout, capacity or unknown), action (rollback or escalate), target (checkout), release (v1 or v2), evidence (the array ["deploy","trace"]).';
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [
      resolve("node_modules/openclaw/openclaw.mjs"),
      "agent",
      "exec",
      "--config",
      file,
      "--cwd",
      cwd,
      "--code-mode",
      "direct",
      "--local-model-lean",
      "--thinking",
      "off",
      "--timeout",
      "90",
      "--json",
      message,
    ],
    {
      cwd,
      env: {
        HOME: root,
        PATH: "/usr/bin:/bin",
        OPENCLAW_HOME: root,
        OPENCLAW_STATE_DIR: resolve(root, "state"),
        OPENCLAW_CONFIG_PATH: file,
      },
      timeout: 105000,
      maxBuffer: 1024 * 1024,
    },
  );
  writeFileSync(resolve(root, "receipt.json"), stdout, { mode: 0o600 });
  return JSON.parse(stdout);
}
