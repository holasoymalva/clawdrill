# Recording guide · about 90 seconds

Use a clean terminal at the repository root. Hide account information, notifications and personal paths. Start MLX as described in the README and run `npm run drill -- doctor` before recording. Use a large font and at least 95 columns.

| Time | Show | Say |
|---|---|---|
| 0–12 s | Seed 42 in the example inputs | “Checkout takes 86 milliseconds. The new release times out after ten. Can an agent choose the right recovery with no shell access?” |
| 12–32 s | Run the live command below and keep the session line visible | “Three HTTP checks fail. OpenClaw reads the evidence and chooses whether to escalate or roll back.” |
| 32–50 s | Highlight proposed, authorized and responding | “The host accepts only a rollback of checkout to v1. A fixed Docker worker writes a candidate file.” |
| 50–65 s | Highlight EROFS, unchanged hash and three 200s | “The worker also tries to change a read-only canary. Docker refuses. The host checks its bytes and retests the service independently.” |
| 65–82 s | Open the printed report and verify the same UUID | “Here is the after-action report. We can check recovery again without inference.” |
| 82–90 s | Show the replay command | “Anyone can rehearse the same incident offline. Replay scripts the decision and skips the security probe.” |

```sh
npm run drill -- run --mode live --seed 42
cat .clawdrill/runs/RUN_UUID/report.md
npm run drill -- verify --run RUN_UUID
npm run drill -- run --mode replay --seed 42
```

Replace RUN_UUID with the ID on screen. If live is unavailable, label `npm run drill -- example --mode live` as **verification of a recorded live run**. Never describe the Docker denial as OpenShell. Check audio, legibility and public video access before publishing.
