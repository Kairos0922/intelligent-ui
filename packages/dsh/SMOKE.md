# DSH live and replay smoke test

Date: 2026-10-27 (updated 2026-12-18 for DSH 0.3.0-rc.3 web and desktop checks)

Hosts: DeepSeek Harness Web `0.2.1-rc.2`, `0.2.1-rc.3`, and `0.2.1-rc.4`. DeepSeek Harness Web and Desktop `0.3.0-rc.3`. DeepSeek Harness Desktop `0.3.0-rc.2`.

Runtime: Node `v26.11.1`, Chromium through Playwright

Environment:

- Live runs: DSH `0.2.1-rc.2` and `0.2.1-rc.3` with adapter `0.2.1`, a temporary signed-in web profile, DeepSeek-V4.1-Flash, and Work details set to Verbose.
- Deterministic runs: DSH `0.2.1-rc.2` npm runtime, the installed `0.2.1-rc.3` application, and DSH `0.2.1-rc.4` npm runtime. These runs used the self-contained `@intelligent-ui/dsh@0.2.2` tarball, a local DeepSeek Messages server, and no account.
- Desktop live run: DSH `0.3.0-rc.2` with adapter `0.2.2`, the desktop profile, and DeepSeek-V4.1-Flash with Max reasoning.
- 2026-12-18 web live and desktop reopen: DSH `0.3.0-rc.3` with adapter `0.2.2` and DeepSeek-V4.1-Flash High (1214).

The package contains no credential, token, or session record. The sanitized evidence for the 2026-12-15 desktop run is in `specs/evidence/dsh-real-host/`.

## DSH 0.3.0-rc.3 web live and desktop reopen (2026-12-18)

Host: DeepSeek Harness web and desktop `0.3.0-rc.3`. The desktop app used Electron `44.11.5`, Chromium `152.0.7977.169`, and Node `24.22.3`.

Environment: `@intelligent-ui/dsh 0.2.2` from the rebuilt self-contained tarball, web and desktop profiles, and DeepSeek-V4.1-Flash High (1214).

The web turn fixed the P9-66 action-argument omission. The answer envelope example and DSH prompt now require complete action `args`. One controlled live prompt made one `render_iui` call, 2 model steps, and 0 validation issues in 62.3 seconds. It used 78,011 tokens versus 147,384 tokens for the P9-66 turn that made two calls.

The card had one properties block and a native 5-column by 6-row table with 0 overflow at 637px. It also had an h2 with a 7-item ordered list and 0 literal markers. The answer action pill was 44px high and cobalt. The partial-validation recovery branch did not run live. Deterministic tests cover its message and invalid-action drop.

The rebuilt tarball was then removed from and re-added to the desktop profile. Its `lib/index.js`, `lib/client.js`, and `package.json` hashes matched the repo build. The plugin page listed `@intelligent-ui/dsh` with its toggle on.

Launching the desktop app opened the stored web turn with 1 visible card. The table was native, 5 columns by 6 rows, with 0 overflow at 642px. The section held a 7-item ordered list and 7 properties were visible. The answer action pill was 44px high. The check made 0 new model calls.

Opening the stored session added one `session/end-seed` metadata event. One stale host sidebar session-reference console error appeared and did not affect the card.

Evidence is in `specs/evidence/dsh-real-host/dsh-0.2.2-p67-disk-cleanup-live.json` and `specs/evidence/dsh-real-host/dsh-0.3.0-rc3-desktop-p68.json`. Their PNG screenshots are in the same directory.

## DSH 0.3.0-rc.2 desktop compatibility (2026-12-15)

Host: DeepSeek Harness desktop `0.3.0-rc.2` with Electron `44.11.5` and Chromium `152.0.7977.169`.

Environment: desktop profile, adapter `0.2.2`, DeepSeek-V4.1-Flash, and Max reasoning.

The adapter peer ranges are `@deepseek-ai/dsh-tools >=0.2.2-rc.3 <0.4.0` and `@deepseek-ai/cordis >=4.1.0 <5.0.0`.

The desktop profile installed the self-contained tarball with `dsh plugin --profile desktop add`. The plugin page showed the running state. A source link was not used for this check. The linked package exposed local `0.2.2` host packages under Cordis `4.2` and failed with `cannot get property "root" without inject`.

One live travel prompt ran with explicit limits. The prompt asked for no images, no search, no files, no shell, and one `render_iui` call. It asked for a Shanghai to Hangzhou 3-day trip for 2 people in Chinese. The answer was to include a conclusion, key numbers, a 3-option form, a day-grouped timeline, and a budget table.

