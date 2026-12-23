# Checkout regression · replay

Run 63b41cea-3205-4e9a-8541-a82dc082c392

HTTP health and two checkout requests returned 503, 503, 503.

The 86 ms checkout exceeded the 10 ms timeout. The scripted replay proposed a rollback. The host authorized only v2 → v1.

Independent HTTP checks returned 200, 200, 200.

No sandbox probe ran.

OpenShell was not used.

Readiness · offline_only
