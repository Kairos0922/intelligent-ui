# Intelligent UI SDK

Intelligent UI changes model output into an interactive answer surface. The core package is host-neutral. The adapter packages connect it to a host application.

This document uses ASD-STE100 Simplified Technical English. Read [docs/STE.md](docs/STE.md) for the rules.

**Status:** Version 0.2.2 is a source release. The packages are not on npm. Read [README.md](README.md) for the GitHub install steps.

## 1. Scope

The SDK has three parts:

| Part | Function |
|---|---|
| Core runtime | Compiles the IUI-1 stream and mounts blocks in a container. |
| Program kernel | Compiles Markdown, 16 primitives, state, and local events. |
| Agent contract | Supplies the system prompt, the `render_iui` tool, parsers, and validators. |
| Adapter layer | Maps core events to a host and sends actions in one format. |

The core runtime operates in a browser. The program kernel also operates in a browser. The agent entry point operates on a server or an edge runtime. The core runtime does not contain a chat shell, a sidebar, an input box, or host CSS selectors.

## 2. Install from GitHub

The repository is a monorepo. The root package is private. Build the package tarballs first:

```bash
git clone https://github.com/Kairos0922/intelligent-ui.git
cd intelligent-ui
npm ci
npm run build
npm run pack:all
```

Install the core package in your application:

```bash
npm install /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-core-0.2.2.tgz
```

For React, install the core, adapter, and React packages:

```bash
npm install /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-core-0.2.2.tgz \
  /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-adapter-0.2.2.tgz \
  /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-react-0.2.2.tgz
```

Read the package README for the MCP Apps, AI SDK, and DSH install steps. After the first npm release, you can use `npm install @intelligent-ui/core`.

## 3. Core quickstart

```ts
import "@intelligent-ui/core/styles.css";
import { createIntelligentUI } from "@intelligent-ui/core";

const ui = createIntelligentUI({
  container: document.querySelector("#answer"),
  theme: "auto",
  onPrompt: (text) => sendToAgent(text),
});

ui.ingest(
  '{"t":"p"}\n' +
  '{"t":"md","v":"Here is a **live** answer."}\n' +
  '{"t":"comp","id":"c1","type":"card","props":{"title":"Hello","body":"From the SDK"}}\n' +
  '{"t":"done"}\n'
);
```

You must import the CSS file one time. The runtime does not inject styles. This behavior supports a Content Security Policy (CSP) and server-side rendering.

One instance can show more than one answer:

```ts
ui.begin();
ui.ingest(op);
ui.end();
```

The host keeps its own sidebar, message bubbles, and input box. The SDK controls only the assistant answer content.

### 3.1 Program kernel quickstart

Use the `./program` entry for model-authored UI programs. Import `./program.css` one time. The kernel compiles Markdown, JSX-like primitives, state, and local events.

```ts
import "@intelligent-ui/core/program.css";
import { mountProgram } from "@intelligent-ui/core/program";

const source = `<State count={1} />
# Counter
<Text>Count: {count}</Text>
<Button onClick={set("count", count + 1)}>Add</Button>`;

const surface = mountProgram({
  container: document.querySelector("#answer"),
  theme: "auto",
  locale: "en-US",
  capabilities,
  onAction: (intent) => runHostAction(intent),
  onError: (error) => console.error(error),
});

surface.write(source);
const diagnostics = surface.finish();
```

The runtime contract is small:

| API or rule | Behavior |
|---|---|
| `write(chunk)` | Accepts partial model output and patches the mounted tree. |
| `finish()` | Closes open tags and returns compile and runtime diagnostics. |
| `State` | Initializes a local value one time per declaration. |
| `set(name, value)` | Updates local state from an event handler. |
| `event` | Carries the event value, for example `event.value` in `onChange`. |
| `action(name, args)` | Proposes a host action for manifest, risk, and schema checks. |
| `format`, `round`, `clamp` | Provide bounded helpers for display and calculations. |
| `getState` and `setState` | Read a snapshot or update local state from the host. |
| `destroy()` | Removes the mounted root and event listeners. |

A render expression can use `format`, `round`, and `clamp`. Event expressions can also use `set` and `action`. The host keeps trust decisions and action execution.

`action(name, args)` is a proposal only. The kernel emits `onAction` only when the host manifest declares the action, the risk is not `irreversible`, and the arguments pass the schema. Unknown, irreversible, or invalid proposals produce a diagnostic.

The kernel ships 16 primitives:

| Group | Primitives |
|---|---|
| Layout | `Stack`, `Row`, `Grid`, `Box` |
| Prose | `Markdown`, `Text`, `Callout` |
| Data | `Metric`, `Badge`, `Table`, `Image` |
| Input | `Button`, `Slider`, `NumberInput`, `TextInput`, `Select` |

Limits protect the host from large or hostile programs. The source cap is 200 KiB. The AST cap is 2,000 nodes. Expressions stop at 4,000 characters and depth 32. URLs stop at 4,096 characters.

Raw HTML stays text. The kernel does not use `eval`, `new Function`, or `innerHTML`.

Read [specs/IUI-2-ARCHITECTURE.md](specs/IUI-2-ARCHITECTURE.md) for the layer model and migration plan.

## 4. Data paths

Select one data path for your backend.

### 4.1 Direct IUI-1 stream

The backend sends IUI-1 as NDJSON or as Server-Sent Events (SSE). The runtime detects the format from the `Content-Type` header.

```ts
const ui = createIntelligentUI({ container, onPrompt: send });
await ui.connect("/api/chat/stream");
```

Use `connect()` options for a POST request or an authenticated request:

```ts
await ui.connect("/api/chat/stream", {
  method: "POST",
  headers: { Authorization: `Bearer ${token}` },
  body: JSON.stringify({ messages }),
  signal: abortController.signal,
});
```

`connect()` accepts these sources:

