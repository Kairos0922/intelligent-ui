# Host Matrix (P9-17)

Versioned host evidence. Simulator results never prove real-host support.
Last updated: 2026-12-06.

| Host | Path tested | Status | Evidence / blocker |
|---|---|---|---|
| Fixture host (deterministic) | Day plan six-step conformance | pass (simulator) | `conformance/day-plan-loop.test.mjs` 6/6, `specs/evidence/day-plan-loop.md` |
| React example host | Day plan six-step conformance | pass (simulator) | Phase 7 record: React host passes all 6 steps, suite total 12 pass |
| DSH deterministic (rc.2, rc.3, rc.4) | Keyed toolview + `[iui-action]` replay | pass (recorded) | README test table; local Messages server, self-contained tarball |
| DSH hosted smoke (rc.1) | First render, confirm/cancel, second-turn update | pass with caveat | Second turn used explicit complete-ops recovery; model turn was prose-only. See `specs/SCENARIO-COVERAGE.md` section 4 |
| DSH hosted (rc.3 bundle) | Hosted-provider web smoke | blocked | No hosted record for rc.3; needs signed-in DSH profile session (user credential action) |
| Claude (MCP Apps) | Elicitation, `ui/update-model-context`, widget rendering | blocked | Needs Claude account + connector approval. Known host issues OPEN in anthropics/claude-ai-mcp (#1217 context silently dropped, #1360 model not told a widget rendered) |
| ChatGPT (MCP Apps) | Elicitation via MRTR, `updateModelContext`, display modes | blocked | Needs ChatGPT developer mode + tunnel. Community reports `updateModelContext` silently dropped in live iframes |
| AG-UI reference/simulator | Our `opsToAguiEvents` adapter output | pass (simulator) | `tests/agui.test.mjs`; not a third-party host run |
| A2UI official React renderer | Our `opsToA2uiMessages` output through official `MessageProcessor` + basic catalog in a real browser | pass (probe page, Playwright Chromium) | 2026-12-06: official PayloadValidator accepted text+card+ask messages after Card-child and UAX31 id fixes. Real Chromium rendered heading, card, and ask button with no console errors (probe page in temp dir, screenshot checked). Table (extension) component is dropped silently by the basic catalog and needs an extension catalog host |
| MCP Inspector v2.18.0 (official simulator host) | Full loop: servers list, connect (STDIO spawn and HTTP CLI), Tools execute, Apps render | pass (simulator host) | 2026-12-06 driven by Playwright: added server `node examples/mcp-server.mjs`, Connected (protocol 2025-11-25), Tools page shows render_iui, Execute Tool OK in 17 ms with structured ops output, Apps page opened the app and rendered dayList ("Trip plan / Day 1 / Old town") inside the sandbox iframe. HTTP mode verified separately via Inspector CLI (tools/list, tools/call, resources/list). This is the official simulator, not ChatGPT or Claude |

Rules: a row moves to "pass" only with a dated record naming host version,
adapter version, and model. Blocked rows name the exact credential or
approval needed. Re-run the affected rows after every host upgrade.
