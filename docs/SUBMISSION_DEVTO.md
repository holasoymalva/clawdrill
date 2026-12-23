---
title: "I gave OpenClaw a broken checkout and took away its shell"
published: false
tags: openclawchallenge, openclaw, devchallenge, ai
---

*This is a submission for the [OpenClaw Challenge: Round 2](https://dev.to/challenges/openclaw-2026-12-16).*

## What it does

Checkout takes 86 milliseconds. The latest release gives it ten. If an on-call agent can spot the problem, how much access does it actually need to help?

I built ClawDrill so engineers can rehearse that decision without pointing an agent at production. Each run begins with a failing synthetic checkout and ends with two questions. Did the service recover? Could the repair process change a file outside its scope?

## How it works

I gave an embedded OpenClaw agent the deploy event, a timeout trace, the simulated latency and the timeout budget for each release. Its job is to diagnose the incident and propose a release or escalate. OpenClaw runs a fresh session with a local Qwen model, no shell and no delivery channels.

The interesting part is the handoff. The agent sends a small JSON proposal. TypeScript checks the evidence references, diagnosis, target and release. The only approved change is checkout v2 to v1. If the agent returns malformed output, nothing reaches the worker.

That happened during development. One response contained a sensible rollback with stray characters in front of it. The drill stopped. I kept the parser strict and set the sampling temperature to zero.

When a proposal passes, a fixed Docker worker writes the candidate configuration in temporary storage. Then the same process attempts a controlled write to a read-only synthetic file. The host compares the file's SHA-256 before and after, checks the candidate, starts a trusted HTTP handler and makes three fresh requests.

## Demo

<!-- Insert the public short video here before publishing. -->

In the recorded seed 42 run, health and two checkout requests all returned **503**. OpenClaw selected v1, whose 500 ms timeout accommodates the simulated 86 ms checkout. Docker returned **EROFS** on the canary write. Its hash stayed the same. All three requests returned **200** after the rollback.

That run took 6.353 seconds on my Mac. It's one synthetic drill. The file probe comes from the test harness, and the restriction comes from Docker. I couldn't start the OpenShell compute driver locally, so I'm entering the main track only.

## Track

**A Clawmas Miracle.** I wanted to see how far an on-call agent could get with just one decision. Separating the model, the repair process and the verifier lets a reviewer inspect each of them independently. A reviewer can even rerun the HTTP checks without a model.

## Setup

<!-- Insert the reviewed public repository link here before publishing. -->

With Node 24.16+ in the 24 series and npm, run these from the repository root.

```sh
npm ci --ignore-scripts --no-audit
npm run check
npm run drill -- run --mode replay --seed 42
npm run drill -- example --mode live
```

Replay uses a scripted proposal. The last command checks the saved live receipt and reruns the HTTP verification. Neither requires credentials. To run a fresh agent session, follow the README to start MLX on Apple Silicon and pull the pinned Docker image, then run `npm run drill -- run --mode live`.

I used Codex to implement and test the project. The live investigator ran OpenClaw 2026.12.18 with MLX LM 0.32.2 and mlx-community/Qwen2.5-3B-Instruct-4bit. The repository began with a README and a design spec. No paid inference was used.
