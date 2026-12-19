# @intelligent-ui/dsh

DeepSeek Harness (DSH) adapter for Intelligent UI. It registers the `render_iui` tool, gives the model the IUI-1 rules, and renders the result as a keyed tool row in the DSH client.

- Host: DSH `0.3.0-rc.3` web and desktop profiles are the current verified line. The peer range accepts `@deepseek-ai/dsh-tools` versions from `0.2.2-rc.3` up to `0.4.0` and `@deepseek-ai/cordis` versions from `4.1.0` up to `5.0.0`. The lower DSH bound keeps the `zod 4.6.6` fix for [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). Earlier hosted web smoke passed on `0.2.2-rc.1` with an explicit complete-ops second-turn recovery. See [SMOKE.md](SMOKE.md).
- Runtime: DSH supplies React.
- Package entries: `.` for the server and `./client` for the browser. The `dsh.client` field declares the client entry.
- Package contents: one self-contained tarball. The server bundle includes the core validator. The client bundle includes the core and the adapter. The package has no npm runtime dependency on `@intelligent-ui/*`.

**Status:** Version 0.2.2 is a source release. The package is not on npm.

## Function

- A `render_iui` tool validates and cleans each op with the core validator.
- A capability manifest declares only read (`copy_text`, `open_link`, `show_code`, `refresh`, `request_verification`, `open_issuer_link`, `show_task`, `open_calendar`, `request_notification`, `host_conflict_report`) and reversible (`save_note`, `complete_task`, `set_reminder`) actions. Reversible actions must opt into confirmation. Irreversible actions are never declared.
- The travel `pass` profile verifies Ed25519 issuer signatures in the host. Model-supplied trust fields never control the badge or QR. Sealed snapshots use IndexedDB and a non-extractable HMAC key.
- A system prompt section tells the model when to render an interface and how to answer an `[iui-action]` message. Every render is a complete replacement. The model is told to resend all blocks with stable ids, never a patch or delta op. Answer actions must include the `args` fields required by the capability manifest.
- The tool result tells the model to retry with a complete interface only when zero valid ops rendered. When some ops render, it says the interface is visible and forbids another `render_iui` call in that turn. Actions with invalid arguments are dropped before rendering.
- A keyed `tool.call.toolview` reads ops from `presentationMeta`.
- A replay without `presentationMeta` reads the ops from the tool arguments.
- A theme bridge maps the `body[data-ds-dark-theme]` marker and the DSH tokens to the core.
- A block action, suggestion chip, or form button returns as one `[iui-action]` user message in the same session.
- Answer actions are confirmed by the core runtime's dialog before `onAction`. A declared block action that needs confirmation uses a host dialog. Cancelling leaves the interface unchanged.

The adapter sets no global CSS reset and makes no network request at render time.

## Install

The adapter supports the DSH web profile and the DSH desktop profile. Replace `web` with `desktop` in the profile flag when you install for the desktop app.

### 1. Install the package

Use the DSH tarball from the GitHub release. For DSH `0.3.0` desktop, use this self-contained tarball. A source link can expose local `0.2.2` dependencies to Cordis `4.2` and block plugin startup.

```bash
dsh plugin --profile web add /absolute/path/to/intelligent-ui-dsh-0.2.2.tgz
```

For the desktop app:

```bash
dsh plugin --profile desktop add /absolute/path/to/intelligent-ui-dsh-0.2.2.tgz
```

The tarball is self-contained. It installs without a registry copy of `@intelligent-ui/core` or `@intelligent-ui/adapter`.

On older DSH hosts, you can build the repository and link the source package:

```bash
git clone https://github.com/Kairos0922/intelligent-ui.git
cd intelligent-ui
npm ci
npm run build
dsh plugin --profile web add link:/absolute/path/to/intelligent-ui/packages/dsh
```

`dsh plugin` uses pnpm inside `$DSH_HOME/profiles/<profile>`. The link uses the built `lib` directory.

The package name command works after npm publication:

```bash
dsh plugin --profile web add @intelligent-ui/dsh
```

### 2. Let the bundle patch add the plugin

DSH `0.2.2` and later release lines read the `dsh.bundle.patch` field in the package. The field appends `@intelligent-ui/dsh` to `dsh.profile.bundles` in `$DSH_HOME/profiles/<profile>/package.json`. Check that the list contains the package. If it does not, add it:

```json
{
  "dsh": {
    "profile": {
      "bundles": [
        "@deepseek-ai/dsh-base",
        "@deepseek-ai/dsh-web-app",
        "@intelligent-ui/dsh"
      ]
    }
  }
}
```

For older hosts, or when you use an overlay, add the plugin to `$DSH_HOME/profiles/<profile>/cordis.patch.yml`:

```yaml
- insert:
    - id: intelligent-ui
      name: "@intelligent-ui/dsh"
```

The `- insert:` wrapper is necessary. Use the package name, not an absolute path. DSH finds the client entry in the profile `node_modules`.

