# Changelog

## Unreleased

- Adds an opt-in DSH travel planner with deterministic replanning and a local DSH Web acceptance test.
- Adds a private decision toolkit and an editable plan comparison playground.
- Adds a private MCP Apps server and view prototype with a text fallback.
- Adds explicit task-signal representation recommendations and a text rendering helper to core.
- Adds synthetic evaluation tasks, external result summaries, and local browser verification for the prototypes.

## 0.3.0

- Introduces the host-neutral `ViewEvent` contract for renderer input. Custom renderers must translate platform events into this contract.
- Adds a terminal renderer example and a DSH tool-view binding with streaming support.
- Exposes readonly, frozen primitive metadata and improves ESM declaration compatibility for NodeNext and Bundler consumers.
- Adds formatting, linting, package consumer checks, deterministic tests, and browser verification.

The protocol remains `IUI-2` and the IR schema remains `0.1.0`. See the [specification](specs/specification.md) for the contracts and verification limits.
