# Intelligent UI

**The answer surface SDK for agent hosts.**

Intelligent UI is a host-neutral SDK for interactive answer surfaces in agent chat. It supports two authoring layers: the IUI-2 program kernel and the frozen IUI-1 block catalog. The host application keeps its chat shell.

The name separates two responsibilities. The model supplies the intelligence. The SDK supplies the UI. The host keeps its own shell and brand.

**Status:** Version 0.2.2 is a source release. The packages are not on npm. Install them from GitHub with the steps below.

## Direction change

On 2026-12-19 the project changed its main direction from fixed block catalogs to model-authored UI programs. The new kernel entry is `@intelligent-ui/core/program`. It compiles Markdown, 16 primitives, state, and local events. The first slice includes five benchmark scenes and deterministic browser coverage.

Live model testing needs separate approval. The IUI-1 block catalog remains for compatibility and receives no new block types. Read [specs/IUI-2-ARCHITECTURE.md](specs/IUI-2-ARCHITECTURE.md) for the design record.

## What it does

- The core runtime compiles the IUI-1 JSON Lines stream into an answer.
- The `@intelligent-ui/core/program` kernel compiles Markdown, 16 primitives, state, and local events into one surface. Its parser and expression engine use no `eval`, `new Function`, raw HTML, or `innerHTML`.
- The block catalog has 35 blocks: 6 `media`, 3 `layout`, 10 `content`, 9 `interactive`, and 7 `domain` (including the travel `pass` profile and the Day-plan `taskList`/`reminder` profiles).
- The validator checks each op before it reaches the DOM.
- The agent contract supplies a system prompt and the `render_iui` tool.
- The adapter layer gives one action format and one lifecycle to all hosts.
- The host adapters connect MCP Apps, React, the Vercel AI SDK, and DeepSeek Harness (DSH).
- The core agent entry also exports an AG-UI event adapter and an A2UI 1.0 message exporter. It also exports a compact prompt option, repair guidance, scoped grant helpers, and a proactive trigger evaluator.
- The `./compose` entry builds a claim, proof block and host action in order from existing blocks.
- A 25-task benchmark and a 60-task three-scenario suite measure the model-facing contract.

The core does not depend on DSH or on a browser chat shell. The agent entry point can operate on a server.

## Packages

| Package | Function | Source status |
|---|---|---|
| `@intelligent-ui/core` | Runtime, IUI-2 program kernel, IUI-1 protocol, 35 blocks, validator, agent contract | Ready |
| `@intelligent-ui/adapter` | Host-neutral action, theme, and lifecycle layer | Ready |
| `@intelligent-ui/react` | React component and imperative handle | Ready |
| `@intelligent-ui/ai-sdk` | Vercel AI SDK tool-part renderer | Ready |
| `@intelligent-ui/mcp-apps` | MCP server helper and self-contained MCP App | Ready |
| `@intelligent-ui/dsh` | DSH tool and web or desktop client adapter | Adapter 0.2.2 is verified on DSH `0.3.0-rc.2` desktop. The peer ranges are `@deepseek-ai/dsh-tools >=0.2.2-rc.3 <0.4.0` and Cordis `>=4.1.0 <5.0.0`. Earlier live and deterministic passes cover `0.2.1-rc.2` through `0.2.1-rc.4`. Hosted DeepSeek smoke passed on `0.2.2-rc.1` with explicit complete-ops recovery. |

The root package is private. Do not install the root package from a Git URL. Build the six package tarballs and install the packages that your host needs.

## Install from GitHub

### 1. Get the source and build the packages

```bash
git clone https://github.com/Kairos0922/intelligent-ui.git
cd intelligent-ui
npm ci
npm run build
npm run pack:all
```

Use Node.js 22 or later.

The package tarballs are in `dist-pkg/`. Git does not track this directory. The release workflow attaches the six tarballs to each `v*` tag. You can also build them from a commit.

### 2. Install the local packages

