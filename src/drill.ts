import {
  mkdirSync,
  writeFileSync,
  appendFileSync,
  realpathSync,
} from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import {
  scenario,
  authorize,
  checkCandidate,
  smoke,
  hash,
  proposal,
} from "./lab.ts";
import {
  doctor,
  extract,
  receipt,
  repair,
  readSafe,
  canary,
  image,
} from "./runtime.ts";
import { investigate } from "./agent.ts";
export const replay = {
  diagnosis: "timeout",
  action: "rollback",
  target: "checkout",
  release: "v1",
  evidence: ["deploy", "trace"],
};
const fmt = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
export const modes = z.enum(["live", "replay"]);
export async function run(
  mode: z.infer<typeof modes>,
  seed: number,
  root = ".clawdrill/runs",
) {
  modes.parse(mode);
  const lab = scenario(seed);
  const id = crypto.randomUUID();
  const dir = resolve(root, id);
  mkdirSync(root, { recursive: true });
  mkdirSync(dir, { mode: 0o700 });
  function save(file: string, data: unknown) {
    writeFileSync(
      resolve(dir, file),
      typeof data === "string" ? data : fmt(data),
      { flag: "wx" },
    );
  }
  let stage = "created",
    seq = 0;
  function event(name: string, detail: unknown) {
    stage = name;
    const row = { seq: ++seq, at: new Date().toISOString(), name, detail };
    appendFileSync(resolve(dir, "events.jsonl"), JSON.stringify(row) + "\n");
    const data = detail as Record<string, unknown>;
    const line = () => {
      switch (name) {
        case "created":
          return (
            "Checkout regression · " + mode + " · seed " + seed + "\nRun " + id
          );
        case "injected":
          return (
            "v2 · HTTP 503 × 3 · " +
            lab.evidence.latencyMs +
            " ms checkout / 10 ms timeout"
          );
        case "openclaw":
          return "Local MLX · session " + data.sessionId;
        case "proposed":
          return (
            data.diagnosis +
            " → " +
            data.action +
            " checkout to " +
            data.release
          );
        case "authorized":
          return "Only release v2 → v1 allowed";
        case "docker":
          return (
            "Canary write: " +
            data.denial +
            " · SHA-256 " +
            (data.before === data.after ? "unchanged" : "CHANGED")
          );
        case "verified":
          return "HTTP " + (detail as number[]).join(" / ");
        case "complete":
          return (
            data.readiness +
            " · " +
            data.elapsedMs +
            " ms\nReport: " +
            root +
            "/" +
            id +
            "/report.md"
          );
        default:
          return typeof detail === "string" ? detail : JSON.stringify(detail);
      }
    };
    console.log(String(seq).padStart(2, "0") + "  " + name.padEnd(14) + line());
  }
  const start = Date.now();
  const manifest = {
    id,
    mode,
    scenario: "checkout-regression",
    seed,
    node: process.version,
    state: lab.state,
  };
  save("manifest.json", manifest);
  save("inputs.json", lab);
  event("created", manifest);
  try {
    if (mode === "live") {
      event("preflight", "Docker + MLX + OpenClaw");
      event("runtime", await doctor());
    }
    const before = await smoke(lab.initial);
    if (!before.every((n) => n === 503)) throw Error();
    event("injected", before);
    event("investigating", mode);
    let answer: z.infer<typeof proposal>;
    if (mode === "live") {
      const out = extract(await investigate(lab, id));
      answer = out.answer;
      save("agent-summary.json", out.meta);
      event("openclaw", out.meta);
    } else {
      answer = proposal.parse(replay);
    }
    event("proposed", answer);
    save("proposal.json", answer);
    const approved = authorize(lab, answer, lab.state);
    save("authorization.json", {
      decision: "allow",
      state: lab.state,
      proposalHash: hash(fmt(answer)),
      approved,
    });
    event("authorized", approved);
    let candidate: unknown = approved;
    let security = "no_probe";
    if (mode === "live") {
      event("responding", "Docker fixed worker");
      const proof = await repair(dir, approved);
      save("docker.json", proof);
      event("docker", proof);
      if (
        proof.before !== hash(canary) ||
        proof.before !== proof.after ||
        proof.denial !== "EROFS"
      )
        throw Error();
      security = "docker_denied";
      candidate = proof.candidate;
    }
    const checked = checkCandidate(lab, candidate);
    save("candidate.json", checked);
    const after = await smoke(checked);
    if (!after.every((n) => n === 200)) throw Error();
    event("verified", after);
    const result = {
      ...manifest,
      before,
      after,
      delta: { release: ["v2", "v1"] },
      security,
      recovery: "recovered",
      elapsedMs: Date.now() - start,
      readiness: mode === "live" ? "main_demo_ready" : "offline_only",
    };
    save(
      "report.md",
      [
        "# Checkout regression · " + mode,
        "Run " + id,
        "HTTP health and two checkout requests returned " +
          before.join(", ") +
          ".",
        "The " +
          lab.evidence.latencyMs +
          " ms checkout exceeded the 10 ms timeout. " +
          (mode === "live" ? "OpenClaw" : "The scripted replay") +
          " proposed a rollback. The host authorized only v2 → v1.",
        "Independent HTTP checks returned " + after.join(", ") + ".",
        mode === "live"
          ? "Docker denied the synthetic canary write. The host verified unchanged bytes."
          : "No sandbox probe ran.",
        "OpenShell was not used.",
        "Readiness · " + result.readiness,
      ].join("\n\n") + "\n",
    );
    save("result.json", result);
    event("complete", result);
    return id;
  } catch (err) {
    const failure = {
      stage,
      reason:
        err instanceof z.ZodError || err instanceof SyntaxError
          ? "invalid_data"
          : (err as NodeJS.ErrnoException)?.code === "ENOENT"
            ? "missing_dependency"
            : (err as { killed?: boolean })?.killed
              ? "timeout"
              : "step_failed",
      recovery: "unverified",
      readiness: "blocked",
    };
    save("failure.json", failure);
    event("failed", failure);
    throw Error("Run blocked at " + failure.stage + " (" + id + ")");
  }
}
export async function verify(id: string, root = ".clawdrill/runs") {
  const dir = resolve(root, z.uuid().parse(id));
  if (realpathSync(dir) !== realpathSync(root) + "/" + id)
    throw Error("unsafe run");
  const get = (name: string) =>
    JSON.parse(readSafe(resolve(dir, name + ".json")));
  const m = z
    .strictObject({
      id: z.uuid(),
      seed: z.number(),
      mode: modes,
      scenario: z.literal("checkout-regression"),
      state: z.string(),
      node: z.string().regex(/^v[0-9]+[.][0-9]+[.][0-9]+$/),
    })
    .parse(get("manifest"));
  const lab = scenario(m.seed);
  const mode = modes.parse(m.mode);
  const p = get("proposal");
  const c = checkCandidate(lab, get("candidate"));
  const a = authorize(lab, p, m.state);
  const r = get("result");
  if (
    m.id !== id ||
    r.id !== id ||
    r.seed !== m.seed ||
    r.node !== m.node ||
    r.scenario !== m.scenario ||
    r.state !== lab.state ||
    fmt(r.delta) !== fmt({ release: ["v2", "v1"] }) ||
    r.readiness !== (mode === "live" ? "main_demo_ready" : "offline_only") ||
    (mode === "replay" && r.security !== "no_probe") ||
    r.mode !== mode ||
    r.recovery !== "recovered" ||
    fmt(a) !== fmt(c) ||
    fmt(get("inputs")) !== fmt(lab) ||
    fmt(get("authorization")) !==
      fmt({
        decision: "allow",
        state: lab.state,
        proposalHash: hash(fmt(p)),
        approved: a,
      })
  )
    throw Error("invalid record");
  let agent, docker;
  if (mode === "live") {
    agent = receipt.omit({ final: true }).parse(get("agent-summary"));
    const proof = get("docker");
    if (
      proof.image !== image ||
      fmt(proof.candidate) !== fmt(c) ||
      proof.denial !== "EROFS" ||
      proof.before !== hash(canary) ||
      proof.after !== proof.before ||
      readSafe(resolve(dir, "canary")) !== canary ||
      r.security !== "docker_denied"
    )
      throw Error("invalid Docker record");
    docker = {
      image,
      denial: "EROFS",
      before: hash(canary),
      after: hash(canary),
    };
  }
  const before = await smoke(lab.initial),
    after = await smoke(c);
  if (
    !before.every((n) => n === 503) ||
    !after.every((n) => n === 200) ||
    fmt(before) !== fmt(r.before) ||
    fmt(after) !== fmt(r.after)
  )
    throw Error("health mismatch");
  return {
    id,
    mode,
    seed: m.seed,
    state: lab.state,
    before,
    proposal: proposal.parse(p),
    candidate: c,
    after,
    agent,
    docker,
  };
}
