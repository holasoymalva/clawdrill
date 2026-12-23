import { parseArgs } from "node:util";
import { run, verify, modes } from "./drill.ts";
import { doctor, readSafe, extract } from "./runtime.ts";
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    mode: { type: "string", default: "replay" },
    scenario: { type: "string", default: "checkout-regression" },
    seed: { type: "string", default: "42" },
    run: { type: "string" },
  },
});
try {
  if (positionals.length !== 1 || values.scenario !== "checkout-regression")
    throw Error("Expected checkout-regression");
  switch (positionals[0]) {
    case "doctor":
      console.log(
        await doctor(),
        "· Docker image and MLX endpoint available · OpenShell not used",
      );
      break;
    case "run":
      await run(modes.parse(values.mode), Number(values.seed));
      break;
    case "example": {
      const mode = modes.parse(values.mode);
      const id =
        mode === "live"
          ? "ee26aef3-2b74-4f56-bffb-4efab5be68ac"
          : "63b41cea-3205-4e9a-8541-a82dc082c392";
      const checked = await verify(id, "examples/" + mode);
      if (mode === "live") {
        const raw = readSafe("examples/live/" + id + "/openclaw-receipt.json");
        const { meta, answer } = extract(JSON.parse(raw));
        if (
          JSON.stringify(meta) !== JSON.stringify(checked.agent) ||
          JSON.stringify(answer) !== JSON.stringify(checked.proposal)
        )
          throw Error("receipt mismatch");
      }
      console.log(checked);
      break;
    }
    case "verify":
      console.log(await verify(values.run ?? ""));
      break;
    default:
      throw Error("Use run, doctor or verify --run UUID");
  }
} catch (e) {
  console.error(
    e instanceof Error && e.message.startsWith("Run blocked")
      ? e.message
      : "Check arguments, artifacts or prerequisites. No success recorded.",
  );
  process.exitCode = 1;
}
