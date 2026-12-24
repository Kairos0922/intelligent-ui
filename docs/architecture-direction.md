# Architecture direction

## Decision

Keep the planning domain independent of UI protocols. Retain IUI-2 for existing hosts and concise authoring. Add A2UI as an interoperability boundary where an agent host can consume its catalog and messages. Start with domain-specific encoders, using a shared action contract for each workflow.

The [travel comparison](../examples/a2ui-travel-comparison/README.md) implements this approach for one workflow. It is an opt-in example and does not change the IUI-2 runtime or promise automatic conversion.

## Alternatives

| Direction | Strength | Cost and limitation |
| --- | --- | --- |
| IUI-2 first | Existing runtime, authoring syntax and host bindings remain available. | Each new agent product needs its own lifecycle and rendering integration. |
| A2UI first | A shared protocol and catalog can reach hosts that implement the same version and capabilities. | Existing IUI-2 surfaces need migration. Catalog gaps and host actions still require work. |
| Domain encoders with both formats | Existing users keep their integration and selected workflows gain A2UI coverage. | Two presentation paths need parity tests and version maintenance. |

The third direction is the smallest reversible step for the current repository. Expand the shared contract only when another real workflow demonstrates a repeated need.

## Evidence

The same deterministic planner drives both formats. The local DSH Web test exercises IUI-2 and A2UI with a fixture model. A standalone Lit page and an MCP Apps resource consume the same A2UI messages as the React entry in DSH. The MCP test uses the official SDK and a local AppBridge, plus a stdio server test. Browser tests check replanning, copy and reservation conflicts. The A2UI unit test checks 108 combinations.

One cold Node run produced 324,428 JSON bytes for the IUI-2 tool presentation payload and 7,002 for A2UI. Generation took 238 ms and 8 ms respectively. The IUI-2 example precomputes all combinations and the A2UI example runs the planner again in the client. These numbers describe this example and its placement of work. They are not protocol-wide size or cost estimates.

The browser test reports local ready and interaction times on each run. In one run, DSH A2UI controls were ready 401 ms after sending and IUI-2 controls 553 ms after sending. Replanning took 12 ms after the A2UI button click. The IUI-2 selection sequence took 5 ms. Lit navigation to controls took 134 ms. The DSH measurements include tool and host work, with IUI-2 running second and 100 ms polling. A2UI requires an explicit replan button. These timings are a local smoke measurement.

The travel adapters contain 486 source lines including shared encoding, host actions, DSH registration, Lit entry, and MCP server and view. This excludes configuration, tests and documentation. Existing IUI-2 DSH integration was reused unchanged. The built A2UI DSH client is about 535 kB before gzip, compared with 117 kB for the existing IUI-2 client. The self-contained MCP HTML is about 1.1 MB. A2UI bundles the planner for local replanning, while the IUI-2 example precomputes results. Line counts and bundle size are implementation measures, not engineering-hour estimates.

The React and Lit entries share SDK components, so this test does not establish compatibility with every independently implemented renderer. The MCP Apps host is a local SDK bridge, not a verified third-party agent product.

## Remaining decisions

- Test an independent A2UI renderer and a third-party MCP Apps agent product before expanding the compatibility claim.
- Run matched live-model tasks with approved budgets and record tokens, latency, completion and corrections. The fixture test measures none of these model outcomes.
- Assess whether additional workflows justify a shared intermediate representation or a general converter. Include streaming updates and catalog capability negotiation in that evaluation.
- Decide where planning should run for production workloads. Client-side execution is convenient for this bounded example. Server execution may be needed for changing data or shared state.

The [A2UI v1.0 specification](https://a2ui.org/specification/v1.0-a2ui/) defines the message contract. The [A2UI SDK guide](https://a2ui.org/concepts/sdks/) describes the available renderer and processing layers.