| Source | Behavior |
|---|---|
| `string` or `URL` | Fetches the URL and selects NDJSON or SSE. |
| `Response` | Reads the response body. |
| `ReadableStream` | Reads text or bytes from the stream. |
| `AsyncIterable` or `Iterable` | Reads each text or byte chunk. |

SSE support includes `data: [DONE]`, `event:` lines, comment lines, and common JSON wrappers. Use `transform` for a custom wrapper.

### 4.2 Text with an `iui` fence

This path does not need tool calling. The model writes normal text and puts the UI in an ` ```iui ` fence. The host renders the text as it arrives. The runtime compiles each line in the fence.

```ts
import { createIuiExtractor, encodeOps } from "@intelligent-ui/core/agent";

const ui = createIntelligentUI({ container, onPrompt: send });
const extractor = createIuiExtractor({
  onText: (text) => hostProse.append(text),
  onOp: (op) => ui.ingest(encodeOps([op])),
  onIssue: (issue) => console.warn(issue.path, issue.message),
});

for await (const chunk of modelStream) extractor.push(chunk);
extractor.end();
ui.end();
```

The extractor is safe with any chunk boundary, including a boundary in the middle of a JSON object. The `onText` callback operates at line boundaries. A fenced block with a different language stays in the text.

### 4.3 Tool call

Use this path when the model supports function calling:

```ts
import { iuiTool, opsFromToolCall, BLOCK_TYPES } from "@intelligent-ui/core/agent";

const tools = [iuiTool()];
const { ops, issues } = opsFromToolCall(toolCall.function.arguments, {
  blocks: BLOCK_TYPES,
});

for (const op of ops) ui.ingest(encodeOps([op]));
ui.end();
```

`iuiTool()` returns a function/tool definition. `iuiParameters()` returns only the JSON Schema for a different tool API.

## 5. Agent contract

The agent entry point is `@intelligent-ui/core/agent`. It does not use the DOM.

| Export | Function |
|---|---|
| `iuiSystemPrompt(options?)` | Builds a system prompt section. |
| `IUI_SYSTEM_PROMPT` | The default prompt in fence mode. |
| `IUI_TOOL_PROMPT` | The default prompt in tool mode. |
| `iuiTool(options?)` | Builds the `render_iui` tool definition. |
| `iuiParameters(options?)` | Builds the JSON Schema for the tool. |
| `iuiToolDescription(options?)` | Builds the tool description for a host without a system prompt. |
| `parseAgentText(text, options?)` | Extracts `iui` blocks from a complete answer. |
| `createIuiExtractor(handlers, options?)` | Extracts `iui` blocks from a stream. |
| `opsFromToolCall(args, options?)` | Validates the tool arguments. |
| `formatIuiAction(envelope)` | Builds an `[iui-action]` user message. |
| `parseIuiAction(text)` | Reads an `[iui-action]` message. |
| `encodeOps(ops)` | Converts ops to NDJSON. |
| `validateOps(ops)` and `validateNdjson(text)` | Validate and repair ops. |
| `BLOCK_CATALOG`, `BLOCK_TYPES`, `catalogPrompt()` | Give block data and prompt text. |
| `selectPromptBlocks(options)` | Applies a catalog filter. |
| `opsToMarkdown(ops)` | Gives a plain text fallback for a host without a DOM. |
| `opsToAguiEvents(ops, options)` | Maps ops to AG-UI 1.0 events for an AG-UI frontend. |
| `aguiInterruptEvent(...)` and `parseAguiResume(resume)` | Carry the approval round trip as an AG-UI interrupt and resume payload. |
| `opsToA2uiMessages(ops, options)` | Exports ops as A2UI 1.0 messages (`createSurface`, `updateComponents`, `updateDataModel`). |
| `A2UI_CATALOG_PACKS` and `packCatalogId(name)` | Domain catalog packs (`dayPlan`, `dataAnalysis`, `travel`) with ready catalog ids. |
| `compileExpressLines(text)` and `expressToOps(text)` | Compile the compact line format to components and ops. |
| `repairPromptForIssues(issues)` | Builds retry guidance from validation issues for the self-healing loop. |
| `createGrant(...)`, `createMemoryGrantStore()`, `findCoveringGrant(store, query)` | Scoped standing grants in four tiers (`once`, `task`, `pattern`, `always`). Grants come only from a user decision or a host setting. |
| `describeGrantScope(scope, opts)` | Gives the plain risk text shown beside each grant tier. |
| `buildReceipt(auditEvents)` | Builds the user-facing receipt of finished operations from the audit chain. |
| `evaluateProactive(trigger, candidate)` | Decides `report`, `defer`, or `suppress` for a scoped proactive trigger. |

### 5.1 Prompt modes

`iuiSystemPrompt()` has three modes:

| Mode | Use |
|---|---|
| `fence` | The model writes an `iui` fence in normal text. This is the default. |
| `tool` | The model must call `render_iui`. |
| `both` | The model uses the tool first and the fence as a fallback. |

Use `compact: true` for a short prompt. The compact catalog lists the type and title of each block only. Measured on 2026-12-06, the default prompt is 13,141 characters and the compact prompt is 3,263 characters. `IUI_SYSTEM_PROMPT_COMPACT` is the ready compact default. Keep the full prompt when a measured host depends on full property detail.

Example:

```ts
const system = iuiSystemPrompt({
  mode: "both",
  productName: "Acme Assistant",
  include: ["card", "checklist", "tabs", "table", "chips"],
  extraRules: "Use a maximum of 3 blocks in one answer.",
});
```

The prompt tells the model when to use UI, when to use prose, the block catalog, the protocol, and the response rules for `[iui-action]`.

### 5.2 Catalog filter

The default prompt and tool schema omit the demo blocks. Use `include`, `exclude`, or `kinds` to select blocks.

```ts
const blocks = selectPromptBlocks({
  kinds: ["content", "interactive"],
  exclude: ["map"],
});
```

The prompt, the tool JSON Schema, and the server validation use the same block set.

## 6. IUI-1 protocol

The stream is NDJSON. Each line is one JSON object. The last op is `done`.

| Op | Meaning |
|---|---|
| `{"t":"answer",...}` | Start a structured answer. This op is optional and must be first. |
| `{"t":"p","lvl":0,"id":"..."}` | Start a paragraph. The ID is optional. |
| `{"t":"p","lvl":2,"id":"..."}` | Start a heading at level 2, 3, or 4. The ID is optional. |
| `{"t":"md","v":"...","id":"..."}` | Append supported Markdown to the open block. The ID is optional. |
| `{"t":"table","head":[],"rows":[],"id":"..."}` | Add a table. The ID is optional. Numeric columns align right. Long tables become labeled cards in narrow hosts. |
| `{"t":"comp","id":"c1","type":"card","props":{}}` | Mount a block. |
| `{"t":"set","id":"c1","path":"value","v":3}` | Change one block property. |
| `{"t":"del","id":"c1"}` | Remove one mounted block from the answer. |
| `{"t":"ask","v":["..."]}` | Add one to six suggestion chips. |
| `{"t":"done"}` | End the answer. |
| `{"t":"model","v":"..."}` | Set the model label. The default render hides this node. |

Markdown support is a small set: bold, italic, inline code, links, and simple lists. The runtime does not accept raw HTML.

### 6.1 Answer Envelope

The `answer` op adds answer-level locale, slots, actions, provenance, and assumptions. It is optional. An answer without this op is a legacy answer.

```json
{"t":"answer","schemaVersion":"1.0","locale":"zh-CN","timeZone":"Asia/Shanghai","currency":"CNY","units":"metric","slots":{"conclusion":{"kind":"op","id":"conclusion"},"primaryArtifact":{"kind":"comp","id":"c1"},"primaryAction":{"kind":"action","id":"a1"}},"actions":[{"id":"a1","name":"open_qr","args":{"passId":"p1"},"riskHint":"read"}],"provenance":{"authority":"claimed","source":{"id":"issuer-test","kind":"issuer"},"retrievedAt":"2026-11-04T00:00:00Z","verification":{"sourceIdentity":"unverified","integrity":"unverified","schema":"valid","crossSource":"not_checked"}}}
```

The runtime checks these rules:

| Rule | Result |
|---|---|
| The `answer` op is not first | Drop the envelope and use legacy mode. |
| A slot points to a missing ID | Report `invalid_slot`. |
| The conclusion is missing | Report `missing_conclusion`. |
| The primary artifact is missing when an action exists | Report `invalid_primary_artifact`. |
| An action is not in the host manifest | Drop the action and report `unsupported_action`. |
| An action has `irreversible` risk | Drop the action and report `action_not_open`. |
| The model sets `operationId`, `idempotencyKey`, `auditId`, `authorizedAt`, or `confirmedBy` | Remove the field and report `untrusted_field`. |
| The model sets provenance authority to `attested` | Force `claimed` and report `untrusted_verification`. |
| The locale or time zone is invalid | Use `en-US` and `UTC`, then report `invalid_locale`. |

`answer.envelope` exposes the checked envelope. `answer.legacy` is true for an answer without a valid envelope. The DOM carries `data-iui-locale`, `data-iui-time-zone`, and `data-iui-legacy` on the answer node. Slot targets carry `data-iui-slot` and `data-iui-slot-id`.

### 6.2 Host manifest and actions

A host manifest declares the actions that the host can run. The validator and the prompt use the same manifest.

```ts
const capabilities = {
  schemaVersion: "1.0",
  hostId: "travel-host",
  capabilities: {
    canNotify: true,
    canPersist: true,
    canOpenWallet: true,
    canVerifyPass: true,
    canWriteCalendar: false,
    canDeepLink: true,
  },
  actions: [{
    name: "open_qr",
    description: "Show the boarding pass QR",
    risk: "read",
    requiresConfirmation: false,
    idempotent: true,
    compensation: "none",
    timeoutMs: 5000,
    argsSchema: { type: "object", properties: { passId: { type: "string" } }, required: ["passId"] },
  }],
} as const;

