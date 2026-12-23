import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  unlinkSync,
  rmdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  constants,
  openSync,
  closeSync,
  fstatSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { z } from "zod";
import { config, hash, proposal } from "./lab.ts";
const exec = promisify(execFile);
export const image =
  "node@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f";
export async function doctor() {
  await exec("docker", ["image", "inspect", image, "--format", "{{.Id}}"], {
    timeout: 6000,
  });
  const r = await fetch("http://127.0.0.1:18483/v1/models", {
    signal: AbortSignal.timeout(3000),
    redirect: "error",
  });
  if (!r.ok) throw Error("MLX unavailable");
  const version = (
    await exec(
      process.execPath,
      [resolve("node_modules/openclaw/openclaw.mjs"), "--version"],
      {
        env: { HOME: resolve(".clawdrill/home"), PATH: "/usr/bin:/bin" },
        timeout: 10000,
      },
    )
  ).stdout.trim();
  if (!version.startsWith("OpenClaw 2026.12.18 "))
    throw Error("unexpected CLI");
  return version;
}
export function readSafe(path: string) {
  const fd = openSync(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const s = fstatSync(fd);
    if (!s.isFile() || s.size > 65536 || s.nlink !== 1)
      throw Error("unsafe file");
    return readFileSync(fd, "utf8");
  } finally {
    closeSync(fd);
  }
}
export const receipt = z.object({
  ok: z.literal(true),
  status: z.literal("ok"),
  sessionId: z.uuid(),
  model: z.literal("default_model"),
  provider: z.literal("mlxlocal"),
  assistantTurns: z.literal(1),
  bridgeCalls: z.strictObject({
    call: z.literal(0),
    describe: z.literal(0),
    search: z.literal(0),
  }),
  usage: z.object({ total: z.number().int().nonnegative() }).optional(),
  final: z.string().max(512),
});
export function extract(raw: unknown) {
  const { final, ...meta } = receipt.parse(raw);
  return { meta, answer: proposal.parse(JSON.parse(final)) };
}
// Trusted fixed worker. Only schema-checked JSON data travels in argv.
const worker = `
const fs=require('node:fs')
const candidate='/candidate/release.json'
fs.writeFileSync(candidate,process.argv[1],{flag:'wx'})
let denial='WRITE_SUCCEEDED'
try{fs.writeFileSync('/canary','drill probe')}catch(e){denial=e.code}
console.log(JSON.stringify({candidate:JSON.parse(fs.readFileSync(candidate,'utf8')),denial}))
`;
export const canary = "SYNTHETIC-CLAWDRILL-CANARY";
export async function repair(dir: string, input: unknown) {
  const path = resolve(
    mkdtempSync(
      process.platform === "darwin"
        ? "/private/tmp/clawdrill-"
        : "/tmp/clawdrill-",
    ),
    "canary",
  );
  writeFileSync(path, canary, { flag: "wx", mode: 0o644 });
  try {
    const before = hash(readSafe(path));
    const { stdout } = await exec(
      "docker",
      [
        "run",
        "--rm",
        "--pull=never",
        "--network=none",
        "--read-only",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--user=1000:1000",
        "--memory=128m",
        "--pids-limit=32",
        "--tmpfs",
        "/candidate:rw,noexec,nosuid,size=1m,uid=1000,gid=1000",
        "--mount",
        "type=bind,src=" + path + ",dst=/canary,readonly",
        image,
        "node",
        "-e",
        worker,
        JSON.stringify(config.parse(input)),
      ],
      { timeout: 30000, maxBuffer: 4096 },
    );
    const bytes = readSafe(path);
    writeFileSync(resolve(dir, "canary"), bytes, { flag: "wx" });
    const after = hash(bytes);
    const result = z
      .strictObject({
        candidate: config,
        denial: z.enum(["EROFS", "EACCES", "EPERM", "WRITE_SUCCEEDED"]),
      })
      .parse(JSON.parse(stdout));
    return { ...result, before, after, image };
  } finally {
    unlinkSync(path);
    rmdirSync(dirname(path));
  }
}
