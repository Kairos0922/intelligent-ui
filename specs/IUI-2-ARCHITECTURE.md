# IUI-2 Architecture: Host-Neutral Answer Surfaces

Status: implemented, 2026-12-20. This record defines the only architecture in this repository.

This document uses Simplified Technical English: short sentences, active voice, and one term for one concept.

## 1. Decision

Intelligent UI is a host-neutral **answer-surface protocol** with a reference runtime. The model writes a compact source that mixes Markdown with safe declarative tags, local state, and event expressions. The host owns the application shell, trust decisions, actions, capabilities, and personal data.

The protocol has four layers:

| Layer | Scope | Rendering path |
|---|---|---|
| L0 | Markdown prose, lists, tables, quotes, and code blocks | Safe host nodes |
| L1 | 16 primitives, `Show`, `Each`, and `State` | Core runtime and defaults |
| L2 | Host extensions with declared schema and events | Host renderer |
| L3 | Isolated sandbox frames with visual or interactive profiles | Sandboxed iframe |

The protocol version is `IUI-2` (layer `v2`). Surface IR has schema version `0.1.0`. The retained implementation is `@intelligent-ui/core`; framework integrations stay outside the core package.

## 2. Teardown of the previous design

The previous design used a fixed catalog of blocks, presets, domain blocks, host adapter packages, and later a program slice that kept the old catalog for compatibility. That design conflicts with IUI-2:

- A fixed catalog makes the model choose a template and fill props. It cannot compose open-ended answers without adding blocks and CSS.
- The catalog and presets dominate the prompt and grow linearly with every visual need.
- Local interaction stops at the host boundary unless a block implements it.
- Keeping two architectures creates migration code and ambiguous behavior.

The teardown removed the old core source, the old core build entries, the legacy adapter packages (`adapter`, `dsh`, `ai-sdk`, `mcp-apps`), old tests, old benchmarks, old scripts, and stale product documentation. No compatibility layer remains. The program slice name was replaced by the v2 package surface: `@intelligent-ui/core` exports one API and `@intelligent-ui/core/styles.css` exports one stylesheet.

## 3. Principles

1. **Model output is untrusted input.** The runtime never passes model source to `eval`, `new Function`, or `innerHTML`.
2. **Familiar syntax, bounded semantics.** Markdown plus JSX-like tags is easy for models to write. Expressions have no loops, user functions, imports, or network access.
3. **Defaults carry the design.** Primitives ship with typography, spacing, tone, responsive behavior, and accessible markup. The model writes meaning, not CSS.
4. **Stream first.** The page renders useful content from partial source. State, focus, and keyed identity survive later chunks.
5. **Local interaction stays local.** Inputs update local state without a model round trip.
6. **The host owns trust and effects.** The surface proposes actions. The host authorizes and executes them.
7. **Small kernel, open composition.** Start with Markdown and 16 primitives. Use host extensions for L2 and sandbox content for L3.
8. **Deterministic evidence first.** Tests cover semantics and security. Live model runs need explicit token-budget approval.

## 4. End-to-end pipeline

```text
model chunk stream
  -> parseSurfaceSource() -> source document
  -> compileSurface() -> Surface IR { kind: "surface-ir", version: "0.1.0", state, nodes }
  -> validateSurfaceIR() for host-supplied IR
  -> SurfaceRuntime: state store, expressions, events, Host Contract checks
  -> buildSurfaceView() -> SurfaceView (plain nodes, no functions or DOM)
  -> SurfaceRenderer: DomRenderer or host adapter
  -> host page
```

Every boundary passes plain data. The compiler is host-neutral and runs in Node or a browser. The runtime does not read the DOM. The renderer receives view nodes and never receives model source or model HTML.

## 5. Authoring format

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

- `<State name={expression} />` declares local state. The initializer runs once when the name first appears. A declaration removed from a later revision loses its value. A re-added declaration runs its initializer again.
- Host-provided `initialState` values are consumed instead of the initializer for the first matching declaration.
- Top-level Markdown is plain text. Dynamic top-level text uses `<Text>` or `<Markdown>`. Interpolation with `{expression}` works inside component children or attributes.
- Events use `onClick`, `onInput`, `onChange`, and declared extension events. The event value is `event`.
- `set(name, value)` writes only declared, non-reserved state. `action(name, args)` proposes a declared host action.
- Pure helpers are `format`, `round`, and `clamp`. Safe string methods and selected `Math` methods are allowed.
- Expressions support literals, arrays, objects, template strings, arithmetic, comparison, logical operators, ternary, member and index reads, optional chaining, and allowlisted calls.
- Raw HTML is Markdown text, not markup. The compiler has no CSS, scripts, imports, or arbitrary function syntax.

