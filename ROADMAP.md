# Roadmap

This roadmap shows the public plan for Intelligent UI. The maintainers can change the order when user needs or security problems require a change.

## Direction change

On 2026-12-19 the project changed its main direction from fixed block catalogs to model-authored UI programs. The new kernel entry is `@intelligent-ui/core/program`. The IUI-1 catalog is frozen for compatibility and receives no new block types. The design and migration plan are in [specs/IUI-2-ARCHITECTURE.md](specs/IUI-2-ARCHITECTURE.md).

## Current release

Version 0.2.2 is a source release. It contains:

- The host-neutral core runtime.
- The IUI-1 protocol and 35 blocks.
- The adapter layer.
- React, Vercel AI SDK, MCP Apps, and DeepSeek Harness adapters.
- A 25-task structural benchmark.
- A 60-task three-scenario suite for data analysis, daily travel planning, and daily life.
- A hosted DeepSeek V4.1 Flash scenario run: data analysis 19 of 20, daily travel planning 20 of 20, and daily life 20 of 20.
- A historical local Qwen 2.5 14B comparison with 19 of 20 tasks completed in each scenario.
- Live DSH model and action validation on `0.2.1-rc.2` and `0.2.1-rc.3`.
- A DSH `0.2.2-rc.1` bundle patch. A hosted-provider web smoke passed with an explicit complete-ops second-turn recovery.
- Deterministic DSH `0.2.1-rc.2`, `0.2.1-rc.3`, and `0.2.1-rc.4` validation with a local Messages server.
- A self-contained DSH tarball with the core and adapter in the bundles.
- The first IUI-2 program kernel slice at `@intelligent-ui/core/program`. It has 16 primitives, a streaming compiler, local state, a DOM reconciler, and five deterministic scenes.
- Phase 9 mainline alignment. The core agent entry exports AG-UI events and A2UI 1.0 messages with domain catalog packs. It also exports a compact line compiler, a compact prompt, repair guidance, scoped grants, and a proactive trigger evaluator. See `specs/HOST-MATRIX.md` for host evidence.

## Completed

- The GitHub releases contain the six package tarballs.
- A signed-in DSH web profile passed a live model call and action update on `0.2.1-rc.2`.
- A signed-in DSH web profile passed the same live case on `0.2.1-rc.3`.
- A clean DSH profile installed the self-contained tarball. It passed the toolview and action test on rc.2, rc.3, and rc.4 without an exemption.

## Next tasks

### 1. npm release

- Confirm ownership of the `@intelligent-ui` scope.
- Confirm the npm credentials.
- Publish the six packages in dependency order.
- Install from the npm registry in a clean environment.
- Mark the registry install steps as supported.

### 2. Remaining live host checks

- The MCP Inspector simulator host passes end to end locally (connect, tool execute, Apps render). Recorded in `specs/HOST-MATRIX.md`.
- Run the MCP App in the reference chat product and Claude when accounts with quota are available. Both rows are blocked on accounts today.
- Run a signed-in DSH test for the current bundle when an account is available.
- Test the DSH adapter after each DSH upgrade.
- Record the host versions and results.

### 3. Benchmark results

- Run the 25 tasks with three models.
- Include at least one local model endpoint.
- Publish the model IDs, dates, and raw result files.
- Compare fence mode and tool mode.

## Later work

- IUI-2 Phase B: add an IUI-1 compatibility adapter and integrate one host adapter.
- IUI-2 Phase B: compare program prompt tokens and output success on deterministic fixtures.
- IUI-2 Phase C: add an opt-in sandbox escape hatch with a strict CSP and no default network.
- IUI-2 Phase C: add red-team fixtures for injection, prototype pollution, resource limits, and unsafe URLs.
- IUI-2 Phase D: migrate common IUI-1 layouts to primitives and recipes.
- IUI-2 Phase D: run a consented multi-participant review before preference claims.
- More host adapters.
- More tests for prompt injection and unsafe model output.

## Not planned

- New IUI-1 block types or block-specific CSS expansion.
- A hosted service.
- A component marketplace.
- A general-purpose chart editor.
- Collection of private user data.