Run the command for your host in your application directory. Replace `/absolute/path/to/intelligent-ui` with the source path.

Core runtime only:

```bash
npm install /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-core-0.2.2.tgz
```

React:

```bash
npm install /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-core-0.2.2.tgz \
  /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-adapter-0.2.2.tgz \
  /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-react-0.2.2.tgz
```

MCP Apps:

```bash
npm install /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-core-0.2.2.tgz \
  /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-adapter-0.2.2.tgz \
  /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-mcp-apps-0.2.2.tgz
```

Vercel AI SDK:

```bash
npm install /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-core-0.2.2.tgz \
  /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-adapter-0.2.2.tgz \
  /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-react-0.2.2.tgz \
  /absolute/path/to/intelligent-ui/dist-pkg/intelligent-ui-ai-sdk-0.2.2.tgz
```

Then install the `ai` package and the React packages in your application, if they are not installed.

### 3. Install in DSH

The DSH adapter supports the web profile and the desktop profile. The verified host line is DSH `0.3.0-rc.2` on the desktop profile. The peer ranges are `@deepseek-ai/dsh-tools >=0.2.2-rc.3 <0.4.0` and `@deepseek-ai/cordis >=4.1.0 <5.0.0`. It uses a self-contained tarball and is not an npm dependency of your application.

Download `intelligent-ui-dsh-0.2.2.tgz` from the [v0.2.2 release](https://github.com/Kairos0922/intelligent-ui/releases/tag/v0.2.2). You can also use the tarball in `dist-pkg/` after step 1.

Install the tarball in the DSH web profile:

```bash
dsh plugin --profile web add /absolute/path/to/intelligent-ui-dsh-0.2.2.tgz
```

For the desktop app, use the desktop profile:

```bash
dsh plugin --profile desktop add /absolute/path/to/intelligent-ui-dsh-0.2.2.tgz
```

The DSH `0.2.2` and `0.3.0` release lines read the `dsh.bundle.patch` field. The field appends `@intelligent-ui/dsh` to `dsh.profile.bundles` in `$DSH_HOME/profiles/<profile>/package.json`. Check that the list contains the package. If it does not, add it:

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

For older hosts, add the plugin to `$DSH_HOME/profiles/<profile>/cordis.patch.yml`:

```yaml
- insert:
    - id: intelligent-ui
      name: "@intelligent-ui/dsh"
```

Keep the other items in the file. The `- insert:` wrapper is necessary. To keep the keyed tool row open after a turn, set `transcriptView: verbose` on the existing `ui-chat` item:

```yaml
- id: ui-chat
  name: "@deepseek-ai/dsh-client-ui-chat"
  config:
    transcriptView: verbose
```

Restart the DSH web app or the desktop app after the install.

Ask for an interactive card, for example a laptop comparison with tabs. DSH must show one keyed tool row. A tab click must return to the session as one `[iui-action]` message.

Read [packages/dsh/README.md](packages/dsh/README.md) for the full DSH guide. Use the self-contained tarball for DSH `0.3.0` desktop. A source link can expose local `0.2.2` host packages under Cordis `4.2` and block plugin startup.

### 4. Add the runtime to the host

React example:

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

Core example:

```ts
import "@intelligent-ui/core/styles.css";
import { createIntelligentUI } from "@intelligent-ui/core";

const ui = createIntelligentUI({
  container: document.querySelector("#answer"),
  theme: "inherit",
  onPrompt: (text) => send(text),
});

await ui.connect("/api/chat/stream");
```

## Quickstarts

| Host | Guide | Minimum steps |
|---|---|---|
| Core runtime | [packages/core/README.md](packages/core/README.md) | Install, mount, connect a stream |
| IUI-2 program kernel | [SDK.md](SDK.md#31-program-kernel-quickstart) | Import the program CSS, mount a surface, write a program |
| React | [packages/react/README.md](packages/react/README.md) | Install, import the styles, render the component |
| Vercel AI SDK | [packages/ai-sdk/README.md](packages/ai-sdk/README.md) | Register `render_iui`, render the tool part, send actions |
| MCP Apps | [packages/mcp-apps/README.md](packages/mcp-apps/README.md) | Install, create the server, connect a transport |
| DSH | [packages/dsh/README.md](packages/dsh/README.md) | Link the package, patch the profile, restart |
| Custom host | [ADAPTERS.md](ADAPTERS.md) | Use the runtime, map actions, forward the theme |

### IUI-2 program kernel quickstart

Import the program stylesheet and mount a program surface. The model writes Markdown and primitives. The host keeps actions, data, and trust.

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
});

