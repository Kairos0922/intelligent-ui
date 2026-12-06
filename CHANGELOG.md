# Changelog

All notable changes to this project are documented in this file.

## [Unreleased]

### Added

- AG-UI 1.0 event adapter in the core agent entry (`opsToAguiEvents`, interrupt and resume helpers) plus narrow `./agui` and `./a2ui` package entries.
- A2UI 1.0 message exporter (`opsToA2uiMessages`) with domain catalog packs for day plan, data analysis, and travel.
- Compact line-format compiler (`compileExpressLines`, `expressToOps`) that lowers short model lines to ops for the standard exporters.
- Compact prompt option and `IUI_SYSTEM_PROMPT_COMPACT` (3,263 characters against the 13,141 character default) and `repairPromptForIssues` for the validation-feedback retry loop.
- `del` op end to end (protocol, validator, compiler, prompt, text fallback, AG-UI and A2UI export).
- Visual density modes (`rich`, `simple`, `text`), reserved streaming layout heights, remote-image source chips, formula assumptions, input preservation across updates, and persistence disclosure.
- Scoped standing grants in four tiers with risk text, re-ask counting, and audit-derived receipts. Grants can come only from a user decision or a host setting.
- Scoped proactive trigger evaluator (`report`, `defer`, `suppress`) with quiet hours.
- HTTP MCP endpoint example (`npm run example:mcp:http`) for the reference chat product developer-mode probes, verified locally with MCP Inspector.
- Six-question Intelligent UI benchmark suite mirroring the the reference chat product hands-on set, with numeric assertions.

- The optional `answer` op adds answer-level locale, slots, actions, provenance, and assumptions. Answers without this op stay in legacy mode.
- The host capability manifest drives the prompt, the validator, and the answer action bar from one source.
- `createActionRuntime()` provides a host-side action state machine. It covers authorization, confirmation, idempotency, timeout, reconciliation, compensation, and an audit hash chain.
- The adapter forwards manifest-declared actions and answer actions. A rejected action handler reports to `onActionError`.
- Answer-level locale drives number, date, and currency formatting in the core runtime.
- The release workflow checks the tag, package versions, and tarball names.
- `npm run verify:spike` rebuilds the P0-1 pass spike, installs its matching Playwright Chromium, runs the 41-check evidence verification, and writes screenshots/JSON to a temporary directory. CI runs this command.
- `specs/PROTOCOL-SPEC.en.md` is an English translation of the Protocol Spec. The Chinese working draft remains available for cross-checking.
- A 60-task three-scenario suite covers data analysis, daily travel planning, and daily life. Each scenario registers 20 tasks and reports coverage on its own.
- The scenario runner supports validation-feedback repair calls, conservative JSON wrapping, interaction replay, per-scenario release gates, and a hosted DeepSeek OpenAI-compatible provider.
- The DSH adapter declares only `copy_text`, `open_link`, and `save_note`. It rejects undeclared actions and tells the model to resend a complete interface after an `[iui-action]` message.
- The DSH package carries a `dsh.bundle.patch` layer for the DSH `0.2.2` release line.
- The travel `pass` profile adds a host-verified boarding pass block, real QR rendering, Ed25519 issuer verification, a 24h sealed snapshot, and refresh/verification actions.
- Added the local test-issuer mock path for DSH travel-pass adapter development. GitHub tarball publish prep passes and NPM publishing remains paused.
- Added `specs/STAGE-2-ISSUER-INTEGRATION.md` for Stage 2 real-issuer readiness and outreaching criteria.
- Beachhead switched to Day plan on 2026-11-20 when the real-issuer Stage 2 gate was not met. Added `specs/DAY-PLAN-ARTIFACT-SPEC.md`.
- DSH declares `canVerifyPass: true` plus read-only `show_code`, `refresh`, `request_verification`, and `open_issuer_link` actions.
- A standalone test issuer signs payloads with an in-process Ed25519 key. The browser receives only the public key and signed feed.
- Pass refresh and verification actions run through `ActionRuntime`. A timeout enters reconciliation and is not retried automatically.
- The answer compiler marks the conclusion slot when a pass artifact is stale, unknown, unverified, invalid, or revoked. The marker is host-owned and is removed when the pass is live.

### Security