To keep the tool row visible after a turn, set Work details to Verbose:

```yaml
- id: ui-chat
  name: "@deepseek-ai/dsh-client-ui-chat"
  config:
    transcriptView: verbose
```

If the file already has a `ui-chat` item, add `transcriptView: verbose` to that item. Do not add a second item with the same id.

### 3. Restart DSH

Restart the web app or the desktop app after the install.

Ask for an interface, for example:

> Compare MCP and the AI SDK for local agents in an interactive card with tabs.

The model must call `render_iui`. DSH shows one keyed tool row. With Work details set to Verbose, the interface stays visible after the turn. In other modes, DSH can fold completed tool rows.

## Action format

A block action for a declared host action returns this shape:

```json
{"action":"complete_task","blockId":"day-plan","blockType":"taskList","payload":{"taskId":"task-1"}}
```

A suggestion chip or form button returns this shape:

```json
{"action":"prompt","answerId":"a1","payload":{"text":"Compare the costs"}}
```

A filter bar submit or Clear sends plain user text with the query and selected values, for example `Search: West Lake · area: Lakeside`. The text never carries an action envelope.

An Answer Envelope action returns its name, id, and arguments:

```json
{"action":"save_note","answerId":"a1","payload":{"title":"Q4 review","body":"Revenue +12%"}}
```

`save_note` is reversible and asks for confirmation. The core shows the confirmation dialog before `onAction`. Cancelling sends nothing and leaves the current interface unchanged. `copy_text` and `open_link` are read-only and do not ask. The DSH adapter never declares an irreversible action.

A pass interaction returns a block action or an Answer Envelope action. `show_code` opens the QR dialog locally. `refresh` and `request_verification` run through the action runtime. A timeout enters reconciliation and is not retried automatically.

## Day plan host integration

Day plan Blocks emit the host actions declared by the DSH manifest: `show_task`, `complete_task`, `open_calendar`, `set_reminder`, `request_notification`, and `host_conflict_report`.

DSH validates and forwards them as `[iui-action]` messages. DSH also exports `createDshDayPlanHost()`, `applyDayPlanPatch()`, `createLocalStorageDayPlanStorage()`, and `applyOfflineQueue()`.

The host keeps tasks in provided storage, marks user-complete actions done, applies user/model/derived conflicts, and merges queued user patches. `applyOfflineQueue()` accepts `sequence` values and returns the task list in sequence order. Core validates Day plan payloads, redacts/expires PII, computes overdue state with `reconcileDayPlanTasks()`, and exports `filterDayPlanTasks()` for status/priority/search filtering with default limit 20. DSH `openTask()` focuses row and `openCalendar()` dispatches calendar event. Host-side richer storage, calendar execution, and production a11y execution remain host responsibilities.

`open_issuer_link` accepts only an allowlisted `https://` origin. URL QR payloads use the same host allowlist. Opaque `IUI1:` payloads do not need a domain. None of these actions writes a wallet, sends a message outside the session, or performs an irreversible write.

On the hosted `account-ui/change` signed-out state, `session/disposed`, and plugin unload, the adapter clears sealed snapshots, the HMAC key, in-memory pass data, and the action ledger. The DSH account sign-out is the normal hosted boundary. Session disposal covers deployments that expose it.

The DSH host controller reads an optional browser global before it loads:

```js
window.__IUI_PASS_ISSUER__ = {
  url: "http://127.0.0.1:4319",
  allowedOrigins: ["https://issuer.example"],
};
```

`allowedOrigins` is an exact-origin, https-only allowlist for URL QR payloads and `open_issuer_link`. A configured https issuer URL adds its own origin automatically. If no origin is allowed, URL payloads are rejected. Opaque `IUI1:` payloads still render.

`npm run issuer:test` starts the Stage 1b test issuer. It is a self-built test feed, not a real airline or wallet issuer. With no issuer configured, a pass stays `unverified` and cannot claim a verified badge.

The next user message contains one line with the `[iui-action]` prefix. The model must resend the complete interface with a new `render_iui` call and the same block ids. A delta or `set` op is rejected. The tool result tells the model to retry with a complete interface.

## Mock development path

For local adapter development, set `window.__IUI_PASS_ISSUER__` to the local test issuer before the DSH client loads:

```js
window.__IUI_PASS_ISSUER__ = {
  url: "http://127.0.0.1:4319",
};
```

Start it with `npm run issuer:test`. It supports `normal`, `gate-change`, `revoked`, `invalid`, and `slow`. It is a mock for the pass adapter contract, not a real airline, wallet, or issuer.

## Test status

On 2026-12-15, a real-host desktop check passed on DSH `0.3.0-rc.2` with adapter `0.2.2` and DeepSeek-V4.1-Flash. The live travel turn made one `render_iui` call with 11 valid ops. DSH mounted overlapping tool views during a host retry. The client registry in `src/session-views.ts` keeps the older host alive and restores the surviving card when the transient view unmounts.