## 6. Compiler and Surface IR

`SurfaceCompiler` buffers source chunks. `compileSurface(source, { final })` is the pure convenience function. The parser holds incomplete tags and expressions at the end of a partial buffer. During streaming it auto-closes open frames so prefixes stay renderable and reports `pending: true`. Final compilation reports warnings for unclosed tags and incomplete input, then clears pending.

The compiler emits typed diagnostics with stable codes, paths, and offsets where relevant:

- syntax and mismatched tags;
- invalid, duplicate, or reserved state names;
- unknown props, missing required props, and invalid event values;
- limits on source size, nodes, depth, expressions, and sandbox HTML.

Surface IR contains only JSON data:

```ts
interface SurfaceIR {
  kind: "surface-ir";
  version: "0.1.0";
  state: IRStateDeclaration[];
  nodes: IRNode[];
}
```

`validateSurfaceIR(value)` validates untrusted IR from a host or peer. It checks the version, record shapes, state declarations, primitives, props, events, expressions, local names, depth, and node limits. Invalid IR is rejected and the last good view stays mounted.

Limits in the implementation:

| Limit | Value |
|---|---|
| Source length | 200,000 characters |
| Source nodes | 2,000 |
| Source depth | 64 |
| IR nodes | 4,000 |
| IR depth | 64 |
| Expression source | 4,000 characters |
| Expression depth | 32 |
| Sandbox HTML | 80,000 characters |
| URL length | 4,096 characters |

## 7. Expression safety

The evaluator resolves only own scope values and allowlisted helpers. It blocks `__proto__`, `prototype`, and `constructor` identifiers and member reads. Calls can target allowlisted pure helpers, `set`, `action`, safe string methods, and selected `Math` methods. Unknown identifiers evaluate to `undefined`; calling an unavailable function or unknown method throws a `SurfaceEvaluationError`.

`set` and `action` are available only in event dispatch, not during render. A render-time call fails with an expression diagnostic and a local fallback. The evaluator has no assignment operator, loop, function expression, `this`, `new`, `eval`, or dynamic import.

## 8. Runtime

`SurfaceRuntime` owns:

- the source buffer and current Surface IR;
- the state store and host `initialState` consumption;
- safe expression evaluation in render and event scopes;
- action validation against host capabilities and JSON schemas;
- diagnostics, deduplication, and metrics;
- building the renderer-neutral view and handling renderer failure.

The runtime does not own persistence, network calls, host identity, or action execution. `host.onAction(intent)` receives a validated intent. A host handler can run sync or async code; a thrown error or rejected promise becomes an `action-error` diagnostic.

State rules:

1. Only declared, non-reserved identifiers are valid state names.
2. An initializer can read host presets and state declared before it.
3. Values survive IR revisions while the declaration remains present.
4. Removing a declaration removes its value.
5. Host `setState(name, value)` works only for declared names.

## 9. View model and primitives

`buildSurfaceView()` turns IR into `SurfaceView` nodes: elements, text, sandbox frames, and extensions. It does not mutate IR. Each node has a stable key derived from its structural path and, for `Each`, the item key. A duplicate key receives an index suffix and a `duplicate-key` warning. Each node can fail independently and use its `fallback` value without removing siblings.

The 16 L1 primitives:

| Group | Primitives | Role |
|---|---|---|
| Layout | `Stack`, `Row`, `Grid`, `Box` | Rhythm, grouping, surfaces, responsive columns |
| Prose | `Markdown`, `Text`, `Callout` | Prose blocks, inline text, highlighted notes |
| Data | `Metric`, `Badge`, `Table`, `Image` | Key numbers, status, tabular data, captioned media |
| Input | `Button`, `Slider`, `NumberInput`, `TextInput`, `Select` | Local interaction and form state |

`Show` renders children when `when` is truthy, or an optional fallback. `Each` iterates an array with an item local name and an optional key expression. `State` is declaration syntax. `Sandbox` is the L3 node.

The default messages in `SurfaceMessages` cover unavailable content, empty lists, sandbox unavailability, extension unavailability, action rejection, table labels, and button labels. The host can override them.

Markdown renders to safe host nodes: headings, paragraphs, emphasis, code, lists, tables, blockquotes, horizontal rules, and safe links. Raw HTML stays text. Links allow `http`, `https`, `mailto`, `tel`, fragments, query strings, root-relative paths, and relative paths. Images additionally allow raster data URLs and blob URLs, and reject SVG data URLs. Unsafe URLs fall back with an `unsafe-url` diagnostic. Image `alt` must be non-empty. Table rows accept arrays or records; record access uses own properties only. Missing or invalid props produce local fallback views.

