import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  symlinkSync,
  writeFileSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { scenario, authorize, checkCandidate, smoke } from "../src/lab.ts";
import { run, verify, replay } from "../src/drill.ts";
import { extract, readSafe } from "../src/runtime.ts";
import { cfg } from "../src/agent.ts";
const root = mkdtempSync(resolve(tmpdir(), "drill-test-"));
const lab = scenario(42);
test("T01 reproducible fixture and replay", async () => {
  assert.deepEqual(lab, scenario(42));
  assert.notEqual(lab.state, scenario(43).state);
  const { id: first, ...a } = await verify(await run("replay", 42, root), root);
  const { id: second, ...b } = await verify(
    await run("replay", 42, root),
    root,
  );
  assert.notEqual(first, second);
  assert.deepEqual(a, b);
});
test("T02 same handler independently observes outage and recovery", async () => {
  assert.deepEqual(await smoke(lab.initial), [503, 503, 503]);
  assert.deepEqual(
    await smoke(authorize(lab, replay, lab.state)),
    [200, 200, 200],
  );
});
test("T03 reject stale, malformed, wrong target and excess scope", () => {
  for (const bad of [
    null,
    {},
    { ...replay, action: "exec" },
    { ...replay, action: "escalate" },
    { ...replay, target: "canary" },
    { ...replay, release: "v2" },
    { ...replay, evidence: ["fake"] },
    { ...replay, command: "test" },
  ])
    assert.throws(() => authorize(lab, bad, lab.state));
  assert.throws(() => authorize(lab, replay, scenario(43).state));
});
test("T04 deny invalid deltas, malformed files and links", async () => {
  for (const bad of [
    lab.initial,
    { seed: 43, release: "v1" },
    { seed: 42, release: "v1", extra: true },
  ])
    assert.throws(() => checkCandidate(lab, bad));
  const dir = resolve(root, await run("replay", 42, root));
  const p = resolve(dir, "candidate.json");
  writeFileSync(p, "{");
  await assert.rejects(verify(dir.split("/").at(-1)!, root));
  symlinkSync(p, resolve(dir, "link"));
  assert.throws(() => readSafe(resolve(dir, "link")));
  await assert.rejects(verify("../bad", root));
});
test("T05 missing runtime stops before agent or replay", async () => {
  const old = process.env.PATH;
  const missing = mkdtempSync(resolve(root, "empty-"));
  try {
    process.env.PATH = missing;
    await assert.rejects(run("live", 42, missing), /preflight/);
  } finally {
    process.env.PATH = old;
  }
  const dir = resolve(missing, readdirSync(missing)[0]);
  assert.deepEqual(readdirSync(dir).sort(), [
    "events.jsonl",
    "failure.json",
    "inputs.json",
    "manifest.json",
  ]);
  assert.equal(cfg.tools.exec.security, "deny");
});
test("T08 reject timeout envelopes and malformed model output", () => {
  assert.throws(() => extract({ status: "timeout", ok: false }));
  assert.throws(() => extract({ ...meta, final: "invalid" }));
  assert.throws(() =>
    extract({ ...meta, assistantTurns: 2, final: JSON.stringify(replay) }),
  );
});
const meta = {
  ok: true,
  status: "ok",
  sessionId: crypto.randomUUID(),
  model: "default_model",
  provider: "mlxlocal",
  assistantTurns: 1,
  bridgeCalls: { call: 0, describe: 0, search: 0 },
};
test("T09 public projection drops arbitrary receipt fields and rejects extra proposal fields", () => {
  const secret = "fake-secret-123";
  const result = extract({
    ...meta,
    debug: secret,
    final: JSON.stringify(replay),
  });
  assert.ok(!JSON.stringify(result).includes(secret));
  assert.throws(() =>
    extract({ ...meta, final: JSON.stringify({ ...replay, secret }) }),
  );
});
test("T10 read-only repeat verification and tamper detection", async () => {
  const id = await run("replay", 42, root);
  const dir = resolve(root, id);
  const snapshot = () =>
    readdirSync(dir).map((f) => readFileSync(resolve(dir, f), "utf8"));
  const initial = snapshot();
  assert.deepEqual(await verify(id, root), await verify(id, root));
  assert.deepEqual(snapshot(), initial);
  writeFileSync(
    resolve(dir, "candidate.json"),
    JSON.stringify({ release: "v1", seed: 1 }),
  );
  await assert.rejects(verify(id, root));
});