surface.write(source);
const diagnostics = surface.finish();
```

Read [SDK.md](SDK.md#31-program-kernel-quickstart) for state, events, the action bridge, limits, and all 16 primitives.

## Model contract

The model can use one of three data paths:

1. A direct IUI-1 NDJSON stream from the backend.
2. A text answer with an ` ```iui ` fence.
3. A call to the `render_iui` tool.

The default system prompt uses fence mode. MCP Apps and DSH use tool mode. A host can use both modes:

```ts
import { iuiSystemPrompt, iuiTool } from "@intelligent-ui/core/agent";

const system = iuiSystemPrompt({ mode: "both" });
const tools = { render_iui: iuiTool() };
```

The tool name is `render_iui` in all layers. The default prompt and tool schema omit the demo blocks `billSplitter`, `rothCalc`, and `retroGame`. The public repository does not include their source.

## Actions

The runtime sends a suggestion chip or a form button as a prompt. It sends a block interaction as one `[iui-action]` message. The adapter owns the envelope format.

```ts
import { formatAction } from "@intelligent-ui/adapter";

formatAction(action);
// Returns a single-line "[iui-action] { ... }" message.
```

The default action policy is `agent`. It sends prompts and meaningful block events. It keeps local-only events in the UI. Read the action policy in [packages/adapter/README.md](packages/adapter/README.md).

## Test status

| Check | Result |
|---|---|
| Unit tests | 197 of 197 pass |
| Non-visual Playwright tests | 48 of 48 pass (10 cover the IUI-2 program kernel) |
| IUI-2 program slice | 5 scenes and 10 browser checks pass. Zero diagnostics, page errors, or overflow |
| P0-1 pass-spike evidence | 41 of 41 checks pass with `npm run verify:spike` in CI |
| SDK browser self-test | 30 of 30 pass |
| Benchmark harness self-check | 25 of 25 tasks pass with the mock provider |
| 60-task scenario fixture | 60 of 60 tasks pass (20 of 20 per scenario) |
| Real model scenario coverage | data-analysis 19/20 (95.0%), daily-travel 20/20, daily-life 20/20. Hosted DeepSeek V4.1 Flash. Overall 59/60 |
| Local Qwen comparison | data-analysis 19/20, daily-travel 19/20, daily-life 19/20 (historical `qwen2.5:14b`, model deleted) |
| DSH hosted-provider web smoke | Pass on DSH `0.2.2-rc.1` with `deepseek-flash`. First render, cancel/confirm, `[iui-action]`, exact complete-ops second update, invalid-op guard, no console errors |
| DSH web smoke test | Pass with a synthetic replay |
| Live DSH model update | Pass on DSH `0.2.1-rc.2` and `0.2.1-rc.3` with a signed-in profile |
| DSH deterministic update | Pass on DSH `0.2.1-rc.2`, `0.2.1-rc.3`, and `0.2.1-rc.4` with a local Messages server and the self-contained tarball |
| DSH desktop real-host check | Pass on DSH `0.3.0-rc.2` desktop with adapter `0.2.2` and DeepSeek-V4.1-Flash. One live travel turn made one `render_iui` call with 11 valid ops. Reopening the stored turn restored one visible card. A local radio selection made zero requests and added no model turn. Evidence is in `specs/evidence/dsh-real-host/dsh-0.3.0-desktop.json` |