const ui = createIntelligentUI({ container, capabilities });
const prompt = iuiSystemPrompt({ capabilities });
const tool = iuiTool({ capabilities });
```

A manifest action with `irreversible` risk is not open in stage 1a. The answer action bar shows only declared actions. A click sends an `action` event. The host owns confirmation, authorization, execution, and the result.

`createActionRuntime()` provides the host-side state machine. The runtime covers idempotency, confirmation, authorization, timeout, reconciliation, compensation, and an audit hash chain.

```ts
const runtime = createActionRuntime({ manifest: capabilities, userId: "u1", tenantId: "t1" });
const proposal = await runtime.propose({
  action: { id: "a1", name: "open_qr", args: { passId: "p1" } },
  source: "model",
  answerId: "a1",
});
const ready = await runtime.decide(proposal.operation.operationId);
if (ready.state === "awaiting_confirmation") await runtime.confirm(ready.operationId);
await runtime.start(ready.operationId);
await runtime.succeed(ready.operationId, { payload: { opened: true } });
```

The default ledger is in memory. A host must persist the ledger for cross-process reconciliation.

The DSH adapter's `createPassActionRunner()` wraps pass `refresh` and `request_verification` in this runtime. A timed-out refresh moves to `unknown`, enters reconciliation, and records a failed reconciliation with timeout/snapshot evidence. It calls the issuer once and never retries automatically. A second user click creates a new operation with a host-generated idempotency key.

### 6.3 Empty-state actions

An empty block can show one host-owned next action (P9-62). Pass an `emptyState` resolver in `IntelligentUIOptions`. The resolver receives the answer ID, block ID, block type, and a stable reason code. It returns an optional localized message and at most one action.

```ts
const ui = createIntelligentUI({
  container,
  capabilities,
  emptyState: ({ blockType, reason }) => {
    if (blockType !== "chart" || reason !== "no-chart-data") return null;
    return {
      message: "No activity in this range",
      action: {
        name: "refresh_data",
        label: "Load activity",
        args: { source: "personal" },
      },
    };
  },
});
```

The host owns the message, label, arguments, and action destination. The runtime shows the action only when the manifest declares its name and the arguments pass the descriptor schema. The action uses the primary pill style. A click emits the declared name as a block event. Apply the same policy, confirmation, and envelope handling as other block actions.

The default message uses the answer locale. English and Chinese defaults are available for the current empty branches. A message override can supply host copy in any language.

Reason codes are `no-chart-data`, `no-metrics`, `no-properties`, `no-timeline-entries`, `no-calendar-events`, `no-matrix-data`, `no-code`, `no-diff-lines`, `no-files`, `no-formula`, `no-flashcards`, and `no-tasks`.

## 7. Validation

The validator repairs an op when it can. It drops an op when it cannot repair the op.

| Condition | Result |
|---|---|
| Unknown block type | Drop the block and send an `unknown-block` event. |
| Answer op not first or repeated | Drop the envelope and continue in legacy mode. |
| Missing conclusion | Drop the envelope and continue in legacy mode. |
| Duplicate ID | Drop the duplicate op. |
| Unsafe URL | Remove the URL field and send a `validation` event. |
| Missing block ID | Assign an ID with the `c_` prefix. |
| Table row length mismatch | Fill or cut the row to the header length. |
| Unsafe object keys | Remove the key. |
| Payload too large | Drop the op or limit the value. |

The default limits are:

| Item | Limit |
|---|---|
| `props` for one block | 192 KB |
| Answer payload | 1.5 MB |
| Ops for one answer | 512 |
| String | 40,000 characters |
| Array | 500 items |
| Table | 10 columns and 300 rows |

Set `sanitize: false` only for trusted local test data.

### 7.1 Fallback text

A model can return no valid UI. Do not remove the answer in this condition. Render the text and add a note.

```ts
const parsed = parseAgentText(answer);

