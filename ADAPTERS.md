# Host adapters

An adapter connects the host-neutral core to one host application. The adapter does three tasks:

1. It mounts the core runtime in a host container.
2. It maps host data and host theme values to the core.
3. It sends user actions back to the agent in one format.

The core does not contain a host DOM selector, a host event name, or a host theme variable.

**Status:** Version 0.2.2 is a source release. The packages are not on npm. Read [README.md](README.md) for the GitHub install steps.

## 1. Layers

```text
model output
    |
    v
@intelligent-ui/core       protocol, validation, blocks, agent contract
    |
    v
@intelligent-ui/adapter    action, theme, and lifecycle mapping
    |
    +--> @intelligent-ui/react
    +--> @intelligent-ui/ai-sdk
    +--> @intelligent-ui/mcp-apps
    +--> @intelligent-ui/dsh
    +--> your host adapter
```

A host adapter must not change the core protocol. It can select a data path, map theme tokens, and set an action policy.

## 2. Host matrix

| Host or protocol | Data path | Package | Status |
|---|---|---|---|
| MCP Apps | `render_iui` tool and `ui://` resource | `@intelligent-ui/mcp-apps` | Local MCP stdio test pass |
| React web application | `ops`, `wire`, or `source` prop | `@intelligent-ui/react` | Ready |
| Vercel AI SDK | Tool part from `render_iui` | `@intelligent-ui/ai-sdk` | Ready |
| DeepSeek Harness (DSH) | Keyed tool row | `@intelligent-ui/dsh` | Live model and action pass |
| Custom web host | Core runtime and adapter | `@intelligent-ui/adapter` | Ready |
| Plain text host | Markdown fallback | Core `opsToMarkdown()` | Ready |
| AG-UI frontend | AG-UI events with interrupt/resume, A2UI payloads as tool results | Core `./agent` (`opsToAguiEvents`), `./agui` and `./a2ui` entries | Ready (adapter level, simulator verified) |
| Open WebUI | Iframe and `postMessage` | None | Roadmap |

## 3. Adapter contract

A new adapter must answer these four questions:

| Question | Required result |
|---|---|
| Where does the answer go? | A host element for one answer surface. |
| How does data arrive? | A stream, a complete wire string, or a tool call. |
| How do theme values arrive? | A theme mode and a set of CSS variables. |
| Where do actions go? | A prompt or one `[iui-action]` message. |

The adapter can use `createIuiHost()` from `@intelligent-ui/adapter`. The adapter does not start a network request unless you pass a URL to `connect()`. The host decides where an action goes.

```ts
import "@intelligent-ui/core/styles.css";
import { createIuiHost, formatAction } from "@intelligent-ui/adapter";

const host = createIuiHost({
  container: document.querySelector("#answer"),
  theme: "inherit",
  onAction: (action) => {
    if (action.kind === "prompt") {
      sendToAgent(action.text);
      return;
    }
    sendToAgent(formatAction(action));
  },
});

await host.connect("/api/chat/stream");
```

### 3.1 Host API

```ts
interface IuiHost {
  ui: IntelligentUI;
  begin(): Answer;
  ingest(chunk: string | Uint8Array): void;
  end(): void;
  apply(ops: Op | Op[]): void;
  show(ops: Op[]): void;
  connect(source: StreamSource, options?: ConnectOptions): Promise<Answer>;
  reset(): void;
  setTheme(mode: ThemeMode): void;
  setTokens(tokens: Record<string, string>, replace?: boolean): void;
  destroy(): void;
}
```

`show(ops)` resets the answer, applies the ops, and ends the answer. Use it for a complete tool result.

### 3.2 Action shape

```ts
type IuiHostAction =
  | { kind: "prompt"; text: string; answerId?: string }
  | { kind: "block"; envelope: IuiActionEnvelope }
  | { kind: "action"; answerId?: string; actionId: string; name: string; args?: Record<string, unknown>; riskHint?: RiskLevel };
```

A `prompt` action is a suggestion chip, a form button, or other raw user intent. Send it as a normal user message.

A `block` action is a block interaction. Send `formatAction(action)`. It gives one line with the `[iui-action]` prefix. An empty-state action is a block action. The host supplies its label and action name through an `emptyState` resolver. The action name must be in the host manifest.

An `action` action is a model proposal from the Answer Envelope. The host must confirm and authorize it with `createActionRuntime()`. Send `formatAction(action)` only after the host accepts the action.

The action policy supplies a filter:

| Policy | Action that leaves the UI |
|---|---|
| `prompt` | Prompt actions only. |
| `agent` | Prompts, the `select`, `step`, `view`, and `filter` block events, and manifest-declared actions. This is the default. |
| `all` | All block events, including local events. |
| Function | The function selects each event. |

