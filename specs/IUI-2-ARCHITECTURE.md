# IUI-2 Architecture: Program-First Agent UI

Status: accepted direction, 2026-12-19. This record supersedes the block-first growth plan for IUI-1. It is a design record, not a claim that the migration is complete.

## 1. Decision

Intelligent UI changes its main path from fixed UI blocks to model-authored UI programs.

- The model writes a compact program with Markdown, JSX-like primitives, state, and local events.
- The compiler turns a partial stream into a validated tree.
- The runtime keeps local interaction state and reconciles the mounted DOM.
- The host keeps its shell, trust decisions, capabilities, actions, and personal data.
- IUI-1 block expansion is frozen. Existing blocks stay for compatibility.
- The first new entry is `@intelligent-ui/core/program`.

The previous catalog of 35 blocks is useful evidence, but it is not the product abstraction. A fixed block catalog asks the model to pick a template and fill props. A program lets the model compose layout, content, and local behavior from a small set of primitives.

## 2. Why the block-first path was wrong

The audit against the published methodology of Intelligent UI showed five structural faults.

1. **Wrong layer of abstraction.** Block props encode presentation choices that belong in model-written structure. The model cannot build a new composition outside the catalog without a host shipping more blocks.
2. **Prompt and contract size.** The block catalog, presets, and prop schemas dominate the prompt. More blocks make the prompt larger and the selection problem harder.
3. **Interaction stops at the host boundary.** A local slider or calculator needs a model round trip unless a fixed block happens to implement the needed behavior. Fixed block props are a poor state model.
4. **Template feel.** Many cards share the same handful of layouts. The n=1 review repeated that text is too much and focus is weak. The block catalog cannot solve composition and information density by itself.
5. **Migration cost grows with every block.** Each new block needs a catalog entry, renderer, CSS, prompt text, validation, tests, and host mappings. The cost is linear in block count and still cannot cover open-ended answers.

The lesson is not that visual defaults are bad. The lesson is that defaults should serve a general program model instead of becoming a fixed menu.

## 3. Design principles

1. **Model output is untrusted input.** The compiler and runtime never evaluate raw JavaScript or inject HTML in the default kernel.
2. **Familiar syntax, bounded semantics.** Markdown plus JSX-like tags, expressions, and state are familiar to models. The initial expression language has no loops, functions, imports, or network access.
3. **Defaults encode taste.** Primitives ship with strong typography, spacing, tone, alignment, and responsive behavior. The model should write meaning, not CSS.
4. **Stream first.** A program renders as chunks arrive. An open tag auto-closes for preview. User state and focus survive later chunks.
5. **Local interaction is local.** Counters, sliders, selects, and derived values update in the browser without a model call.
6. **Host owns trust and effects.** The program may propose a declared host action. The host still authorizes and executes it.
7. **Small kernel, open composition.** The kernel exposes a few layout, text, data, and input primitives. Recipes describe common patterns without adding block types.
8. **Measure before and after.** Deterministic tests cover semantics and security. Live model tests require explicit approval after the latest live token report.

## 4. Layer model

```text
model output (Markdown + program tags)
        |
        v
  compiler (pure, host-neutral)
    partial parser -> AST -> validation -> IR
        |
        v
  runtime (browser or server-testable core)
    state store -> expression evaluation -> event handlers
        |
        v
  renderer adapter
    DOM renderer (current slice) / native renderers (later)
        |
        v
  host boundary
    ActionRuntime, capabilities, provenance, theme, i18n
```

### 4.1 Authoring format

A document mixes top-level Markdown with tags:

```text
<State count={10} />

# Bake sale

<Stack>
  <Metric label="Raised" value={`$${count * 2}`} />
  <Button onClick={set("count", count + 1)}>Sell a cookie</Button>
</Stack>
```

Rules:

- `<State name={expression} />` declares local state. A state declaration initializes once and never resets on later stream chunks.
- Top-level text is Markdown. Tags inside block containers are parsed as components.
- `{expression}` inside attributes or children interpolates a value.
- `onClick`, `onInput`, and `onChange` evaluate a safe expression when the event occurs. The event object is `event`.
- Helpers in event expressions are `set(name, value)` and `action(name, args)`.
- Pure helpers in any expression are `format`, `round`, and `clamp`. Safe `Math` methods and a small string method set are allowed.
- Expressions support literals, arrays, objects, template strings, arithmetic, comparison, logical operators, ternary, member and index reads, and calls to the allowlisted helpers only.
- No `eval`, `new Function`, raw HTML, `innerHTML`, remote scripts, or prototype access exists in the default kernel.

### 4.2 Compiler

The compiler is pure and runs in a browser or Node test process. In this slice it re-parses the buffered source on each chunk and produces a validated tree. The parser holds incomplete tags and expressions at the end of a partial buffer without discarding earlier nodes. A completed start tag may render with an implicit temporary close.

A later compiler pass can replace whole-buffer parsing with an incremental lexer. The IR and reconciliation contract do not change.

Required diagnostic classes:

- `incomplete-input` during streaming, held silently by the runtime.
- syntax errors with source offsets.
- unknown tag, unknown prop, missing required prop, wrong prop type.
- forbidden prop or event value.
- unsafe URL.
- expression error, with the expression source capped by a CPU and length budget.

Limits in the slice:

- maximum source size 200 KiB.
- maximum AST nodes 2,000.
- maximum expression source 4,000 characters.
- maximum expression depth 32.
- maximum URL length 4,096 characters.
- no loops or user-defined functions, so evaluation time is bounded by tree size.

### 4.3 Runtime

The runtime owns:

- the partial source buffer;
- one-time state initialization and state updates;
- expression evaluation with a render scope and an event scope;
- event handlers on DOM nodes;
- a small action-proposal bridge that checks the host capability manifest;
- a render loop that builds a resolved host tree and patches the previous tree.

The runtime does not own trust decisions, persistence, network access, or host identity.

### 4.4 Renderer adapter

The first renderer adapter writes DOM nodes. It maps resolved nodes to semantic elements with stable node keys, text nodes, attributes, and event handlers. Patching compares previous and next nodes by position and type, updates changed values, preserves input focus, and does not rebuild an unchanged node.

Future renderers can consume the same resolved tree. Host adapters can map the action proposal shape to `ActionRuntime` without changing the program syntax.

### 4.5 Host boundary

The kernel keeps the existing trust contract:

- Model output is untrusted input.
- The host declares actions in a capability manifest.
- `action(name, args)` is a proposal only. Unknown, irreversible, or schema-invalid actions do not emit.
- The host executes the effect and records the result.
- Theme, locale, and trust marks are host inputs. The program can consume locale-aware formatting but cannot claim verified status.

## 5. Initial primitive set

The slice ships 16 primitives. Each primitive has defaults and a small prop surface.

| Group | Primitives | Role |
|---|---|---|
| Layout | `Stack`, `Row`, `Grid`, `Box` | Rhythm, grouping, surfaces, responsive columns |
| Prose | `Markdown`, `Text`, `Callout` | Prose blocks, inline text, highlighted notes |
| Data | `Metric`, `Badge`, `Table`, `Image` | Key numbers, status, tabular data, captioned media |
| Input | `Button`, `Slider`, `NumberInput`, `TextInput`, `Select` | Local interaction and form state |

The component registry validates tag names, allowed props, required props, default values, and child modes. Unknown tags produce a diagnostic and do not inject HTML.

## 6. Migration plan

### Phase A: kernel slice (complete)

- Add `@intelligent-ui/core/program` and `@intelligent-ui/core/program.css`.
- Implement the partial compiler, safe expression language, state runtime, DOM reconciler, and primitive set.
- Add deterministic Node and browser tests.
- Add five benchmark scenes: weather comparison, recipe scaling calculator, sunset slider, watch explainer, and filter-linked data.
- Keep IUI-1 code and tests unchanged.
- Record deterministic visual and layout evidence in [the slice metrics](evidence/iui2-program-slice/metrics.json).

### Phase B: host integration

- Add an IUI-1 compatibility adapter for old block streams.
- Integrate one host adapter first, preserving `ActionRuntime`, capabilities, provenance, and theme.
- Expose a compact program prompt and measure prompt tokens against the IUI-1 prompt.
- Compare model output success, tokens, and latency on deterministic fixtures before any live run.

### Phase C: escape hatch and hardening

- Add an opt-in sandboxed JavaScript and HTML escape hatch with a strict CSP, isolated frame or worker, no network default, and CPU budget.
- Add red-team fixtures for injection, prototype pollution, resource exhaustion, and unsafe URLs.
- Enforce bundle and CPU budgets in CI.

### Phase D: recipe migration and evaluation

- Express common IUI-1 blocks as recipes or thin compatibility renderers.
- Stop adding fixed blocks. A new visual need must first show that primitives plus defaults cannot express it.
- Remove obsolete fixed blocks after host migration.
- Run a multi-participant review with explicit consent and honest reporting.

## 7. Frozen and out-of-scope work

- No new IUI-1 block types or block-specific style expansion.
- No live model calls without explicit approval after the latest token report.
- npm publication, hosted MCP Apps probing, and Aesop measurement stay untouched while blocked.
- No OpenAI source, package, or compatibility claim is implied. The linked article is a methodology reference only.

## 8. Acceptance gate for the first slice

The first slice passes when all of these checks pass:

- `npm run build` emits `dist-lib/program.js`, `dist-lib/program.css`, and declarations.
- Node tests cover expression safety, partial parsing, state store semantics, prop validation, URL safety, and the action bridge.
- Browser tests cover interactions, runtime state preservation, focus preservation, streamed patching, tables, and the five scenes.
- The existing unit suite, lint, typecheck, check:docs, check:doc-claims, check:bundle, and check:release remain green.

The first slice meets this gate. Evidence is deterministic only. A live model test for IUI-2 needs explicit approval after the latest token report. Visual inspection of the five scenes fixed primary button contrast, metric row wrapping, heading hierarchy, and range target height.