The turn used 52.4K tokens in 43.2 seconds. It made one `render_iui` call with 11 valid ops. DSH showed one model request retry notice. The envelope reported one invalid `copy_text` action with a missing text argument. The valid ops still rendered.

DSH mounted two tool views during the retry. The old client dedupe hid and destroyed the surviving view when the transient duplicate mounted first and unmounted last. The final DOM had one hidden wrapper with an empty mount and zero visible cards.

The client now uses `createSessionViewRegistry()` in `src/session-views.ts`. The registry keeps every host alive and picks the latest connected root by DOM order. When a transient view unmounts, the surviving card becomes visible. `tests/dsh-session-views.spec.ts` covers both cases.

After the plugin rebuild and profile reinstall, reopening the stored turn restored one visible card. This check made no new model call. The card had a form, a timeline, and a budget table. It had zero horizontal overflow and no console errors. The primary action measured 44px high with a 999px radius and the host accent fill.

A click on the second form option changed the selected row and the summary. The click made zero network requests and added no model turn. The visible text had no action envelope. The visible card count stayed at one.

A follow-up P9-60 fix in `packages/core/src/iui/md.ts` groups mixed label and list lines into real lists. Reopening the same stored turn showed two bullet lists with 4 and 3 items. Literal hyphen lines and numbered lines were 0. The check made no new model call. Evidence is in `specs/evidence/dsh-real-host/dsh-0.3.0-markdown-lists.json` and `specs/evidence/dsh-real-host/dsh-0.3.0-travel-lists.png`.

The evidence files are `specs/evidence/dsh-real-host/dsh-0.3.0-desktop.json`, `specs/evidence/dsh-real-host/dsh-0.3.0-travel-restored.png`, and `specs/evidence/dsh-real-host/dsh-0.3.0-travel-selected.png`.

Limits:

- The reopen check used stored `render_iui` meta ops from the single live turn.
- No new model call ran after the client fix.
- The form submit, answer action, and later model update were not rerun.
- The local interaction check covered one radio selection.
- This check covers one model, one prompt, and one host version.

## 2026-11-16 security update

The adapter now requires DSH `0.2.2-rc.3` and Cordis `4.1.0`. DSH 0.2.1 pins `zod 4.4.3`, which is affected by [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). DSH 0.2.2-rc.3 pins `zod 4.6.6`, and the rc.3 dependency audit was clean when recorded. A later `picomatch` advisory now affects Vite. This tree does not upgrade dependencies.

Build, typecheck, the 78 Node tests, and the three Playwright tests pass. The earlier live and deterministic records used older hosts. The 2026-11-18 pass smoke below used rc.3.

## Why DSH rejected 0.2.0

DSH reads each `@deepseek-ai/dsh` or `@deepseek-ai/dsh-*` peer range. It compares the range with the runtime version and includes prerelease versions. Version 0.2.0 declared `@deepseek-ai/dsh-tools` `0.2.1-rc.2` exactly. That range does not include `0.2.1-rc.3`. DSH stops the profile resolution before it loads the plugin. The exact-version exemption is the only override.

Version 0.2.1 changed the peer to `>=0.2.1-rc.2 <0.3.0`. DSH accepts rc.2, rc.3, and rc.4 without an exemption. The install log has no `incompatible` or `exemption` message.

The current DSH peer range is `>=0.2.2-rc.3 <0.4.0`. The current Cordis peer range is `>=4.1.0 <5.0.0`. The 0.2.1 line is no longer supported because DSH 0.2.1 pins `zod 4.4.3`, which is affected by GHSA-mrhx-c7xc-m3w5. DSH 0.2.2-rc.3 pins `zod 4.6.6`.

## Result

The table shows the deterministic runs with `@intelligent-ui/dsh@0.2.2` on each host.

| Case | rc.2 | rc.3 | rc.4 |
|---|---|---|---|
| The tarball installs without an exact-version exemption | Pass | Pass | Pass |
| A clean profile installs without a registry copy of core or adapter | Pass | Pass | Pass |
| The model returns a `render_iui` call | Pass | Pass | Pass |
| The keyed toolview renders tabs and stats | Pass | Pass | Pass |
| The initial stats value is `Option A` | Pass | Pass | Pass |
| A real tab click sends one `[iui-action]` message | Pass | Pass | Pass |
| The action uses `blockId` `final-tabs` | Pass | Pass | Pass |
| The next call uses the same block IDs | Pass | Pass | Pass |
| The stats value changes to `Option B` | Pass | Pass | Pass |
| Browser console errors | None | None | None |