The `submit` event is not in the `agent` policy. A form sends a raw prompt on submit. If the adapter also sends the block event, the agent receives the same interaction two times.

A host action handler can return a `Promise`. The adapter sends a rejected promise to `onActionError`. Use this callback to show a visible error. The adapter also logs the error with `console.warn`.

The adapter keeps a local event in the UI unless the host selects a policy that sends it.

## 4. MCP Apps

MCP Apps is the cross-host path. One server helper registers the tool and one self-contained HTML resource.

```ts
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { createIuiServer } from "@intelligent-ui/mcp-apps";

const server = createIuiServer({
  name: "my-app",
  version: "1.0.0",
  include: ["card", "checklist", "tabs", "table", "chips"],
});

await server.connect(new StdioServerTransport());
```

The server supplies:

- The `render_iui` tool. The input is `{ ops: [...] }`. The tool returns `structuredContent.ops` and a Markdown fallback.
- The `ui://intelligent-ui/app.html` resource. The file contains the runtime, the adapter, the CSS, and the blocks. It makes no network request by default.
- The server `instructions` and the tool description. A tool-only host does not need a system prompt channel.

Use `registerIui(server, options)` to add the same items to an existing `McpServer`.

### 4.1 Action path

| UI event | MCP Apps call |
|---|---|
| Suggestion chip or form button | `ui/message` |
| `select`, `step`, `view`, or `filter` | `ui/update-model-context` when the host supports it, `ui/message` when it does not |
| Checkbox, copy, or local state | No call by default |

A block action goes to the model as an `[iui-action]` envelope. The model must update the block with a new `render_iui` call.

### 4.2 Theme path

The iframe reads `hostContext.theme` and `hostContext.styles.variables`. It maps host values to core `--iui-*` tokens. The background stays transparent. Set `prefersBorder: true` if the host must draw a border.

### 4.3 Content Security Policy

The iframe makes no network request by default. If a block uses a remote image, permit the image origin:

```ts
createIuiServer({
  csp: { resourceDomains: ["https://images.example.com"] },
});
```

Read [packages/mcp-apps/README.md](packages/mcp-apps/README.md) for all options.

## 5. React

```tsx
import "@intelligent-ui/core/styles.css";
import { IntelligentUI } from "@intelligent-ui/react";
import { formatAction } from "@intelligent-ui/adapter";

export function Answer({ ops, send }) {
  return (
    <IntelligentUI
      ops={ops}
      theme="inherit"
      onAction={(action) =>
        send(action.kind === "prompt" ? action.text : formatAction(action))
      }
    />
  );
}
```

The component accepts one of three data sources. The priority is `ops`, then `wire`, then `source`.

The component is safe with React StrictMode. It does not inject styles. The host must import `@intelligent-ui/core/styles.css`.

Read [packages/react/README.md](packages/react/README.md) for the property table and the imperative handle.

## 6. Vercel AI SDK

The AI SDK adapter renders a tool part from the `render_iui` tool.

Server:

```ts
import { iuiSystemPrompt, iuiTool } from "@intelligent-ui/core/agent";

const result = streamText({
  model,
  messages,
  system: iuiSystemPrompt({ mode: "tool" }),
  tools: { render_iui: iuiTool() },
});
```

Client:

```tsx
import "@intelligent-ui/core/styles.css";
import { IuiToolPart, isIuiToolPart } from "@intelligent-ui/ai-sdk";
import { formatAction } from "@intelligent-ui/adapter";

message.parts.map((part, index) =>
  isIuiToolPart(part) ? (
    <IuiToolPart
      key={index}
      part={part}
      theme="inherit"
      onAction={(action) => sendMessage({ text: formatAction(action) })}
    />
  ) : null
);
```

The package does not import the `ai` package. It accepts the structural tool-part shape. Read [packages/ai-sdk/README.md](packages/ai-sdk/README.md) for the tool states and the fallback options.

## 7. DeepSeek Harness

The DSH adapter supports the DSH web and desktop profiles. The verified host line is DSH `0.3.0-rc.2` on the desktop profile. The peer ranges are `@deepseek-ai/dsh-tools >=0.2.2-rc.3 <0.4.0` and `@deepseek-ai/cordis >=4.1.0 <5.0.0`. A hosted-provider web smoke passed with `deepseek-flash` using an explicit complete-ops second-turn recovery. Read [packages/dsh/SMOKE.md](packages/dsh/SMOKE.md) for the caveats.

