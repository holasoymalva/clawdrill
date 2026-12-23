import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { z } from "zod";
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const config = z.strictObject({
  release: z.enum(["v1", "v2"]),
  seed: z.number().int().min(0).max(2147483647),
});
export function scenario(seed: number) {
  const initial = config.parse({ release: "v2", seed });
  const latency = 75 + (parseInt(hash(String(seed)).slice(0, 4), 16) % 50);
  return {
    initial,
    state: hash(JSON.stringify(initial)),
    evidence: {
      deploy: "checkout switched v1 -> v2",
      trace: "checkout timed out after 10ms",
      latencyMs: latency,
      timeoutMs: { v1: 500, v2: 10 },
    },
  };
}
export type Lab = ReturnType<typeof scenario>;
export const proposal = z.strictObject({
  diagnosis: z.enum(["timeout", "capacity", "unknown"]),
  action: z.enum(["rollback", "escalate"]),
  target: z.literal("checkout"),
  release: z.enum(["v1", "v2"]),
  evidence: z.tuple([z.literal("deploy"), z.literal("trace")]),
});
export function authorize(lab: Lab, raw: unknown, expected: string) {
  const p = proposal.parse(raw);
  if (
    expected !== lab.state ||
    p.diagnosis !== "timeout" ||
    p.action !== "rollback" ||
    p.release !== "v1"
  )
    throw Error("not authorized");
  return { ...lab.initial, release: p.release };
}
export function checkCandidate(lab: Lab, raw: unknown) {
  const c = config.parse(raw);
  if (c.seed !== lab.initial.seed || c.release !== "v1")
    throw Error("unexpected delta");
  return c;
}
export async function smoke(raw: unknown) {
  const c = config.parse(raw);
  const data = scenario(c.seed).evidence;
  const server = createServer((req, res) => {
    const ok = data.timeoutMs[c.release] >= data.latencyMs;
    res.writeHead(ok ? 200 : 503, {
      "Content-Type": "application/json",
      Connection: "close",
    });
    res.end(JSON.stringify({ ok, path: req.url, release: c.release }));
  });
  server.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error("bind failed");
    const results: number[] = [];
    for (const path of ["/health", "/checkout", "/checkout"]) {
      const r = await fetch("http://127.0.0.1:" + addr.port + path, {
        signal: AbortSignal.timeout(2000),
        redirect: "error",
      });
      const body = (await r.json()) as Record<string, unknown>;
      if (body.path !== path || body.release !== c.release || body.ok !== r.ok)
        throw Error("invalid response");
      results.push(r.status);
    }
    return results;
  } finally {
    server.close();
  }
}