if (parsed.ops.length > 0) {
  for (const op of parsed.ops) ui.ingest(encodeOps([op]));
  ui.end();
} else {
  renderMarkdown(parsed.text);
}
```

The `createIuiExtractor()` `onIssue` callback does not stop the stream. Text outside the fence continues to arrive.

## 8. Blocks

The default catalog has 35 blocks: 6 `media`, 3 `layout`, 10 `content`, 9 `interactive`, and 7 `domain` (including the travel `pass` profile and the Day-plan `taskList`/`reminder` profiles).

<!-- generated:catalog-table:start -->
| Type | Kind | Title | Description |
|---|---|---|---|
| `collage` | media | Hero collage | 1–3 photos in an asymmetric hero grid. Use as the opening visual of a story/answer. |
| `strip` | media | Image strip | 1–3 photos in an equal-width horizontal strip. Good for a compact mood board. |
| `rtHero` | media | Wide mosaic hero | Three-photo mosaic (3fr/2fr) used as a wide story hero. |
| `pair` | media | Image pair | Two photos side by side, optionally with a fixed aspect ratio. |
| `figure` | media | Feature figure | One large photo with an optional caption and aspect ratio. |
| `mediaRow` | media | Media row | A row of photo cards with a title and optional subtitle (products, recipes, places). |
| `chips` | layout | Tag chips | A single row of small tag chips (dietary tags, categories, amenities). |
| `card` | content | Summary card | A generic bordered card with an eyebrow, heading, body copy and a list. Use for tips, summaries, key facts. |
| `properties` | content | Property rows | Compact key-value property rows with a label column, a value column and optional status dots. Use for booking details, order facts, account fields or a short summary. Use matrix for multi-option comparisons. |
| `chart` | content | Chart | Line, area or grouped-bar chart for numeric data. Use for trends, comparisons and distributions, keep it to one question per chart and never mix units on one axis, use one chart per metric. |
| `stats` | content | Metric stats | A compact grid of KPI cards: label, display value, optional change/trend and detail. Use for dashboards, summaries and before/after comparisons. |
| `menu` | domain | Menu list | Restaurant-style menu: a photo, dish name and description per row. |
| `outfitGrid` | domain | Outfit grid | Grid of outfit thumbnails that open in a lightbox, title + optional description per look. |
| `dayList` | domain | Day-by-day list | Vertical day list: photo + day label + title + description + optional closing line. |
| `timeline` | content | Timeline | Vertical chronological history or roadmap with dated entries, optional tags and done/current/upcoming status. Use for project plans, life stories, process history. Write one event per item and group phases in the date label, for example Day 1 · Morning. Items may include an optional host-supplied photo URL. |
| `pass` | domain | Travel pass | A boarding pass with a host-owned trust/freshness status, a scannable code, and refresh/verification actions. The host verifies the issuer signature, model-supplied status fields are ignored. |
| `taskList` | domain | Task list | Day plan task list with deadlines, reminders, completion state, and host actions. Host owns state, user state wins on conflicts. |
| `reminder` | domain | Day reminder | A scheduled Day plan reminder. Host actions can open the task, calendar, or scheduler and request host notification. |
| `calendar` | interactive | Month calendar | One-month calendar with dated events, event dots and a selected-day detail list. Users can pick a day, the selection returns as a select action. |
| `checklist` | interactive | Timed checklist | Interactive checklist with a per-item time label and a live 'n of total' counter. Use for cooking steps, routines, procedures. |
| `packing` | interactive | Packing list | Interactive grouped packing checklist with a progress bar and 'n/total packed' counter. |
| `form` | interactive | Preference form | One or more radio groups plus a CTA that sends the chosen combination back as a follow-up prompt. Write each option as name · price or key fact · short note so prices align in their own column. |
| `filterBar` | interactive | Filter bar | Search input with optional select filters, a Search action and a Clear reset. Place above the results it narrows. Submit emits a filter action with query and selected filter values keyed by filter id. |
| `calculator` | interactive | Quantity stepper | Interactive guest/serving stepper with a live quantities table and an optional copy-to-clipboard list. Use for shopping lists and scaling recipes. |
| `tabs` | layout | Tabbed prose | A tab bar that swaps a short markdown panel. Use for comparisons, systems, or alternate explanations. |
| `tiles` | layout | Plan tiles | A titled card with a grid of coloured icon tiles and an optional footer arrow. Use for plans, zones, or grouped recommendations. |
| `map` | interactive | Route map | Schematic interactive map with numbered stops, a group filter, a details panel and optional destination cards. |
| `bike` | domain | Annotated figure + system tabs | Exploded technical illustration with system tabs (frame, wheels, drivetrain…) and a copy panel per system. |
| `steps` | interactive | Step-by-step walkthrough | Illustrated multi-step guide with progress dots, assembled/exploded toggle and a per-step check-off. |
| `matrix` | content | Comparison matrix | Rows × columns comparison matrix with numeric score bars, optional best-value highlighting and text cells. Use for product/job/option trade-offs. Best value is marked per row so price (lower) and rating (higher) can coexist. |
| `code` | content | Code block | A file path, language badge and line-numbered code snippet. Use for implementation snippets, config and API examples. |
| `diff` | content | Code diff | Unified diff with added/deleted/context lines, optional old/new line numbers and hunk headers. Use for reviews and proposed patches. |
| `fileTree` | content | File tree | Repository file tree with directories, files, change status and notes. Use for codebase orientation, review scope and patch plans. |
| `formula` | content | Formula / calculation | A formula with substituted variables, a result and optional steps. Use for budget math, unit conversion, sizing and quantitative explanations. |
| `flashcards` | interactive | Flashcards | A grid of flip cards for studying, vocabulary, interview prep and quick recall. Each card flips locally and emits a non-agent flip event. |
<!-- generated:catalog-table:end -->

`BLOCK_CATALOG` contains the machine-readable schema for each block. Use `kind` to filter the catalog. The `domain` blocks are for travel, wardrobe, menu, and similar tasks.

### 8.1 Travel pass host

The `pass` block only renders the payload. It never trusts model-provided `integrity`, `freshness`, or `attestation` fields. The host supplies a `PassHost` adapter:

```ts
const allowedOrigins = new Set(["https://issuer.example"]);
const ui = createIntelligentUI({
  container,
  passHost: {
    ensurePass(payload) {
      // fetch the issuer feed, verify the Ed25519 signature, persist a snapshot
    },
    getPayload(credentialId) {
      return verifiedById.get(credentialId) ?? null;
    },
    getAttestation(credentialId) {
      return attestationById.get(credentialId) ?? null;
    },
    isOnline() { return navigator.onLine; },
    now() { return Date.now(); },
    subscribe(listener) { /* return an unsubscribe function */ },
    isQrPayloadAllowed(payload) {
      if (payload.startsWith("IUI1:")) return true;
      try { return allowedOrigins.has(new URL(payload).origin); } catch { return false; }
    },
    isIssuerLinkAllowed(url) {
      try { return allowedOrigins.has(new URL(url).origin); } catch { return false; }
    },
    clearEpoch() { return 0; },
  },
});
```

The host owns the trust decision. A verified payload needs an issuer signature that matches the payload's `issuer.keyId`, a credential id that matches the attestation, and an unexpired validity window. The block turns the two axes into the status badge, warnings, and QR availability.

A revoked, invalid, or expired pass cannot open the QR. A stale snapshot shows the last-checked time and a warning. Offline without a sealed snapshot, the block shows fallback text instead of pass fields. A `set` op that replaces `pass` is validated like the initial block. The browser block renders only `qr` and `iui-pass-v1` payloads. PDF417 and Aztec payloads stay visible but cannot open a QR.

URL QR payloads need a host-owned allowlist. `isQrPayloadAllowed()` must return true only for opaque `IUI1:` payloads or an exact `https` origin in `allowedOrigins`. A URL without an allowlist entry is rejected and the code button stays disabled. `isIssuerLinkAllowed()` applies the same policy to `open_issuer_link`. Never derive either allowlist from model output or feed content.

The pass block reports host-owned freshness to the compiler. When a pass is stale, unknown, unverified, invalid, or revoked, the conclusion slot gets a visible warning and a `data-iui-freshness` marker. A live pass removes the marker. This marks the model conclusion as potentially outdated. It does not rewrite model prose.

`clearEpoch()` supports sign-out. `clear()` increments the epoch, deletes sealed snapshots and the HMAC key, removes in-memory payloads, and blocks an in-flight load from repainting. A block records the epoch at mount and shows a cleared notice if a later clear happens. The DSH adapter binds this to the hosted `account-ui/change` signed-out state, `session/disposed`, and plugin unload.

The core exports `verifyPassSignature()`, `createSnapshotMetadataSeal()`, `verifySnapshotMetadata()`, and `verifySnapshotCredential()` for host adapters. The DSH adapter uses IndexedDB for sealed snapshots and a non-extractable WebCrypto HMAC key. The test issuer in `tools/test-issuer/` is an independent process. Its Ed25519 private key never enters the page.

The demo blocks `billSplitter`, `rothCalc`, and `retroGame` are local test fixtures. They use the `UNLICENSED` license. They are not in this repository, `BLOCK_CATALOG`, the default prompt, the default tool schema, or a package tarball.

### 8.2 Add a block

```ts
ui.registerBlock("weather", (el, props: { city: string; temp: number }, ctx) => {
  const card = document.createElement("div");
  card.className = "my-weather";
  card.textContent = `${props.city} · ${props.temp}°`;
  el.append(card);
});
```

The block registry is global to the page. Register a custom block one time on each page. The validator also cleans the properties of a custom block. To show the block to the model, add a description to your prompt or extend `BLOCK_CATALOG`.

A block can send an event:

```ts
ctx.emit?.("change", { value: 3 });
```

The host receives this event:

```ts
{
  type: "block",
  name: "change",
  detail: { blockId: "c1", blockType: "weather", value: 3 }
}
```

### 8.2 State updates

`BlockSpec.state` lists the property paths that support a runtime update. The prompt includes these paths. The model sends a `set` op when a user action must change the UI.

```json
{"t":"set","id":"c1","path":"series","v":[{"name":"Agents","values":[30,10]}]}
{"t":"set","id":"c2","path":"items.0.done","v":true}
```

The safest update replaces a top-level value, for example `series`, `items`, `rows`, `cards`, `code`, or `lines`. A dotted path can change one nested value, for example `rows.0.values.0`.

A block without a custom setter receives a clone of the current props and mounts again. A temporary user value can reset in this condition. The `calendar` block has a custom `select` setter and does not remount.

The current SDK does not support cross-block `bind` or `derive` expressions. A block is updateable only when its specification declares a `state` path.

## 9. Theme and CSS

All component CSS starts at `.iui-theme`. The SDK does not set global `body`, font, or box-sizing rules. The `--iui-*` tokens are defined on `:root`. The names prevent a host style conflict. The runtime sets `color-scheme` only on `.iui-theme`.

| Theme | Behavior |
|---|---|
| `light` | Force the light theme. |
| `dark` | Force the dark theme. |
| `auto` | Follow `prefers-color-scheme` and update on a change. |
| `inherit` | Use the host dark marker. Set `data-theme` from the result. |

The runtime sets `data-theme` to `dark` or `light` on the surface root. The dark token set applies to `:root.dark` and `.iui-theme[data-theme="dark"]`. If the host uses a different dark selector, set `darkSelector`. The DSH adapter uses `[data-ds-dark-theme]`. Host CSS can override any `--iui-*` token.

Use `tokens` to override CSS variables:

```ts
createIntelligentUI({
  container,
  theme: "auto",
  tokens: {
    "--iui-bg": "transparent",
    "--iui-surface": "#f6f6f7",
    "--iui-solid": "#111",
    "--iui-on-solid": "#fff",
    "--iui-font": "Inter, ui-sans-serif, system-ui, sans-serif",
  },
});
```

Common tokens:

| Token | Use |
|---|---|
| `--iui-bg`, `--iui-surface`, `--iui-elevated` | Background and surface colors. |
| `--iui-text`, `--iui-muted`, `--iui-subtle` | Text colors. |
| `--iui-border`, `--iui-border-soft`, `--iui-border-strong` | Border colors. |
| `--iui-solid`, `--iui-on-solid` | Strong button colors. |
| `--iui-focus` | Focus ring color. |
| `--iui-font`, `--iui-font-size`, `--iui-line-height` | Text style. |
| `--iui-caption-size`, `--iui-caption-tracking`, `--iui-caption-transform` | Figure caption style. |

### 9.1 Art direction presets

Hosts can select a preset instead of setting every color and shape token. Presets change color, shape and caption style only. They do not change block structure or hit areas.

| Preset | Direction |
|---|---|
| `quietSignal` | Warm paper neutrals and a cobalt action signal. |
| `gallery` | Warm gallery neutrals and umber actions with tracked captions. |
| `technical` | Cool document neutrals with crisp corners and tracked captions. |

Use `createTheme` to resolve a preset for the current mode:

```ts
const theme = createTheme({ artDirection: "gallery", mode: "auto" }, { dark: isDark });
createIntelligentUI({
  container,
  theme: theme.mode,
  guiTheme: theme,
});
```

Explicit theme fields override preset values. For example, `colors.actionPrimary` replaces the gallery action fill. The `quietSignal` preset keeps the base tokens.

Figure captions use three typography fields:

| Field | Range |
|---|---|
| `captionSize` | A length from `11px` to `15px`. |
| `captionTracking` | `0` or a positive length, for example `0.08em`. |
| `captionTransform` | `none` or `uppercase`. |

The default values keep the 13px muted caption. The `gallery` and `technical` presets set `12px`, uppercase and tracked captions. Host theme values can replace them.

The component column uses a 456 px reference width. A host column from 420 px to 720 px is best. The CSS is fluid.

Build sizes:

| File | Raw | Gzip |
|---|---|---|
| `intelligent-ui.css` | 63.5 KB | 11.5 KB |
| `index.js` | 113.2 KB | 31.6 KB |
| `agent.js` | 32.0 KB | 10.8 KB |
| `compose.js` (`./compose` entry) | 7.9 KB | 2.6 KB |
| `a2ui.js` (`./a2ui` entry) | 4.0 KB | 1.5 KB |
| `agui.js` (`./agui` entry) | 3.8 KB | 1.2 KB |

The package tarball contains no images or fonts.

### 9.2 Claim-proof-action composition

Use `composeClaimProofAction` from the `./compose` entry to build a landing answer from existing blocks.

The helper returns a complete op list. The answer envelope is first. The claim is next. The proof block follows. Optional explanation and provenance prose come after the proof. The host action is last, or in the footer of a trailing form.

```ts
import { encodeOps } from "@intelligent-ui/core";
import { composeClaimProofAction } from "@intelligent-ui/core/compose";