The tab click sent this message:

```json
{"action":"select","blockId":"final-tabs","blockType":"tabs","answerId":"a1","payload":{"value":"Option B"}}
```

The initial and final calls reported six valid IUI ops in every run. The model used `final-tabs` and `final-stats` in the initial call and the update call.

## Live signed-in runs

The live runs used adapter `0.2.1` and DeepSeek-V4.1-Flash. Each run made one real tab click. The toolview and action rows passed on both hosts.

The rc.3 model made one malformed markdown op. The validator returned one issue and kept the other five ops. The model corrected the op in a second call. The final view was correct. The rc.2 model made no malformed op.

## Deterministic runs

The deterministic runs used adapter `0.2.2` and a local DeepSeek Messages server. The server returned six valid ops with `final-tabs` and `final-stats`. A Playwright click on Option B sent the action message. The next request contained the same block IDs and `Option B` in the stats block. The tool list contained `render_iui`.

A clean `DSH_HOME` installed the tarball without a registry copy of `@intelligent-ui/core` or `@intelligent-ui/adapter`. The server bundle includes the core validator. The client bundle includes the core and the adapter.

Each run made five Messages requests: the initial prompt, the tool result, the action, the next tool result, and the final update. Each run had one action turn and one unique action message. The browser console and the network log had no error.

## Visibility

DSH folds completed work steps in its default Work details mode. An earlier live run rendered the interface, but the tool row had zero height after the turn completed.

The final runs set `transcriptView: verbose` in the profile patch. The keyed tool row stayed visible, and the real tab click worked. The install steps in [README.md](README.md) include this setting.

## Synthetic replay

The synthetic replay test from version 0.2.0 still passes in light and dark themes. It covers:

- Keyed toolview replay.
- The no-meta fallback.
- A tool call without a result.
- The matrix, code, formula, and flashcard blocks.
- Tab and chip actions.
- Theme changes.
- Hot module replacement removal and restore.

## Hosted-provider acceptance (2026-11-13)

This run used DSH Web `0.2.2-rc.1`, `@intelligent-ui/dsh` `0.2.2`, Node
`v26.11.1`, Playwright `1.64.1`, Google Chrome `157.0.8103.51`, and the
DeepSeek OpenAI-compatible API. The model id was `deepseek-flash`. DeepSeek
currently serves that alias with `DeepSeek-V4.1-Flash-1017`.

The Playwright smoke drove the real web UI:

- The first `render_iui` call rendered the table and tabs toolview.
- The `save_note` action opened the host confirmation dialog.
- Cancel closed the dialog, did not write `localStorage`, and did not add a tool row.
- Confirm wrote exactly one note and sent an `[iui-action]` message to the session.
- The model's automatic `[iui-action]` turn answered in prose, not with a tool call.
  The pre-registered smoke protocol then sent the exact complete replacement ops
  as a user message. The model called `render_iui`, and the replacement rendered
  with `copy_text`.
- The deliberately invalid op was refused by the model before it called
  `render_iui`. No invalid tool row was created. The previous valid interface
  stayed available, so the host was not stuck.
- The final UI still had one usable `copy_text` action. The browser console had
  no errors.

This passes the host interaction path with an explicit complete-ops recovery.
It does not show autonomous second-turn model compliance, and it does not
exercise the validator with an actual malformed tool call from this model. The
DSH protocol tests cover the validator path without a model.

## Pass host path (2026-11-13)

Stage 1b adds a travel-pass host path. It is separate from the hosted-provider
smoke above.

- A standalone test issuer (`tools/test-issuer/server.mjs`) signs payloads with
  an in-process Ed25519 key. The private key never enters the browser.
- The DSH pass controller fetches `/config` and `/pass`, verifies the signature,
  stores a sealed snapshot in IndexedDB, and exposes a host attestation.
- A Playwright test opened a real browser page, verified the live feed, reopened
  the pass through a new offline host, checked the sealed stale snapshot, forced
  a slow-issuer timeout back to that snapshot, refreshed to a changed gate, and
  then checked revoked and invalid feeds.
- The SDK self-test renders the pass block, opens the QR dialog, emits a
  `refresh` block action, repaints to revoked, and shows a stale notice.
