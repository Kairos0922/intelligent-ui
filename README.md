# Intelligent UI

Intelligent UI is a compact format and runtime for interactive answers in agent applications. A model writes Markdown and composable IUI-2 tags. The host renders the answer, owns actions, and chooses which capabilities to expose.

The project includes a TypeScript core, a DeepSeek Harness (DSH) binding, and a terminal renderer example. The core produces a serializable Surface IR and a renderer-facing view. DSH is the only packaged host binding today.

## Get started

Use Node.js 22 or later and npm. From the repository root run

```sh
npm ci
npm run check
npm run typecheck
npm test
npm run test:package
npm run demo:terminal
```

`npm test` builds both packages and runs the deterministic tests. For a real-browser check, run `npm run test:browser` with Chrome or Chromium installed. Set `CHROME_BIN` to its executable if it is in a nonstandard location.

## How it fits together

| Part | Role |
| --- | --- |
| [`packages/core`](packages/core) | Parser, compiler, runtime, view model, default DOM renderer and theme |
| [`packages/dsh`](packages/dsh) | DSH tool registration and tool-view integration |
| [`examples/dsh-travel-planner`](examples/dsh-travel-planner) | Interactive DSH travel planning example |
| [`examples/terminal-renderer.mjs`](examples/terminal-renderer.mjs) | Non-DOM renderer for terminal hosts |
| [`specs/specification.md`](specs/specification.md) | Normative protocol and implementation contract |

For a three-day itinerary with interactive replanning and local DSH Web verification, see the [DSH travel planner](examples/dsh-travel-planner/README.md).

## Install the core in another project

Build and pack the core from this repository.

```sh
npm run build -w @intelligent-ui/core
npm pack -w @intelligent-ui/core
```

In the consuming project, install the generated `intelligent-ui-core-0.3.0.tgz` using its absolute path. The package exports ESM, TypeScript declarations, and a separately imported stylesheet.

## Embed in a web host

After building the workspace, use `@intelligent-ui/core` from your host application and load its stylesheet. The host supplies the container and decides how to handle action intents.

```ts
import { mountSurface } from "@intelligent-ui/core";
import "@intelligent-ui/core/styles.css";

const runtime = mountSurface({ container: document.getElementById("answer")! });
runtime.push('<State count={0} /><Button onClick={set("count", count + 1)}>Add one</Button>');
runtime.finish();
// Call runtime.destroy() when the answer is removed.
```

For streamed output, call `push` for each chunk and `finish` when complete. For a custom renderer, pass a `SurfaceRenderer` to `SurfaceRuntime`. Element events receive a `ViewEvent` with `type`, an optional text `value`, and `preventDefault()`. Translate platform input into that contract. The terminal example shows a second rendering target and its limitations.

## Integrate another agent host

1. Supply `buildSurfacePrompt` to the model with the host's declared capabilities.
2. Feed source chunks to `SurfaceRuntime.push`, or compile a complete response with `compileSurface` and install validated IR with `updateIR`.
3. Connect the host's rendering layer through `SurfaceRenderer`, or use `mountSurface` for web containers.
4. Handle declared action intents in `host.onAction` and release the runtime when the answer is removed.

See the [DSH binding guide](packages/dsh/README.md) for DSH setup. Other agent products require their own lifecycle and tool integration. The terminal example demonstrates the renderer contract and does not certify compatibility with a particular agent product.

## Versioning and contributions

The protocol identifier `IUI-2`, IR schema version `0.1.0`, and package version `0.3.0` evolve separately. In 0.3.0, custom renderers must send `ViewEvent` values instead of DOM `Event` objects. See the [specification](specs/specification.md) for details and [contribution guide](CONTRIBUTING.md) for verification steps.

Distributed under the [MIT license](LICENSE).