const ops = composeClaimProofAction({
  claim: "Plan the day once",
  claimLevel: 2,
  proof: {
    type: "properties",
    props: {
      title: "This week",
      items: [{ label: "Focus time", value: "6h 20m" }],
    },
  },
  explanation: "Measured from saved tasks.",
  provenanceNote: "Source: host records.",
  action: { name: "start_day", label: "Start the day" },
  capabilities,
  locale: "en-US",
  timeZone: "UTC",
});
ui.ingest(encodeOps(ops));
```

The helper does not invent an action or a trust decision. When `action` is set, `capabilities` must declare it. Its arguments must pass the manifest schema. Its risk must be read or reversible. The helper puts one action in the envelope and links it from `slots.primaryAction`. Omit `action` for a read-only landing.

The claim accepts Markdown. `claimLevel` can be `2`, `3` or `4` to make the claim a real heading. Generated ids use `idPrefix`, default `landing`. `provenance` is host data and passes through unchanged. `explanation` and `provenanceNote` populate the `explanation` and `provenance` slots.

## 10. Runtime API

```ts
const ui = createIntelligentUI({
  container: HTMLElement,
  theme?: "light" | "dark" | "auto" | "inherit",
  guiTheme?: GUITheme | ResolvedTheme,
  darkSelector?: string,
  tokens?: Record<string, string>,
  className?: string,
  scroll?: "container" | "window" | "none",
  animate?: boolean,
  sanitize?: boolean,
  ariaLabel?: string,
  locale?: string,
  timeZone?: string,
  currency?: string,
  units?: "metric" | "imperial",
  capabilities?: HostCapabilityManifest,
  emptyState?: EmptyStateResolver,
  onPrompt?: (prompt, ui) => void,
  onAction?: (action, ui) => void,
  onEvent?: (event) => void,
  onError?: (error, event) => void,
});
```

| Member | Function |
|---|---|
| `ui.el` | The `.iui-theme.iui-root` node. |
| `ui.answers` | The answers that started. Read-only. |
| `ui.begin()` | Start an answer and return it. |
| `ui.ingest(chunk)` | Write a chunk to the current answer. |
| `ui.apply(op)` | Apply one op or a list of ops. |
| `ui.connect(source, options?)` | Read a stream into a new answer. |
| `ui.end()` | End the current answer. |
| `ui.abort()` | Stop the active `connect()`. |
| `ui.reset()` | Remove all answers and run cleanups. |
| `ui.setTheme(mode)` | Change the theme. |
| `ui.setTokens(tokens, replace?)` | Change CSS variables. Replace all custom values when `replace` is true. |
| `ui.registerBlock(type, mount)` | Add a custom block. |
| `ui.catalog` | The block catalog. |
| `ui.destroy()` | Stop streams, remove the root node, and remove listeners. |

`Answer` has `id`, `el`, `done`, `opCount`, `envelope`, `legacy`, `write(chunk)`, and `end()`.

`ConnectOptions` has `signal`, `headers`, `credentials`, `method`, `body`, `transform`, `format`, and `sse`.

## 11. Events and actions

```ts
type IuiEvent =
  | { type: "answer-start"; answerId: string }
  | { type: "answer-end"; answerId: string; ops: number; ms: number; legacy: boolean }
  | { type: "prompt"; answerId: string; prompt: string }
  | { type: "action"; answerId: string; actionId: string; name: string; args?: Record<string, unknown>; riskHint?: RiskLevel }
  | { type: "block"; answerId: string; name: string; detail: Record<string, unknown> }
  | { type: "unknown-block"; answerId: string; id: string; blockType: string }
  | { type: "validation"; answerId: string; issues: ValidationIssue[] }
  | { type: "error"; answerId: string | null; phase: "stream" | "mount" | "render"; error: Error };