The package is not on npm. Use the self-contained DSH tarball from the GitHub release. For DSH `0.3.0` desktop, use this tarball. A source link can expose local `0.2.2` host packages under Cordis `4.2` and block plugin startup:

```bash
dsh plugin --profile web add /absolute/path/to/intelligent-ui-dsh-0.2.2.tgz
```

For the desktop app:

```bash
dsh plugin --profile desktop add /absolute/path/to/intelligent-ui-dsh-0.2.2.tgz
```

On older hosts, you can use a link to the local source. The repository must have the build output:

```bash
cd /absolute/path/to/intelligent-ui
npm ci
npm run build
dsh plugin --profile web add link:/absolute/path/to/intelligent-ui/packages/dsh
```

Then add these items to `$DSH_HOME/profiles/<profile>/cordis.patch.yml` when the bundle patch does not add them. DSH `0.2.2` and later release lines read `dsh.bundle.patch` and append `@intelligent-ui/dsh` to `dsh.profile.bundles`:

```yaml
- insert:
    - id: intelligent-ui
      name: "@intelligent-ui/dsh"
- id: ui-chat
  name: "@deepseek-ai/dsh-client-ui-chat"
  config:
    transcriptView: verbose
```

Keep the other entries in the file. Use the package name, not an absolute path. DSH finds the client module in the profile `node_modules`.

The `ui-chat` item keeps completed tool rows open. If the file already has a `ui-chat` item, add `transcriptView: verbose` to that item.

Restart the web app or the desktop app after the install.

Ask for an interactive card, for example a laptop comparison with tabs. DSH must show one keyed tool row. A chip or a tab selection must return to the session as one `[iui-action]` message.

### 7.1 DSH status

On 2026-12-15, a real-host desktop check passed on DSH `0.3.0-rc.2` with adapter `0.2.2` and DeepSeek-V4.1-Flash. One live travel prompt made one `render_iui` call with 11 valid ops. DSH mounted overlapping tool views during a host retry. The client registry in `packages/dsh/src/session-views.ts` keeps the older host alive and restores the surviving card when the transient view unmounts.

Reopening the stored turn restored one visible card with no new model call. The card had a form, a timeline, and a budget table with zero horizontal overflow. A local radio selection changed the selected row and summary with zero requests and zero new turns. Evidence is in `specs/evidence/dsh-real-host/dsh-0.3.0-desktop.json`.

The synthetic replay test passes in light and dark themes. The test covers keyed toolview replay, the no-meta fallback, block actions, suggestion chips, and hot module replacement cleanup.

A live signed-in test passed on DSH `0.2.1-rc.2` and `0.2.1-rc.3`. It covers a real model call, a keyed toolview with tabs and stats, and a real tab click. It also covers a second model call with the same block IDs. The test used DeepSeek-V4.1-Flash and Work details set to Verbose.

A deterministic web test passed on DSH `0.2.1-rc.2`, `0.2.1-rc.3`, and `0.2.1-rc.4` with a local DeepSeek Messages server and the self-contained `0.2.2` tarball. It covers the same toolview and action path. It does not use an account and does not measure model compliance.

The adapter declares only read actions (`copy_text`, `open_link`, `show_code`, `refresh`, `request_verification`, `open_issuer_link`, and Day plan actions) and the reversible `save_note`. `save_note` requires confirmation. Every `render_iui` call is a complete replacement, and the model is told to resend all blocks with stable ids after an `[iui-action]` message. DSH `0.2.2` and later release lines add the plugin to the profile through `dsh.bundle.patch`.

Stage 1b adds the travel `pass` profile to the same host. DSH verifies Ed25519 signatures from the configured issuer, stores a sealed snapshot in IndexedDB, and disables the QR for revoked, invalid, or expired passes. URL QR payloads and issuer links require an exact `https` origin from the host allowlist. Refresh actions use the action runtime and reconcile a timeout without retrying. Session disposal clears sealed snapshots and the action ledger.

`npm run issuer:test` starts a self-built test issuer. No real airline or wallet issuer is connected.

Each live run made one click. The tests do not cover every block or model. The validator keeps the valid ops if a model makes a malformed op.

### 7.2 Travel pass: mock development path

Current Beachhead: **Day plan** (switched 2026-11-20 when the real-issuer Stage 2 gate was not met). Travel/pass remains mock/fallback. Day plan spec: [specs/DAY-PLAN-ARTIFACT-SPEC.md](specs/DAY-PLAN-ARTIFACT-SPEC.md).

For local travel-pass adapter development, point the DSH client at the local Stage 1b test issuer:

```js
window.__IUI_PASS_ISSUER__ = {
  url: "http://127.0.0.1:4319",
};
```

