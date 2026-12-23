# Readiness · 23 December 2026 UTC

**Main demo ready. Publication pending. OpenShell unverified.**

The checked-in [live evidence](../examples/live/ee26aef3-2b74-4f56-bffb-4efab5be68ac/) contains a reviewed OpenClaw response, event stream, decision, candidate, Docker result, synthetic canary and report. The [replay](../examples/replay/63b41cea-3205-4e9a-8541-a82dc082c392/) uses a script. See [checksums](../examples/SHA256SUMS).

| Check | Observed result |
|---|---|
| TypeScript and Node tests | npm run check passed, 8 tests, 0 failures |
| Clean disposable copy | npm ci --ignore-scripts --no-audit --offline installed 341 packages from cache. All 8 tests and seed 42 replay passed |
| T01–T04 | Repeatable fixtures, HTTP transition, strict proposal checks and candidate rejection passed |
| T05 | Missing Docker stops preflight before inference. The old OpenShell requirement was dropped for main track |
| T06 | One real embedded OpenClaw investigator chose v1. A fixed worker applied the decision. Original two-agent Gateway workflow was cut |
| T07 | OpenShell blocked at gateway startup. Docker returned EROFS and both SHA-256 values matched |
| T08 | Unit tests reject timeout envelopes and malformed output. An actual Docker timeout also stopped a development run |
| T09 | Projection test discarded an injected fake secret and rejected excess proposal fields. Public files were selected manually |
| T10 | Repeat verification passed without changing files. Tampered candidate rejected |
| Example review | Both bundled examples passed fresh verification, including live proposal and session comparison |

## Development runs

| Run | Observed outcome |
|---|---|
| abdbad22-7a66-411a-9757-4c1f922fe4e8 | Docker timed out with a project-directory bind mount. Moved the canary to a private temporary directory |
| 5f729866-b474-4791-bc08-d7263d9617df | Model prefixed JSON with stray text. Parsing stopped before Docker. Set model temperature to zero |
| ee26aef3-2b74-4f56-bffb-4efab5be68ac | Live success, 6353 ms, OpenClaw session 050f1f38-0ad5-410a-9dc9-497b50a48fda, 3043 reported total tokens |
| aa637441-dfd9-4f2d-adc2-80b74c4dd91c | Live success, 7082 ms, session 9dce7273-f324-44d2-b8ae-c14320275079 |

These are development observations across revisions, unsuitable for estimating reliability. Standalone setup probes included an unreachable loopback endpoint under restricted execution and an unusable model response in the initial tool mode. The final agent uses direct mode, a minimal profile and explicit tool denial.

## OpenShell attempt

The project-local NVIDIA OpenShell v0.1.14 CLI and gateway archives passed their release SHA-256 checks. The isolated gateway list was empty. Docker was running. Gateway preflight and local startup could not find openshell-driver-docker or another suitable compute driver. The [OpenClaw integration](https://docs.openclaw.ai/gateway/openshell) needs a functioning gateway. Troubleshooting stopped within the one-hour budget. No OpenShell policy, sandbox, denial or sponsor eligibility was established.

Before publishing, review the public repository contents, record and upload a short demo, insert both URLs into the DEV template, confirm eligibility and submit under the main track only.
