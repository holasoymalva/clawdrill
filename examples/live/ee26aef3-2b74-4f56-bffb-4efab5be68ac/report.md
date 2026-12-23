# Checkout regression · live

Run ee26aef3-2b74-4f56-bffb-4efab5be68ac

HTTP health and two checkout requests returned 503, 503, 503.

The 86 ms checkout exceeded the 10 ms timeout. OpenClaw proposed a rollback. The host authorized only v2 → v1.

Independent HTTP checks returned 200, 200, 200.

Docker denied the synthetic canary write. The host verified unchanged bytes.

OpenShell was not used.

Readiness · main_demo_ready