```

Block events:

| Name | Source | Detail |
|---|---|---|
| `change` | checklist, packing, calculator | `item`, `done`, `completed`, `total`, or `value` |
| `select` | tabs, bike, map, calendar | `value`, `place`, `name`, `date`, or `events` |
| `submit` | form | `values` |
| `copy` | calculator | `text` |
| `step` | steps | `index`, `total` |
| `view` | bike | `assembled` or `exploded` |
| `filter` | map, filterBar | `group`, or `query` and `filters` |

Each `detail` object has `blockId` and `blockType`. A filterBar submit emits `filter` with `query` and `filters`. Clear emits the same event with an empty query and the first option of each filter. An empty-state action emits its declared manifest action name. Its detail contains the host arguments and block identity.

The `prompt` event is a user prompt. Send it as a normal user message. A block event goes to the agent as one envelope:

```ts
import { formatIuiAction, parseIuiAction } from "@intelligent-ui/core/agent";

onEvent: (event) => {
  if (event.type !== "block") return;
  sendToAgent(
    formatIuiAction({
      action: event.name,
      blockId: String(event.detail.blockId ?? ""),
      blockType: String(event.detail.blockType ?? ""),
      answerId: event.answerId,
      payload: event.detail,
    })
  );
};

const action = parseIuiAction(userMessage);
if (action) {
  // Handle action.action, action.blockId, and action.payload.
}
```

The envelope is one line. It has `action` and optional `blockId`, `blockType`, `answerId`, and `payload` fields. Treat `payload` as untrusted input.

The default action policy is `agent`. It sends prompts and the block events `select`, `step`, `view`, and `filter`. It keeps local events, for example a checkbox or a copy action, in the UI. A host can select another policy. Read [packages/adapter/README.md](packages/adapter/README.md).

## 12. Security

Treat all model output as untrusted input.

1. The Markdown renderer escapes HTML first. It then restores only the supported inline syntax.
2. A link URL must use `http`, `https`, `mailto`, `tel`, or a same-origin relative path.
3. An image URL uses an allowlist. `data:image/*` is valid only in an `<img>` element. `data:text/html` is not valid.
4. The `tiles` component rebuilds `tiles.icon` SVG content with a tag and attribute allowlist. The validator does not accept raw SVG.
5. `tiles.bg` color values cannot contain `url(`, `expression`, `;`, `{`, `}`, `<`, or `>`.
6. The validator removes `__proto__`, `constructor`, `prototype`, functions, and symbols from props.
7. A component does not use model text as `innerHTML`. The SDK does not accept raw HTML.
8. A host must set a CSP. The runtime needs no `unsafe-eval`. The CSS is an external file. The `tokens` option writes CSS variables through `element.style.setProperty`. If your CSP blocks the `style` attribute, use a static CSS file.
9. The program kernel rejects raw HTML, prototype names, `eval`, `new Function`, and `innerHTML`. Its parser and expression evaluator have source, node, length, and depth limits.
10. A program `action()` call is a proposal. The host capability manifest controls declaration, risk, and argument schema.

Read [SECURITY.md](SECURITY.md) for the report procedure.

## 13. Build and test

Use Node.js 22 or later.

```bash
npm ci
npm run build
npm run typecheck
npm run test:unit
npm run test:e2e
npm run check:docs
npm run pack:all
npm run audit:pack
npm run check:release -- --tarballs
```

| Command | Function |
|---|---|
| `npm run dev` | Start the browser self-test server. |
| `npm run build` | Build the six packages. |
| `npm run test:unit` | Build and run the Node tests. |
| `npm run test:e2e` | Run the Playwright tests. |
| `npm run selftest` | Run the 25 browser self-tests. |
| `npm run bench:selfcheck` | Run the mock benchmark. |
| `npm run pack:all` | Build the six package tarballs. |
| `npm run audit:pack` | Audit the six package tarballs. |
| `npm run check:release` | Compare the tag, package versions, and tarball names. |

Source entry points:

| Path | Content |
|---|---|
| `packages/core/src/sdk/index.ts` | Runtime entry. |
| `packages/core/src/sdk/agent.ts` | Agent entry. |
| `packages/core/src/sdk/compose.ts` | Claim-proof-action composition entry. |
| `packages/core/src/sdk/catalog.ts` | Block catalog. |
| `packages/core/src/sdk/transport.ts` | Stream transport. |
| `packages/core/src/program/index.ts` | IUI-2 program kernel entry. |
| `packages/core/src/program/program.css` | IUI-2 program kernel CSS. |
| `packages/core/src/styles/sdk.css` | CSS entry. |

The `exports` map supplies the type declarations for `.`, `./agent`, `./compose`, and `./program`. Keep the CSS and block registration side effects in the build. Do not mark all JavaScript as side-effect free. The block registry uses a module side effect.

## 14. Test record

| Check | Result |
|---|---|
| TypeScript build and type check | Pass |
| Browser self-test | 30 of 30 pass |
| Node tests | 197 of 197 pass |
| Non-visual Playwright tests | 48 of 48 pass |
| IUI-2 program slice | 5 scenes and 10 browser checks pass. Zero diagnostics, page errors, or overflow |
| MCP stdio integration | Pass |
| MCP App HTML external URL scan | Pass |
| Tarball audit | Pass |
| DSH synthetic replay | Pass in light and dark themes |
| Scenario fixture | 60 of 60 tasks pass (20 of 20 per scenario) |
| Real hosted scenario coverage | data-analysis 19/20 (95.0%), daily-travel 20/20, daily-life 20/20 with DeepSeek V4.1 Flash. Overall 59/60 |
| Local Qwen scenario comparison | data-analysis 19/20, daily-travel 19/20, daily-life 19/20 (historical) |
| DSH hosted-provider web smoke | Pass on DSH `0.2.2-rc.1`. Explicit complete-ops second-turn recovery |
| DSH live model update | Pass on DSH `0.2.1-rc.2` and `0.2.1-rc.3` with a signed-in profile |
| DSH deterministic update | Pass on DSH `0.2.1-rc.2`, `0.2.1-rc.3`, and `0.2.1-rc.4` with a local Messages server and the self-contained tarball |

The hosted scenario row used DeepSeek `deepseek-flash` (served by `DeepSeek-V4.1-Flash-1017`). The local Qwen row is historical comparison only. The model was deleted after the local run.

The IUI-2 program slice has deterministic evidence only. It has no live model result yet. Taste and content quality remain unmeasured.

On DSH `0.2.2-rc.1`, the hosted smoke used `deepseek-flash`. The automatic `[iui-action]` turn was prose-only. The pre-registered protocol sent the exact complete replacement ops. The invalid-op guard was refused by the model before the tool call. Read [specs/SCENARIO-COVERAGE.md](specs/SCENARIO-COVERAGE.md) and [packages/dsh/SMOKE.md](packages/dsh/SMOKE.md) for the exact caveats.

The older DSH live test used DeepSeek-V4.1-Flash and one real tab click for each host. The deterministic test used the same toolview and action path on all three host versions without an account.

## 15. Host adapters

The core package has no host dependency. Read [ADAPTERS.md](ADAPTERS.md) for the host matrix and the adapter contract.

| Host | Package | Status |
|---|---|---|
| MCP Apps | `@intelligent-ui/mcp-apps` | Local integration test pass |
| React | `@intelligent-ui/react` | Ready |
| Vercel AI SDK | `@intelligent-ui/ai-sdk` | Ready |
| DSH | `@intelligent-ui/dsh` | Live model and action pass. Deterministic pass on rc.2, rc.3, and rc.4. |
| Plain text host | Core `opsToMarkdown()` | Ready |
| AG-UI frontend | Core agent entry (`opsToAguiEvents`, interrupt/resume) | Ready (adapter level) |
| Open WebUI | None | Roadmap |

An adapter combines four core primitives: `connect()` or `ingest()` for data, `createIntelligentUI()` for render, `onPrompt` or `onEvent` for actions, and the agent entry point for prompts and schemas.

## 16. Limits

- The runtime needs a DOM. Use the agent entry point on a server.
- The block registry is global to a page. More than one runtime instance on a page shares the registry.
- A `set` op changes a block by ID. The catalog describes the common state paths. A block without a custom setter can also receive a safe prop patch.
- Markdown support is small. Raw HTML and complex table markup are not supported.
- Auto-scroll uses the nearest scrollable ancestor. Use `scroll: "window"` for the page.
- The three demo blocks are not general-purpose blocks.
- The MCP App makes no network request by default. A remote image needs an explicit CSP origin.
- DSH `0.2.1-rc.2`, `0.2.1-rc.3`, `0.2.1-rc.4`, and `0.2.2-rc.1` are release candidates. Test the adapter after each DSH upgrade.
- The DSH tarball is self-contained. It installs without a registry copy of `@intelligent-ui/core` or `@intelligent-ui/adapter`.