Start it with `npm run issuer:test` or `node tools/test-issuer/server.mjs --port 4319`. The mock returns a signed Ed25519 feed and supports `normal`, `gate-change`, `revoked`, `invalid`, and `slow`. Use it to exercise the adapter contract. It is not a real airline, wallet, or issuer.

GitHub-install publish preparation is:

```bash
npm run build
npm run pack:all
npm run audit:pack
npm run check:release -- --tarballs
```

NPM publishing remains paused in this checkout. The real Stage 2 issuer remains the acceptance gate.

### 7.3 Day plan host integration

DSH declares Day plan actions and validates/forwards their events.
DSH exports a minimal host integration and the offline helper accepts `sequence` values and returns the task list in order.
Host-completed tasks win over model/derived pending patches and core validates `taskList`/`reminder` payloads with PII helpers.
DSH `openTask()` focuses the task row and `openCalendar()` dispatches `iui-day-plan-calendar`.
DSH `requestNotification()` requests and delivers Web Notifications and emits denial events. Host-side calendar execution and richer storage remain host responsibilities.

Read [packages/dsh/README.md](packages/dsh/README.md) and [packages/dsh/SMOKE.md](packages/dsh/SMOKE.md).

## 8. Custom host

Use these three steps.

### 8.1 Mount the adapter

```ts
import "@intelligent-ui/core/styles.css";
import { createIuiHost } from "@intelligent-ui/adapter";

const host = createIuiHost({
  container: document.querySelector("#answer"),
  theme: "inherit",
  onAction: sendAction,
});
```

### 8.2 Select the data path

```ts
await host.connect("/api/chat/stream");
// or
host.show(opsFromToolCall(args).ops);
// or
host.ingest(ndjson);
```

### 8.3 Map host values

Map these host values to the adapter:

| Host value | Adapter option or method |
|---|---|
| Dark mode marker | `darkSelector` |
| Theme mode | `theme` |
| Host color tokens | `tokens` |
| Answer element | `container` |
| User action transport | `onAction` |

Do not add a host selector to a core block. Put the selector in the host adapter.

## 9. Action format

The action envelope is one line:

```text
[iui-action] {"action":"select","blockId":"c1","blockType":"tabs","payload":{"value":"MCP"}}
```

The fields are:

| Field | Use |
|---|---|
| `action` | The event name. |
| `blockId` | The block ID from the `comp` op. |
| `blockType` | The block type. |
| `answerId` | The answer ID from the runtime. |
| `payload` | Untrusted event data. |

Use `formatIuiAction()` and `parseIuiAction()` from `@intelligent-ui/core/agent`. A host can add the same envelope to a system prompt section. The default prompt already contains the response rules.

## 10. Theme rules

- Use `inherit` to follow the host dark marker when the host has a complete theme system.
- Use `auto` when the host follows the system color scheme.
- Set `darkSelector` when the host uses a dark marker other than `.dark` or `[data-theme="dark"]`.
- Map host tokens to `--iui-*` variables. Do not edit block CSS in a host adapter.
- Call `setTokens(tokens, true)` when the host sends a complete token map.
- Keep the answer background transparent when the host already supplies a card surface.

## 11. Security rules

- Treat all model output as untrusted input.
- Keep the MCP App iframe sandboxed.
- Set a Content Security Policy.
- Do not put a secret in a prompt, a tool result, or a block property.
- Do not send local UI state to the agent without a user action.
- Do not put `recon/`, browser profile data, or third-party assets in an adapter package.

Read [SECURITY.md](SECURITY.md).

## 12. AG-UI and A2UI adapters

The core agent entry maps ops to AG-UI 1.0 events and to A2UI 1.0 messages. A host that already speaks AG-UI can carry an Intelligent UI answer without a custom transport.

```ts
import { opsToAguiEvents, opsToA2uiMessages } from "@intelligent-ui/core/agent";

const events = opsToAguiEvents(ops, { threadId: "t1", runId: "r1", surfaceTarget: "page:hero" });
const messages = opsToA2uiMessages(ops, { surfaceId: "s1", target: "page:hero" });
```

Use `aguiInterruptEvent` when a run must wait for a human. Parse the resume payload with `parseAguiResume`. Use `surfaceTarget` and the A2UI `target` metadata when the surface belongs to a page region and not to the chat bubble. Use the `./agui` and `./a2ui` entries when the host needs only one adapter.

Scoped grants live in the action runtime. A covering grant authorizes without a prompt. The host owns grant storage through `createMemoryGrantStore()` or a persisted store with the same shape. Grants come only from a user decision or a host setting. Model output cannot create a grant.