- URL QR payloads and `open_issuer_link` now require an exact `https` origin from the host allowlist. Opaque `IUI1:` payloads remain allowed. URL payloads without an allowlist entry are rejected.
- Account sign-out, session disposal, and plugin unload clear sealed pass snapshots, the HMAC key, in-memory data, and the action ledger. `clear()` invalidates in-flight loads, repaints after the first store wipe, and clears IndexedDB again after pending work settles. The DSH client observes the hosted `account-ui/change` signed-out state in addition to `session/disposed`.
- The DSH adapter now requires DSH `0.2.2-rc.3` and Cordis `4.1.0`. DSH 0.2.1 pinned `zod 4.4.3`, which is affected by [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). DSH 0.2.2-rc.3 pins `zod 4.6.6`, and the rc.3 dependency audit was clean when recorded. A later `picomatch` advisory now affects the Vite build toolchain. This follow-up does not upgrade dependencies.

### Fixed

- The validator removes model-provided operation and audit fields. Model provenance authority is forced to `claimed`.
- The runtime enforces the op limit and the answer byte limit for each answer.
- The `set` op sanitizes URL values and enforces the prop byte limit.
- A `set` op that replaces a travel-pass payload is validated like the initial block and is dropped when invalid.
- The pass block falls back to text when offline without a sealed snapshot, and does not render PDF417/Aztec payloads as QR codes.
- A pass block mounted before sign-out now shows a cleared state instead of model payload after the host epoch changes.
- The DSH client now clears pass state on the hosted account `account-ui/change` signed-out state. The earlier session-only binding did not run on a real account sign-out.
- The conclusion slot gets a visible stale/invalid marker when its pass artifact is not live. Model prose is not rewritten.
- Server-side validation uses the host-neutral catalog and does not import the DOM registry.
- The `inherit` theme follows the host dark marker and sets the color scheme on the surface.
- The runtime reports duplicate block IDs, unknown `set` targets, mount errors, and render errors.
- The React docs describe mount-only options correctly.
- The AI SDK predicate ignores unrelated dynamic tools.
- Tabs use `aria-selected` and keyboard navigation. Forms use unique radio group names. The map expand control updates `aria-expanded`.
- Lightbox dialogs are scoped to each runtime root and close on reset.
- The DSH client imports the core stylesheet through the package export.
- The release tarball audit permits CJK only inside generated locale payloads. Package docs and source remain English-only.

### Tested

- A hosted DeepSeek `deepseek-flash` run (served by `DeepSeek-V4.1-Flash-1017`) completed 19 of 20 data-analysis tasks, 20 of 20 daily-travel tasks, and 20 of 20 daily-life tasks. Each scenario passed its own 90% gate. Overall was 59 of 60.
- The DSH hosted-provider web smoke passed on `0.2.2-rc.1` with `deepseek-flash`. The second turn used an explicit complete-ops recovery. The invalid-op attempt was refused before the tool call.
- A historical local Ollama `qwen2.5:14b` run completed 19 of 20 tasks in each scenario. The local model was deleted after the run.
- The reference fixture completed 60 of 60 tasks. This is contract coverage, not model coverage.
- The pass profile tests cover Ed25519 verification, HMAC snapshot seals, and stale/revoked snapshots in IndexedDB. They also cover the QR dialog, DSH manifest actions, a live test issuer, URL QR/link allowlists, clear-during-refresh, and ActionRuntime timeout reconciliation. No real issuer or Wallet was used.
- The conformance follow-up passed 78 Node tests, 30 SDK browser self-tests, and 3 Playwright tests. The pass-host browser test verifies that clear leaves no snapshot or HMAC key in IndexedDB.
- A hosted DSH `0.2.2-rc.3` pass smoke used DeepSeek Account / DeepSeek-V4.1-Flash and the local test issuer. It covered live/verified rendering, the QR dialog, stale snapshot plus warning, revoked, invalid, slow refresh timeout, and recovery to live. The slow refresh made one `/pass` request with no retry. Console errors: 0.
- The first hosted account sign-out exposed that the earlier `session/disposed` binding did not clear pass state. The fix listens to the documented `account-ui/change` signed-out state. A post-fix hosted event-path check cleared 8 mounted pass blocks and changed IndexedDB from 1 snapshot / 2 metadata records to 0 / 0.
- A 2026-11-19 isolated hosted DSH `0.2.2-rc.3` run performed a real account UI sign-out. The pass block changed to the `pass-cleared` notice, IndexedDB snapshots/meta went from 1/2 to 0/0, and console errors were 0. Restoring the same credential signed the account in again. The pass reloaded `verified` / `live` with only a fresh snapshot. A test-only patch in the disposable runtime suppressed remote provider revocation so the real token was not consumed. A fresh device authorization, remote provider revocation, and a hosted `session/disposed` were not exercised.
- The DSH `0.2.2-rc.3` dependency update passed build, typecheck, 64 Node tests, and 2 Playwright tests on 2026-11-16. The 2026-11-18 hosted pass smoke above used rc.3.

