# ClawDrill

ClawDrill gives OpenClaw a synthetic checkout outage and asks for a decision. The host authorizes one possible repair, runs a fixed worker and tests the result over HTTP. No production access or paid inference is required.

**A Clawmas Miracle · MAIN_DEMO_READY.** Docker enforced filesystem restrictions for the worker. NVIDIA OpenShell integration failed because the local gateway could not find a suitable compute driver. This entry is for the main track only.

## Live drill

OpenClaw proposed a rollback to v1. The host authorized it, Docker blocked the worker’s canary write, and all three HTTP checks recovered. This live run took 7.277 seconds.

![Live CLI output showing OpenClaw’s rollback decision, Docker’s EROFS denial, unchanged canary hash and three HTTP 200 responses](docs/images/live.png)

## Offline replay

The same seed runs without a model or Docker. A scripted proposal exercises authorization and HTTP verification in 19 ms. Replay skips the filesystem probe.

![Replay CLI output showing the scripted rollback and HTTP recovery with offline_only status](docs/images/replay.png)

Both screenshots show the full CLI output from fresh runs, formatted for readability. The bundled evidence below comes from earlier runs.

## Recorded results

Seed 42 models 86 ms of latency against a v2 timeout of 10 ms. The v1 budget is 500 ms. These are fixture values. The HTTP requests and elapsed times below were measured.

| Saved run | Decision | HTTP before → after | Canary write | Elapsed |
|---|---|---|---|---|
| [Live](examples/live/ee26aef3-2b74-4f56-bffb-4efab5be68ac/result.json) | One embedded OpenClaw turn | 3 × 503 → 3 × 200 | Docker returned `EROFS`, SHA-256 unchanged | 6.353 s |
| [Replay](examples/replay/63b41cea-3205-4e9a-8541-a82dc082c392/result.json) | Scripted proposal | 3 × 503 → 3 × 200 | Skipped | 18 ms |

A second local live run took 7.082 s. Only the first successful live run is bundled. Development also included a Docker timeout and an invalid model response. See the [run log](docs/EVIDENCE.md) for context. These timings describe individual drills, not a performance comparison.

The [OpenClaw receipt](examples/live/ee26aef3-2b74-4f56-bffb-4efab5be68ac/openclaw-receipt.json) records one assistant turn, zero bridge calls and 3,043 total tokens including cache reads. The [host timeline](examples/live/ee26aef3-2b74-4f56-bffb-4efab5be68ac/events.jsonl) records authorization, worker output and verification. The release check passed TypeScript, all eight offline tests and all 20 example checksums.

## Try it in a minute

Use Node 24.16 or later in the 24 series and npm. Run from this directory. Installation needs npm registry access or a populated cache. All checks below run offline after installation and require local loopback sockets.

```sh
npm ci --ignore-scripts --no-audit
npm run check
npm run drill -- run --mode replay --seed 42
npm run drill -- example --mode live
(cd examples && shasum -a 256 -c SHA256SUMS)
```

Replay scripts the proposal and skips Docker. Expect HTTP 503 three times, an authorized rollback, then HTTP 200 three times and `offline_only`. The **example** command rechecks a saved [live run](examples/live/ee26aef3-2b74-4f56-bffb-4efab5be68ac/report.md), including its OpenClaw receipt. It runs fresh HTTP checks without starting an agent or repeating the Docker probe. Checksums detect edits against the supplied list. They do not authenticate the operator.

## Run a new live drill

Tested with Apple Silicon, Node 24.24.0, npm 11.21.3, OpenClaw 2026.12.18, Docker Engine 29.10.2, Python 3.12 and MLX LM 0.32.2. Use a local Docker daemon with access to the macOS temporary directory and a trusted machine. The model download is about 1.7 GB. Review the [model card and license](https://huggingface.co/mlx-community/Qwen2.5-3B-Instruct-4bit) before downloading. Weights stay outside Git.

Start Docker Desktop. After npm installation, set up the local runtime once with uv.

```sh
docker pull node@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
uv venv --python 3.12 .clawdrill/venv
uv pip install --python .clawdrill/venv/bin/python mlx-lm==0.32.2
HF_HOME="$PWD/.clawdrill/hf" HF_HUB_DISABLE_XET=1 .clawdrill/venv/bin/hf download mlx-community/Qwen2.5-3B-Instruct-4bit --revision 4f83f8f146fdf28b512a06562b671d7af4fab457 --local-dir .clawdrill/model
```

Start the model on loopback in terminal one. Keep it private and stop it with Ctrl-C after the demo. Use only this trusted server on port 18483. Preflight checks endpoint availability and cannot identify the loaded weights.

```sh
HF_HUB_OFFLINE=1 .clawdrill/venv/bin/mlx_lm.server --host 127.0.0.1 --port 18483 --model .clawdrill/model
```

In terminal two, run these from the project root.

```sh
npm run drill -- doctor
npm run drill -- run --scenario checkout-regression --seed 42 --mode live
```

Copy the printed UUID into the following commands.

```sh
npm run drill -- verify --run RUN_UUID
cat .clawdrill/runs/RUN_UUID/report.md
```

## What the demo proves

1. A seeded fixture models an 86 ms checkout against a 10 ms timeout in release v2. A trusted loopback HTTP handler computes the simulated outcome. The verifier requests health and two checkouts.
2. The host invokes `openclaw agent exec`. A fresh [OpenClaw embedded agent](https://docs.openclaw.ai/cli/agent) receives structured observations. It selects the diagnosis, escalation or rollback, and release. Its project-local config denies tools and elevated execution. There is no Gateway, external delivery, direct model SDK or agent shell.
3. The TypeScript host requires the exact response schema, the deploy and trace labels, a timeout diagnosis and a rollback of checkout to v1. The host supplies the state hash and seed. A missing or invalid decision stops the run. The host passes only validated data to a fixed worker.
4. Docker runs that worker without network, capabilities or root, with a read-only root filesystem. A small tmpfs accepts the candidate JSON. A single synthetic file is mounted read-only. The same worker attempts a fixed write there. The host requires EROFS and compares the file hash before and after.
5. The verifier rejects unexpected candidate fields or a changed seed. It starts the trusted handler with the candidate and requires three 200s. No service is deployed. The classification `main_demo_ready` describes this drill alone.

The trusted base includes the host, Docker daemon, local model server and pinned CLI. Docker confines the worker only. The probe is operator-defined, and the agent never requests the forbidden write. This checks one policy boundary in a synthetic lab. It cannot establish general model safety.

## Evidence and troubleshooting

Runs live under `.clawdrill/runs/<id>/`. A blocked run has a failure record. Check Docker, the pinned image, temporary file sharing, port 18483 and the model server. A malformed model answer is a failed attempt. Record it and retry as a new run. Never relabel replay as live. Keep raw agent state under `.clawdrill/agents` private. Only the reviewed example files are intended for sharing.

[Results and limitations](docs/EVIDENCE.md) · [Recording guide](docs/DEMO.md)