On 2026-12-18, the rebuilt 0.2.2 tarball was reinstalled in the desktop profile and opened on DSH `0.3.0-rc.3`. The stored disk-cleanup turn showed one visible card with a native table, a heading list section and an answer action pill. No new model turn ran. A live web turn on the same line used one `render_iui` call and 78.0K tokens after the action-argument and partial-validation fixes.

Reopening the stored turn restored one visible card with no new model call. A local radio selection changed the selected row and summary with zero requests and zero new turns. Read [SMOKE.md](SMOKE.md) and `specs/evidence/dsh-real-host/dsh-0.3.0-desktop.json` for the evidence and limits.

A live signed-in test passed on DSH `0.2.1-rc.2` and `0.2.1-rc.3` with adapter `0.2.1`. A deterministic web test passed on DSH `0.2.1-rc.2`, `0.2.1-rc.3`, and `0.2.1-rc.4` with the self-contained `0.2.2` tarball and a local DeepSeek Messages server. The tests cover:

- A `render_iui` call that returned tabs and stats.
- The keyed toolview.
- A real tab click that sent `[iui-action]`.
- A second call with the same block IDs.
- The updated stats block and no console error.

The live tests used DeepSeek-V4.1-Flash. Each run made one click. A model can make a malformed op. The validator keeps the valid ops and reports the issue.

On 2026-11-13, a hosted-provider web smoke passed on DSH `0.2.2-rc.1` with adapter `0.2.2` and `deepseek-flash` (served by `DeepSeek-V4.1-Flash-1017`). It covered the first render, cancel and confirm, the `[iui-action]` message, and a second complete interface. The model's automatic action turn answered in prose. The pre-registered protocol then sent the exact complete ops as a user message. That call rendered the replacement.

On 2026-11-16, the dependency tree moved to DSH `0.2.2-rc.3` and Cordis `4.1.0`. At that time, the update passed build, typecheck, 90 Node tests, and 5 Playwright tests. The rc.3 dependency audit was clean when recorded. A later `picomatch` advisory now affects the Vite build toolchain, and this tree does not upgrade dependencies. A hosted pass smoke on rc.3 was recorded on 2026-11-18.

A deliberately invalid op was refused by the model before the tool call. The previous valid interface stayed usable. The sanitized record is in [specs/evidence/dsh-smoke.json](https://github.com/Kairos0922/intelligent-ui/blob/main/specs/evidence/dsh-smoke.json).

The deterministic tests used the self-contained tarball in a clean profile. They did not use an account. They check the DSH protocol, tool registration, toolview, and action path. They do not measure model compliance.

The synthetic replay test also passes in light and dark themes. It covers keyed toolview replay and the no-meta fallback. It also covers the matrix, code, formula, and flashcard blocks, tab and chip actions, theme changes, and hot module replacement cleanup.

Read [SMOKE.md](https://github.com/Kairos0922/intelligent-ui/blob/main/packages/dsh/SMOKE.md) for the test record.

## Remove the adapter

1. Remove the `intelligent-ui` item from `cordis.patch.yml`.
2. Run `dsh plugin --profile <profile> remove @intelligent-ui/dsh` with `web` or `desktop`.
3. Restart DSH.

An old session uses the generic DSH tool row. The adapter removes its stylesheet, React roots, and theme listeners when the client plugin unloads.

## Compatibility

- The verified host line is DSH `0.3.0-rc.3` on the web and desktop profiles. Earlier live and deterministic coverage remains on the `0.2.x` line.
- The `@deepseek-ai/dsh-tools` peer range is `>=0.2.2-rc.3 <0.4.0`.
- The `@deepseek-ai/cordis` peer range is `>=4.1.0 <5.0.0`.
- DSH 0.2.1 uses `zod 4.4.3`, which is affected by [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). DSH 0.2.2-rc.3 uses `zod 4.6.6`, so the adapter does not support the 0.2.1 line.
- DSH compares the runtime version with each `@deepseek-ai/dsh*` peer range and includes prerelease versions. Version 0.2.0 declared `0.2.1-rc.2` exactly. DSH rejected `0.2.1-rc.3` before it loaded the plugin. The current range starts at rc.3, so no exact-version exemption is necessary.
- DSH `0.3.0-rc.3` is a release candidate. Test the adapter after each DSH upgrade.
- Use the self-contained tarball for DSH `0.3.0` desktop installs. A source link can resolve local `0.2.2` host packages under Cordis `4.2` and fail with `cannot get property "root" without inject`.
- The package uses the DSH `tools`, `systemPrompt`, `slots`, and `sessions` services.
- The client uses the DSH `window.__ModuleLoader__` format and keeps React external.
- The `exports["./client"]` map must use the `default` condition.

## License

MIT. The three demo blocks, local research data, and third-party assets are not part of this package and are not covered by the MIT grant. Read [NOTICE.md](https://github.com/Kairos0922/intelligent-ui/blob/main/NOTICE.md).