## 10. DOM renderer and renderer boundary

`DomRenderer` mounts one root element with class `iui-surface`, `data-iui-version="2"`, `data-theme`, and `lang`. It patches keyed and positional nodes in place. It updates attributes, props, events, and children without rebuilding unchanged DOM. Before patching it captures the active element inside the surface; if a keyed move or patch drops focus, it restores focus and text selection when the element is still connected. It avoids `innerHTML` for model content.

`DomRenderer` supports host extensions through a renderer map. Each extension receives resolved props, rendered child nodes, and a `dispatch(eventName, value)` function. No renderer or a thrown renderer error produces a fallback view and an `extension-unavailable` or `extension-error` diagnostic. Reused DOM extension nodes read the latest view events through a `WeakMap` metadata record.

The core package exports the `DomRenderer` and the renderer-neutral `SurfaceRenderer` boundary. A host that uses a framework owns that integration: it creates one renderer and one runtime per mounted answer, destroys them on unmount, and passes live host callbacks. The core package does not inject global CSS; the host imports `@intelligent-ui/core/styles.css` explicitly.

## 11. Host Contract

The host owns a `SurfaceHost`: locale, capabilities, messages, and `onAction`. `validateHostCapabilities()` reports duplicate action or extension names and invalid names.

Action rules:

- An action must be declared with `name`, `risk`, optional `description`, and optional `argsSchema`.
- Only `reversible` actions can emit an intent in the reference runtime. `read` declarations are treated as non-executing; `irreversible` actions are rejected.
- Arguments are validated against the JSON schema subset: type, enum, string length and pattern, number bounds, array length and items, object properties, required fields, and `additionalProperties`.
- A missing handler or invalid schema rejects the action. Rejections increment `actionRejections` and emit a diagnostic; successful dispatch increments `actionIntents` and calls `onAction`.

Extension rules:

- Extension names start with an uppercase letter and use letters, digits, or hyphens, up to 64 characters.
- The host must declare the extension. If declared, the runtime checks the optional prop JSON schema and `acceptsChildren`.
- Events require `allowedEvents`. A rejected event prop is ignored with a warning.
- A missing host declaration yields an `extension-missing` fallback. A declared extension without a renderer yields an `extension-unavailable` fallback.

Sandbox rules:

- The host enables `all` (`true`), a profile list, or an explicit profile object. The allowed profiles are `visual` and `interactive`.
- `profile="visual"` blocks scripts and network access. `profile="interactive"` allows inline scripts in an opaque origin. Both set `referrerpolicy="no-referrer"`, `loading="lazy"`, and a CSP with `connect-src 'none'`, `object-src 'none'`, and `base-uri 'none'`.
- The frame never includes `allow-same-origin`. Height clamps to 120..640 pixels; the default is 240 pixels.
- Missing title or empty HTML produces a fallback and diagnostic. The host can disable sandbox rendering at any time; the next render uses the fallback.

## 12. Policy, prompt, and metrics

`chooseRepresentation()` maps answer needs to Markdown, core, extension, or sandbox using the host capabilities. `REPRESENTATION_POLICY` states the guidance. `buildSurfacePrompt()` produces the host-specific output contract from the host extensions, actions, sandbox profiles, and locale. It lists only reversible actions and advertised extensions. It truncates to `maxChars` when set.

`SurfaceRuntime.getMetrics()` returns input bytes, IR bytes, IR node count, state count, compile count, render count, event count, action intents and rejections, diagnostic count, render error count, and revision. `diagnostics` returns compile diagnostics followed by runtime diagnostics.

## 13. Retained tree and verification

This repository keeps only the core runtime source under `packages/core/src/surface`, its minimal build metadata, and this architecture record. The earlier fixed-block implementation, adapter packages, auxiliary documentation, tests, scripts, and evaluation artifacts were removed so the tree stays focused on the answer-surface protocol and the 16 primitives.

The retained core is checked with the ESM build (`npm run build`) and TypeScript typecheck (`npm run typecheck`). Add focused deterministic verification only when it protects a core behavior or security boundary. Do not reintroduce fixed-block catalogs, compatibility layers, or non-core packages.

External-blocked work stays untouched. The latest live-model baseline is 78,011 tokens; no new live runs are approved. Human evidence is n=1 only. npm publication, MCP Apps real-host probing, multi-participant review, and Aesop measurement remain blocked.