The mock benchmark result is not a model result. The scenario fixture is a contract check, not model coverage. The hosted row uses DeepSeek `deepseek-flash` (served by `DeepSeek-V4.1-Flash-1017`). It reports each scenario on its own 20-task registry. The local Qwen row is historical comparison only.

The IUI-2 program slice has deterministic evidence only. It has no live model result yet. Taste and content quality remain unmeasured.

The DSH hosted smoke passes the real web host path. The second turn used an explicit complete-ops recovery. The model's automatic action turn was prose-only. The deliberately invalid op was refused before the tool call. Read [specs/SCENARIO-COVERAGE.md](specs/SCENARIO-COVERAGE.md) and [packages/dsh/SMOKE.md](packages/dsh/SMOKE.md) for the exact caveats.

The DSH live test checks a signed-in model call, a keyed tool row, and a same-block action update in both host versions. The deterministic test checks the same toolview and action path on all three host versions without an account. The DSH synthetic replay also checks the client, the styles, and the theme bridge.

## Repository layout

```text
packages/core/             Core package source and browser self-test
packages/          Adapter and host packages
tests/             Node and Playwright tests
bench/             25-task benchmark and 60-task scenario suite
docs/              Style and release guides
```

`recon/`, `rea/`, `report/`, `bench/results/`, and third-party research assets are local paths. They are not in Git and are not in a package tarball.

## Documentation

- [SDK.md](SDK.md) gives the protocol, API, blocks, state, and security model.
- [specs/IUI-2-ARCHITECTURE.md](specs/IUI-2-ARCHITECTURE.md) gives the program-first design and migration plan.
- [specs/PROTOCOL-SPEC.en.md](specs/PROTOCOL-SPEC.en.md) gives the English protocol specification draft.
- [ADAPTERS.md](ADAPTERS.md) gives the adapter contract and host notes.
- [specs/SCENARIO-COVERAGE.md](specs/SCENARIO-COVERAGE.md) gives the three-scenario real-model coverage report.
- [specs/STAGE-2-ISSUER-INTEGRATION.md](specs/STAGE-2-ISSUER-INTEGRATION.md) records Stage 2 real-issuer integration readiness and outreaching criteria.
- [specs/DAY-PLAN-ARTIFACT-SPEC.md](specs/DAY-PLAN-ARTIFACT-SPEC.md) defines the Day plan artifact.

The current Beachhead is **Day plan**, switched on 2026-11-20 when the real-issuer Stage 2 gate was not met. Travel/pass remains mock/fallback.
- [SDK.md#8-blocks](SDK.md#8-blocks) lists the default blocks.
- [docs/STE.md](docs/STE.md) gives the documentation rules.
- [docs/RELEASE.md](docs/RELEASE.md) gives the release steps.
- [CONTRIBUTING.md](CONTRIBUTING.md) gives the development steps.
- [ROADMAP.md](ROADMAP.md) gives the public plan.

## Security

Model output is untrusted input. The core validates ops and limits payload size, but the host must also set a Content Security Policy and sandbox the MCP App iframe.

Read [SECURITY.md](SECURITY.md) before you report a problem. Do not open a public issue for a vulnerability.

## License

The SDK uses the MIT License. Read [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).

The MIT grant does not cover the three demo blocks. The MIT grant also does not cover local research or third-party assets. No third-party product assets are in this repository or in a package tarball.

## Trademarks

The MIT License does not give permission to use the Intelligent UI name or the `@intelligent-ui` npm scope to imply endorsement.

Intelligent UI is the name of this project. It is not a product of OpenAI. the reference chat product and its Intelligent UI feature are products of OpenAI. This project is not affiliated with OpenAI and OpenAI does not endorse this project. The project follows the open AG-UI and A2UI standards so that any host can render the same answer surfaces.