## [0.2.2] - 2026-10-28

This is a source release. The packages are not published on npm.

### Changed

- The DSH adapter keeps support for DSH `0.2.1-rc.2` and `0.2.1-rc.3` and adds validated support for `0.2.1-rc.4`.
- The DSH package is self-contained. The server bundle includes the core validator. The client bundle includes the core and the adapter. A clean profile installs the tarball without a registry copy of `@intelligent-ui/core` or `@intelligent-ui/adapter`.
- The DSH peer range stays `@deepseek-ai/dsh-tools` `>=0.2.1-rc.2 <0.3.0`.

### Fixed

- DSH `0.2.1-rc.2`, `0.2.1-rc.3`, and `0.2.1-rc.4` accept the adapter without an exact-version exemption. DSH compares the runtime version with the peer range and includes prerelease versions. Version 0.2.0 declared `0.2.1-rc.2` exactly. Version 0.2.1 and later use a range.

### Tested

- DSH `0.2.1-rc.2`, `0.2.1-rc.3`, and `0.2.1-rc.4` passed a deterministic web test with a local DeepSeek Messages server and the self-contained tarball.
- Each test rendered tabs and stats, sent one `[iui-action]`, and called `render_iui` again with the same block IDs. The stats value changed from `Option A` to `Option B`.
- The browser console and the network log had no error.
- The tests did not use a signed-in account.

## [0.2.1] - 2026-10-26

This is a source release. The packages are not published on npm.

### Changed

- The DSH adapter supports DSH `0.2.1-rc.2` and `0.2.1-rc.3`.
- The DSH peer range is now `@deepseek-ai/dsh-tools` `>=0.2.1-rc.2 <0.3.0`.
- The DSH install steps set Work details to Verbose. This setting keeps the keyed tool row open after a turn.

### Fixed

- DSH `0.2.1-rc.3` accepts the adapter without an exact-version exemption.

### Tested

- A signed-in DSH web profile passed a live model call and an action update on `0.2.1-rc.2`.
- A signed-in DSH web profile passed the same case on `0.2.1-rc.3`.
- Both tests used DeepSeek-V4.1-Flash and one real tab click.
- The model called `render_iui` again with the same block IDs and the stats block changed.

## [0.2.0] - 2026-10-25

This is a source release. The packages are not published on npm.

### Added

- Host-neutral core runtime with the IUI-1 protocol.
- Thirty general-purpose blocks.
- `matrix`, `code`, `diff`, `fileTree`, `formula`, and `flashcards` blocks.
- State path updates for supported blocks.
- `@intelligent-ui/adapter` host layer.
- React, Vercel AI SDK, MCP Apps, and DeepSeek Harness adapters.
- Self-contained MCP App HTML file.
- Model prompt and `render_iui` tool contract.
- Validation, repair, and safe URL checks.
- MDX-free benchmark with 25 tasks and a mock provider.
- GitHub source build and local tarball install.

### Changed

- The tool name is `render_iui` in all layers.
- The default prompt and tool catalog exclude demo blocks.
- The core package is host-neutral.
- Documentation uses ASD-STE100 Simplified Technical English.
- The public source and packages contain no product-specific shell, branding, sample data, or copied media.
- Package builds omit source maps.

### Fixed

- Calendar state update keeps its custom `select` action.
- Replayed DSH tool rows fall back to tool arguments without presentation metadata.
- Advanced block layouts use mobile and dark theme rules.
- Diff line numbers reset at each hunk.

### Security

- The MCP App makes no network request by default.
- The validator removes dangerous keys and unsafe URLs.
- The release audit checks repository content, tarball content, and source maps.
- `recon/`, browser profiles, and third-party assets stay out of the repository and packages.
- The public repository does not contain the three unlicensed demo blocks.
- The MIT License does not cover local research or third-party assets.

## [0.1.0]

Initial internal prototype. This version is not supported.
