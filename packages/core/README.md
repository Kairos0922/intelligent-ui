# @intelligent-ui/core

Host-neutral runtime for Intelligent UI. The package supplies the IUI-2 program kernel, the IUI-1 compiler, validation and repair, the agent prompt and tool contract, and the action envelope. The catalog has 35 blocks: 6 media, 3 layout, 10 content, 9 interactive, and 7 domain, including travel pass and the Day-plan taskList/reminder.

No code touches the DOM outside the mount container. The `@intelligent-ui/core/agent` entry point operates on a server.

**Status:** Version 0.2.2 is a source release. The package is not on npm.

## Install from GitHub

Build the package tarball in the repository:

```bash
git clone https://github.com/Kairos0922/intelligent-ui.git
cd intelligent-ui
npm ci
npm run build
npm run pack:all
```

Then install the tarball in your application:

```bash
npm install /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-core-0.2.2.tgz
```

Read [README.md](https://github.com/Kairos0922/intelligent-ui/blob/main/README.md) for the full source install.

After the first npm release, use `npm install @intelligent-ui/core`.

## 3-step quickstart

```ts
// 1. Import the style file one time.
import "@intelligent-ui/core/styles.css";
import { createIntelligentUI } from "@intelligent-ui/core";

// 2. Mount the answer surface.
const ui = createIntelligentUI({
  container: document.querySelector("#answer"),
  theme: "inherit",
  onPrompt: (text) => myAgent.send(text),
});

// 3. Send a stream. The source can be a URL, a Response, a ReadableStream, or an AsyncIterable.
await ui.connect("/api/chat/stream");
```

The host keeps its chat shell, sidebar, and input box. The package controls only the assistant answer content.

## Exports

| Export | Entry | Function |
|---|---|---|
| `createIntelligentUI(options)` | `.` | Mount a streaming answer surface. |
| `encodeOps(ops)` | `.` | Convert ops to IUI-1 NDJSON. |
| `defineBlock(type, mount)` | `.` | Register a custom block. |
| `BLOCK_CATALOG` | `.` | The 35 block specifications. |
| `createTheme(theme, env?)` | `.`, `./agent` | Resolve a host theme and art-direction preset. |
| `ART_DIRECTION_PRESETS` | `.`, `./agent` | Named host palettes, shapes and caption styles. |
| `composeClaimProofAction(input)` | `./compose` | Build a claim, proof block and host action in order. |
| `iuiSystemPrompt(options)` | `./agent` | Build a system prompt section. |
| `iuiTool(options)` | `./agent` | Build the `render_iui` tool definition. |
| `parseAgentText(text)` | `./agent` | Extract `iui` fences from a complete answer. |
| `createIuiExtractor(handlers)` | `./agent` | Extract `iui` fences from a stream. |
| `opsFromToolCall(args)` | `./agent` | Validate tool arguments. |
| `formatIuiAction(envelope)` | `./agent` | Build an `[iui-action]` user message. |
| `parseIuiAction(text)` | `./agent` | Read an `[iui-action]` user message. |
| `validateOps(ops)` | `./agent` | Validate and repair ops. |
| `opsToMarkdown(ops)` | `./agent` | Build a plain text fallback. |
| `opsToAguiEvents(ops, options)` | `./agent`, `./agui` | Map ops to AG-UI 1.0 events. |
| `opsToA2uiMessages(ops, options)` | `./agent`, `./a2ui` | Export ops as A2UI 1.0 messages. |
| `repairPromptForIssues(issues)` | `./agent` | Build retry guidance from validation issues. |
| `createGrant(...)` and `createMemoryGrantStore()` | `./agent` | Scoped standing grants in four tiers. |

Read [SDK.md](https://github.com/Kairos0922/intelligent-ui/blob/main/SDK.md) for the protocol, blocks, state, and security model.

## CSS

You must import `@intelligent-ui/core/styles.css` one time. The runtime does not inject CSS. This design supports a Content Security Policy and server-side rendering.

The CSS starts at `.iui-theme`. The package does not set a global `body` rule, a global font rule, or a global box-sizing rule.

## Empty states

An empty block shows its localized default message. Pass an `emptyState` resolver to replace the message or add one next action. The action must be in `capabilities.actions`. Its arguments must pass the action schema. A click emits the action as a block event.

```ts
const ui = createIntelligentUI({
  container,
  capabilities,
  emptyState: ({ reason }) =>
    reason === "no-tasks"
      ? { action: { name: "reset_plan", label: "Start today" } }
      : null,
});
```

Read [SDK.md](https://github.com/Kairos0922/intelligent-ui/blob/main/SDK.md#63-empty-state-actions) for the full contract.

## IUI-2 program kernel

The `./program` entry compiles Markdown, 16 primitives, state, and local events. Import `./program.css` one time.

```ts
import "@intelligent-ui/core/program.css";
import { mountProgram } from "@intelligent-ui/core/program";

const surface = mountProgram({
  container,
  theme: "auto",
  locale: "en-US",
});

surface.write(`<State city={"Oslo"} />
# Weather
<Text>City: {city}</Text>`);
const diagnostics = surface.finish();
```

The kernel keeps the host trust boundary. An `action(name, args)` call emits only when the host manifest declares the action and the arguments pass the schema. Read [SDK.md](https://github.com/Kairos0922/intelligent-ui/blob/main/SDK.md#31-program-kernel-quickstart) for state, actions, limits, and all 16 primitives. Read [specs/IUI-2-ARCHITECTURE.md](https://github.com/Kairos0922/intelligent-ui/blob/main/specs/IUI-2-ARCHITECTURE.md) for the design record.

## Claim-proof-action composition

The `./compose` entry builds an ordered landing answer from existing blocks. It does not create a new block. The host supplies the claim, one proof block, an optional explanation and provenance note, and an optional action. When an action is set, the host manifest must declare it and its arguments must pass the schema.

Read [SDK.md](https://github.com/Kairos0922/intelligent-ui/blob/main/SDK.md#92-claim-proof-action-composition) for the full contract.

## Agent use

The agent entry point does not use the DOM.

```ts
import { iuiSystemPrompt, iuiTool } from "@intelligent-ui/core/agent";

const system = iuiSystemPrompt({ mode: "both" });
const tools = { render_iui: iuiTool() };
```

The default prompt and tool schema omit the demo blocks. Use `include`, `exclude`, or `kinds` to select blocks.

## Custom blocks

```ts
ui.registerBlock("weather", (el, props, ctx) => {
  const node = document.createElement("div");
  node.textContent = `${props.city}: ${props.temp}°`;
  el.append(node);
});
```

The block registry is global to the page. Register a custom block one time on each page.

Read [SDK.md](https://github.com/Kairos0922/intelligent-ui/blob/main/SDK.md#82-add-a-block) for the event and state rules.

## Verification

| Check | Result |
|---|---|
| TypeScript type check | Pass |
| Browser self-test | 30 of 30 pass |
| Node tests | 197 of 197 pass |
| Non-visual Playwright tests | 48 of 48 pass |
| MCP App HTML external URL scan | Pass |

## Build

```bash
npm run build:core
npm run typecheck -w @intelligent-ui/core
```

The core source is in `packages/core/src/`. The build output is in `packages/core/dist-lib/`.

## License

MIT. Read [LICENSE](LICENSE) and [NOTICE.md](https://github.com/Kairos0922/intelligent-ui/blob/main/NOTICE.md). The catalog has 35 blocks. There are no demo blocks.
