import { performance } from "node:perf_hooks";
import { compileSurface, validateSurfaceIR } from "@intelligent-ui/core";
import { createTripSurface } from "../../dsh-travel-planner/lib/surface.js";
import { createTripMessages } from "../lib/wire.js";

function measure(generate) {
  const start = performance.now();
  const payload = generate();
  const elapsed = performance.now() - start;
  return {
    generationMs: Math.round(elapsed),
    jsonBytes: Buffer.byteLength(JSON.stringify(payload)),
  };
}

const iui = measure(() => {
  const compiled = compileSurface(createTripSurface("balanced"), { final: true });
  const diagnostics = [...compiled.diagnostics, ...validateSurfaceIR(compiled.ir).diagnostics];
  return { ir: compiled.ir, diagnostics };
});
const a2ui = measure(() => ({ focus: "balanced", messages: createTripMessages("balanced") }));
console.log(
  JSON.stringify(
    {
      note: "One cold Node process. Tool presentation payloads, not model tokens or billing. IUI-2 precomputes 108 combinations; A2UI computes the initial result and replans on the host.",
      iui,
      a2ui,
    },
    null,
    2,
  ),
);