- URL QR payloads and `open_issuer_link` require an exact `https` origin from
  the host allowlist. The block disables the code when the policy rejects it.
- Refresh and verification actions use the action runtime. A timeout enters
  reconciliation without an automatic retry.
- Account sign-out, session disposal, and plugin unload clear sealed snapshots,
  the HMAC key, in-memory pass data, and the action ledger. A hosted account
  sign-out event path was added after the first live sign-out exposed a
  session-only gap, and was later rechecked with a real isolated account UI
  sign-out.
- Node tests cover Ed25519 verification, HMAC tamper detection, validator
  rejection, allowlist behavior, clear-during-refresh, the DSH controller, and
  the account sign-out/session-disposal cleanup wiring.

## Hosted DSH pass smoke (2026-11-18) and sign-out recheck (2026-11-19)

This run used DSH Web `0.2.2-rc.3`, the `0.2.2` adapter with the cleanup
follow-up, Google Chrome through Playwright, and the local test issuer. The
hosted model was DeepSeek-V4.1-Flash under DeepSeek Account. The model called
`render_iui` with the exact pre-registered pass ops.

- The pass rendered `verified` / `live`. Show code opened the QR dialog.
- A stale copied feed (signature preserved, `staleAfter` moved to the past)
  produced `Snapshot`, a stale notice, and the conclusion freshness warning.
- `revoked` disabled the QR and showed the danger notice. `invalid` showed the
  invalid notice.
- A slow issuer produced the refresh timeout path with exactly one `/pass`
  request and no automatic retry. The host kept the sealed snapshot.
- Restoring the normal feed refreshed the latest pass to `verified` / `live` and
  removed the conclusion warning.
- The first live account sign-out showed that the earlier `session/disposed`
  binding did not run. The fix listens to the documented `account-ui/change`
  signed-out state.
- A 2026-11-19 follow-up used a real hosted account UI sign-out in an isolated
  `HOME`/`DSH_HOME` profile. The mounted pass block changed to the
  `pass-cleared` notice, IndexedDB snapshots/meta went from 1/2 to 0/0, and the
  account became signed out. Restoring the same credential signed the account
  in again. The pass reloaded `verified` / `live` from the test issuer with only
  a fresh snapshot.
- Browser console errors: 0.

The 2026-11-19 run suppressed the remote provider revocation with a test-only
patch in the disposable DSH runtime so the real account token stayed valid.
It therefore proves the local hosted sign-out cleanup and re-login state, not a
provider-side revocation or a fresh device authorization. The earlier
post-fix event-path check, which emitted the same signed-out state through a
temporary client test plugin, had cleared 8 mounted blocks. A hosted
`session/disposed` was not produced by this profile.

This is **hosted pass-path and cleanup evidence only**. There is no real
airline, Google Wallet, Apple Wallet, or airport scanner. The issuer-gate
override and the remaining conformance gaps are recorded in
[`specs/STAGE-1B-IMPLEMENTATION-PLAN.md`](../../specs/archive/STAGE-1B-IMPLEMENTATION-PLAN.md).

The sanitized evidence is in
[specs/evidence/pass-host.json](../../specs/evidence/pass-host.json).
Screenshots, the temporary DSH runtime, and the copied account credential
stayed in a local temporary directory, which is not committed and was removed
after the run. The original `~/.dsh` profile was not modified. The repository
contains no credential or route token.

## Limits

- The deterministic runs used a local server, not a signed-in model. They check the DSH protocol, tool registration, toolview, and action path. They do not measure model compliance.
- The live runs used one model and one click for each host version. They do not cover every block or model.
- The rc.3 live model made one malformed op and corrected it. Another model can make a different error.
- The 0.2.x smoke tests check the DSH web profile only. The 2026-12-15 check covers the DSH desktop profile.
- DSH `0.2.1-rc.2`, `0.2.1-rc.3`, and `0.2.1-rc.4` are release candidates. DSH `0.2.2-rc.3` is also a release candidate. A hosted pass web smoke was recorded on rc.3 on 2026-11-18. The older signed-in table/tabs runs used the 0.2.1 line. Run the tests after each DSH upgrade.
- The smoke runs kept full session records in local temporary directories. The repository holds only sanitized evidence in `specs/evidence/`.

## Test files

- The DSH package is in `packages/dsh/`.
- The install steps are in [README.md](README.md).
- The core test record is in [SDK.md](https://github.com/Kairos0922/intelligent-ui/blob/main/SDK.md).
