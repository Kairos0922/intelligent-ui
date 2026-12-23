# Intelligent UI Specification

Intelligent UI is a small declarative format for interactive answers from AI assistants. An assistant can return text, metrics, tables, inputs, and buttons in one safe document instead of plain prose alone. The host application renders that document and keeps control of actions, permissions, data, and styling.

A host embeds the `@intelligent-ui/core` runtime. The assistant writes source that mixes Markdown with tags such as `<Stack>`, `<Text>`, and `<Button>`. The runtime compiles the source, manages local state and events, and builds a renderer-neutral view. The package includes a DOM renderer and default stylesheet for web hosts. Model output is always treated as untrusted input: the runtime never executes model text as JavaScript, and actions are only proposals for the host to approve and run.

`IUI-2` is only the protocol identifier used in code and generated prompts (`SURFACE_PROTOCOL`). It names version 2 of the Intelligent UI format. The package version (`0.3.0`) and IR schema version (`0.1.0`) are separate.

## A small example

```text
<State count={0} />

<Stack gap="md">
  <Text variant="title">Counter</Text>
  <Metric label="Current count" value={count} />
  <Row gap="sm">
    <Button onClick={set("count", count + 1)}>Add one</Button>
    <Button
      variant="secondary"
      disabled={count < 3}
      onClick={action("save", { count: count })}
    >
      Save
    </Button>
  </Row>
</Stack>
```

`<State>` keeps local values in the runtime. The "Add one" button updates `count` immediately without calling the model or host. The "Save" button does not save anything by itself: it calls `action("save", ...)`, which checks host-declared capabilities and sends an intent to the host. The host decides whether to confirm and perform the save.

## What the pieces are

| Term | Plain meaning |
| --- | --- |
| Model output | A source document written by an assistant. It contains Markdown and declarative tags, never executable code. |
| Host | The application that embeds the runtime, such as a chat client or agent platform. The host supplies actions, extensions, sandbox permissions, messages, and the container element. |
| Runtime | `SurfaceRuntime`, which parses and compiles model output, validates input, evaluates bounded expressions, stores state, and produces a view model. |
| Surface IR | A JSON-only intermediate tree produced from source. Hosts or peers can exchange IR after validating it. |
| View model | A renderer-neutral tree of text, elements, extensions, and sandbox nodes built by the runtime. |
| Renderer | A host adapter that displays the view model. `DomRenderer` is the included browser renderer; other renderers can implement the same interface. |
| Surface layers | L0 is Markdown; L1 is the 16 built-in primitives plus `Show`, `Each`, and `State`; L2 is host-declared extensions; L3 is isolated sandbox content. Section 1.1 defines them. |
| Action intent | A request emitted by a validated event expression. It is not proof that an action ran; the host performs or rejects it. |

## Using the runtime

```ts
import { mountSurface } from "@intelligent-ui/core";
import "@intelligent-ui/core/styles.css";

const runtime = mountSurface({
  container: document.getElementById("answer")!,
  host: {
    capabilities: {
      actions: [{ name: "save", description: "Save the answer" }],
    },
    onAction(intent) {
      // The host validates, confirms, and executes the action.
      console.log(intent);
    },
  },
});

runtime.push(modelSource);
runtime.finish();

// Remove the rendered UI and release runtime resources when finished.
// runtime.destroy();
```

For streamed model output, call `push(chunk)` as chunks arrive and `finish()` at the end. For a complete document, use `setSource(source)` or compile it separately with `compileSurface()` and install it with `updateIR()`. See sections 3, 4, and 6 for the full rules.

## Reading this document

- Sections 1–2 explain scope, architecture, and trust boundaries.
- Sections 3–5 define the authoring format, Surface IR, limits, diagnostics, and expression language.
- Section 6 defines the runtime API, state, events, Host Contract, metrics, policy, and prompt helpers.
- Sections 7–10 define the view model, built-in primitives, Markdown safety, extensions, DOM renderer, theme, and sandbox isolation.
- Section 11 covers packaging, project standards, verification, and known limitations.

## Document control

| Field | Value |
| --- | --- |
| Document | Intelligent UI core specification |
| Revision | 1.2.0 |
| Status | Normative specification |
| Date | Unreleased |
| Protocol identifier | `IUI-2` |
| Protocol layer | `v2` |
| IR schema version | `0.1.0` |
| Package | `@intelligent-ui/core@0.3.0` |
| Supersedes | Deleted non-normative architecture draft |

## Revision history

| Revision | Date | Change |
| --- | --- | --- |
| 1.2.0 | Unreleased | Document task-signal recommendations, text fallback and private decision and MCP Apps prototypes. |
| 1.1.1 | Unreleased | Document the opt-in DSH travel example and its acceptance verification. |
| 1.1.0 | Unreleased | Normalize renderer events, add a terminal renderer example and retained verification, and document project participation and build checks. |
| 1.0.0 | 2026-12-20 | Initial normative specification; replaces the previous architecture draft and aligns requirements with the retained core implementation. |
| 1.0.1 | 2026-12-21 | Documented the approved DSH host binding package and current verification evidence; core protocol and runtime are unchanged. |
| 1.0.2 | 2026-12-22 | Fixed network-boundary and parser defects: host-governed Image and Markdown link policies, code-fence/inline-code-aware parsing, sandbox theme/CSP/meta-refresh hardening with explicit host egress-isolation requirement, DSH sandbox disabled and partial-source streaming, and updated verification evidence. |

## Document conventions

This document is the normative specification for the retained `@intelligent-ui/core` runtime. The words **MUST**, **MUST NOT**, **REQUIRED**, **SHALL**, **SHALL NOT**, **SHOULD**, **SHOULD NOT**, **RECOMMENDED**, **MAY**, and **OPTIONAL** are to be interpreted as described in RFC 2119 and RFC 8174 when they appear in capitals.

- Statements containing a normative keyword are requirements.
- Code snippets in this specification are normative schemas or signatures unless explicitly marked illustrative.
- Descriptive text without a normative keyword explains rationale or context; it does not weaken a normative requirement.
- This document describes the retained implementation. Where the document and source disagree, the disagreement is a defect that MUST be resolved by changing the document or the implementation and recording the change in the revision history.

## 1. Scope, conformance, and references

### 1.1 Purpose

Intelligent UI is a host-neutral **answer-surface protocol** with a reference runtime. A model writes a compact source that mixes Markdown with safe declarative tags, local state, and event expressions. The host owns the application shell, trust decisions, capabilities, action execution, persistence, identity, network access, and personal data.

The host renders an answer through four layers:

| Layer | Scope | Rendering path | Trust treatment |
| --- | --- | --- | --- |
| L0 | Markdown prose, lists, tables, quotes, code, links | Safe view nodes built by the runtime | Untrusted text; never interpreted as HTML |
| L1 | 16 core primitives, `Show`, `Each`, and `State` declarations | Core compiler, runtime, view builder, default theme | Declarative data only |
| L2 | Host extensions declared by the host | Host capability check and renderer map | Model props/events are checked against host schema |
| L3 | Isolated sandbox frames with `visual` or `interactive` profiles | Sandbox iframe with CSP and opaque origin | Untrusted HTML; isolated from the host DOM. Hosts enabling interactive L3 MUST add egress isolation outside the frame |

### 1.2 In scope

This specification covers:

- the IUI-2 authoring format and streaming parser;
- compilation to versioned Surface IR and validation of untrusted Surface IR;
- the bounded expression language and state/event semantics;
- the runtime API, state lifecycle, action filtering, diagnostics, and metrics;
- the renderer-neutral view model and `SurfaceRenderer` boundary;
- the reference DOM renderer and sandbox document construction;
- the Host Contract for actions, extensions, sandbox profiles, messages, and capabilities;
- representation policy, prompt generation, default theme, packaging, and engineering standards;
- verification boundaries and known limitations for the retained core.

### 1.3 Out of scope

The following are owned by the host or by future integrations and are not implemented by the retained core package:

- host identity, authentication, authorization, confirmation UI, persistence, and network transport;
- host-level network/egress isolation for sandbox frames when a host opts into L3;
- action execution, undo, payment, booking, deletion, or message delivery;
- framework adapters such as React, Vue, or server-rendering integrations;
- model hosting, sampling parameters, or live model evaluation;
- arbitrary CSS, scripts, imports, or HTML in L0/L1 source;
- a formal third-party security certification, WCAG audit, or production release approval.

### 1.4 Conformance classes

An implementation MUST claim conformance only for the classes it implements and MUST state the protocol version (`IUI-2`), IR schema version (`0.1.0`), package version, supported host capabilities, and known deviations.

| Class | Required conformance |
| --- | --- |
| C1 — Parser/compiler/IR | Sections 3 and 4: source parsing, diagnostics, Surface IR generation, untrusted IR validation, limits |
| C2 — Runtime and view | Sections 5, 6, and 7: expressions, state, events, Host Contract, metrics, view model and primitives |
| C3 — Renderer and isolation | Sections 8, 9, and 10: extensions, renderer contract, DOM renderer, default theme, sandbox |
| C4 — Full core | All requirements in sections 3 through 11 |

A conforming host integration MUST satisfy the Host Contract in section 6.4 and the sandbox contract in section 10 when it enables those features. A host MUST enforce external network egress isolation before enabling the `interactive` sandbox profile.

### 1.5 References and standards posture

This specification uses the following external documents as references. No certification or external compliance claim is implied by citing them.

- RFC 2119 and RFC 8174 — requirement keywords.
- RFC 8259 — JSON data model; JSON Schema 2020-12 as the conceptual model for the bounded host schema subset in section 6.4.2.
- ECMA-262 — only the explicitly listed expression subset; full JavaScript conformance is not claimed.
- WHATWG HTML Living Standard and W3C Content Security Policy Level 3 — iframe sandboxing, CSP directives, and DOM behavior.
- W3C WCAG 2.2 Level AA and WAI-ARIA — accessibility target for the default theme and semantic controls. The retained repository does not contain an independent accessibility audit; see section 11.3.
- Semantic Versioning 2.0.0 — protocol, IR schema, and package version evolution.

## 2. Architecture

### 2.1 End-to-end pipeline

```text
model chunk stream
  -> parseSurfaceSource()      Source document + parser diagnostics + pending
  -> compileSurface()          Surface IR { kind: "surface-ir", version: "0.1.0", state, nodes }
  -> validateSurfaceIR()       Required for host/peer supplied IR; rejects invalid IR
  -> SurfaceRuntime            State, expressions, events, Host Contract, diagnostics, metrics
  -> buildSurfaceView()        Renderer-neutral SurfaceView with evaluated nodes and callbacks
  -> SurfaceRenderer           DomRenderer or host adapter
  -> host page
```

Compiler, IR, and view boundaries pass plain data; callbacks appear only as the explicit view event maps and Host Contract hooks. The compiler is host-neutral and MUST run without DOM access. The runtime MUST NOT read the DOM. A renderer MUST receive only the evaluated view model and MUST NOT receive original model source or raw Surface IR; sandbox HTML is delivered only as the L3 sandbox node string for isolated iframe construction.

### 2.2 Trust boundaries and invariants

- **Model source is untrusted input.** Source text, expression source, IR values, props, event payloads, extension return values, and sandbox HTML are untrusted until validated or encoded by the relevant boundary.
- **No source execution.** The runtime MUST NOT pass model source to `eval`, `new Function`, arbitrary script elements, or `innerHTML` for model content. Expressions are parsed into data and interpreted by the bounded evaluator.
- **Capability control belongs to the host.** The host declares actions, extensions, sandbox profiles, image resolution, link policy, locale, and messages. The runtime proposes an action intent only after declaration and validation; the host decides whether to confirm and execute it.
- **Default rendering is safe by construction.** View construction creates text nodes, known element nodes, safe attributes, and safe URLs. Markdown raw HTML remains text. Images load only inline raster data URLs by default or a URL returned by a trusted host image resolver; Markdown links are filtered by host link policy.
- **Sandbox isolation is explicit and host-supplied for L3.** L3 HTML is rendered only in an iframe when the host enables its profile, with a restrictive CSP, a `sandbox` attribute without `allow-same-origin`, and no host bridge. The `interactive` profile allows inline script inside the opaque-origin frame and browsers do not provide a guaranteed network egress boundary for it, so a host MUST enforce external network isolation before enabling `interactive`. The DSH binding disables all L3 profiles.
- **Host owns stylesheet loading.** The package exposes `@intelligent-ui/core/styles.css`; runtime logic does not inject global styles.
- **Single architecture.** IUI-2 v2 is the only supported architecture. Aliases, migrations, compatibility layers, and the previous fixed-block catalog MUST NOT be present.

## 3. Source language and compiler

### 3.1 Lexical and structural overview

A source document is a sequence of top-level Markdown runs, `State` declarations, and elements. The normative grammar is summarized below; the parser additionally applies streaming and recovery rules in section 3.4.

```ebnf
Document        = { TopLevelItem } ;
TopLevelItem    = MarkdownRun | StateDeclaration | Element ;
Element         = "<" TagName Attribute* ( "/>" | ">" Child* CloseTag ) ;
CloseTag        = "</" TagName ">" ;
Child           = TextRun | Interpolation | Element ;
Attribute       = AttrName [ "=" AttrValue ] ;
AttrValue       = QuotedString | "{" Expression "}" | BareValue ;
Interpolation   = "{" Expression "}" ;
StateDeclaration= "<" "State" StateAttribute* ( "/>" | ">" ) ;
StateAttribute  = AttrName [ "=" AttrValue ] ;
BareValue       = NonWhitespaceToken ;
```

Token rules:

- Known tags are case-insensitive: `Stack`, `Row`, `Grid`, `Box`, `Markdown`, `Text`, `Callout`, `Metric`, `Badge`, `Table`, `Image`, `Button`, `Slider`, `NumberInput`, `TextInput`, `Select`, `Show`, `Each`, `State`, and `Sandbox`.
- An L2 extension tag starts with an uppercase ASCII letter and matches `^[A-Z][A-Za-z0-9-]*$`; it MUST NOT be a known tag or `State`, and its name MUST be at most 64 characters. Extension names preserve source case.
- Tags not recognized as known or valid extensions do not become elements; a lowercase unknown tag remains Markdown text. An uppercase unknown name can compile as an extension and is then subject to host declaration checks.
- Attribute names are lexed starting with an ASCII letter or `_` and continuing with letters, digits, `_`, or `-`. Host extension props additionally apply the prop-name pattern and reject reserved names at compilation. State names use the identifier rule in section 3.3; state names containing `$` are valid in IR/host APIs but are not accepted by the source attribute lexer.
- Quoted strings support single or double quotes. The compiler decodes `&quot;`, `&apos;`, `&#39;`, `&lt;`, `&gt;`, and `&amp;` in quoted attribute strings.
- Bare attribute values recognize `true`, `false`, `null`, finite numeric literals, and otherwise a string. An attribute without `=` has the boolean value `true`.
- An attribute value enclosed in `{...}` is an expression. Event props MUST use an expression.
- Braces and nested `${...}` interpolations inside strings and template literals are respected when finding a matching expression brace.
- Backtick code is protected before tag and interpolation parsing. At the start of a line outside an inline-text element (`Text`, `Badge`, `Button`), a run of three or more backticks opens a fenced code block that ends at the first later line containing only at least the same number of backticks (with optional whitespace); the entire fence is literal text. Elsewhere, a backtick run is matched with a later run of exactly the same length as an inline code span; no `<...>` tags or `{...}` interpolations are parsed inside code fences or code spans. Streaming details are in section 3.4.

### 3.2 Document regions and children

- **Top-level text** is a Markdown run. It is plain text and does not evaluate `{expression}`. Dynamic top-level text MUST use `<Text>` or `<Markdown>` with children/interpolation.
- **Element text** supports `{expression}` interpolation. An element's accepted child mode controls what child elements are legal. Code fences and inline code spans are collected as literal text and do not create child elements or interpolations.
- **`State` declarations** are special top-level syntax; they produce no IR node. A declaration nested inside another element emits a syntax warning and is still collected as a declaration. A `State` tag has no closing-node semantics; a standalone `<State ... />` or `<State ...>` form declares state. Attribute names are state names and must pass the rules in section 3.3.
- **Void tags** are `Metric`, `Table`, `Image`, `Slider`, `NumberInput`, `TextInput`, `Select`, and `Sandbox`. The parser treats them as self-closing: they never own children and are never pushed onto the open-element stack. An optional self-closing slash is tolerated. Content written after an opening void tag is parsed as sibling content, and a matching closing tag is ignored. The compiler's `none` child-mode checks remain defensive validation for non-parser source nodes.
- **Child modes** are:
  - `blocks`: any block content and core/host nodes;
  - `inline`: text and interpolation only; child elements emit `invalid-children` and are discarded;
  - `markdown`: text/interpolation collected as Markdown source and rendered through Markdown;
  - `none`: no child elements; the compiler discards children and emits `invalid-children` for non-whitespace children in a source tree that contains any.

### 3.3 State declarations

- State names MUST match `^[A-Za-z_$][A-Za-z0-9_$]*$` and MUST NOT be one of the reserved names: `event`, `set`, `action`, `format`, `round`, `clamp`, `Math`, `true`, `false`, `null`, `undefined`, `__proto__`, `prototype`, `constructor`. In source syntax, the general attribute lexer in section 3.1 determines which names can reach this check; names containing `-` or other lexer-disallowed characters are rejected, while `$` is valid in IR and host state APIs even though it is not accepted in source attribute names.
- An initializer is either an expression attribute or a static literal attribute. Initializers run once when the name first becomes active, in declaration order.
- Duplicate `State` declarations emit `duplicate-state` warning and later duplicate entries are ignored.
- Invalid or reserved State names emit `invalid-state` and produce no usable state entry. An invalid `Each` item local name (`as`) emits `invalid-prop`.
- State values and declaration lifecycle are defined in section 6.2.

### 3.4 Streaming parse and recovery

`SurfaceCompiler` buffers source chunks. `compileSurface(source, { final })` is the pure convenience function. The parser re-reads the buffered source and protects code fences and inline code spans before recognizing tags or interpolations.

- A fenced code block opens on a line containing optional horizontal whitespace followed by at least three backticks (with an optional info string) when the innermost open element is absent or is not `Text`, `Badge`, or `Button`. It closes at the first later line whose only non-whitespace content is a backtick run of at least the opening length. The entire fence text, including delimiters, is preserved literally. An unclosed fence consumes the remaining buffer as literal text; in a non-final parse it also sets `pending: true`.
- Outside a fence, a backtick run is an inline code span when a later run of exactly the same length closes it; all content between the matching runs is literal and cannot open tags or interpolations. In a non-final parse, an unmatched backtick run marks `pending: true` and treats the rest of the buffered source as literal text. In a final parse, an unmatched run is emitted as literal text and scanning continues after it.
- The parser otherwise stops before an incomplete tag, incomplete attribute string, incomplete expression brace, or incomplete closing tag.
- A non-final parse MUST set `pending: true` when an incomplete token remains, a code fence or inline code span is unclosed, or open element frames are auto-closed at the end of the pass.
- A non-final parse MUST still produce a renderable prefix by auto-closing open frames.
- A final parse MUST report unclosed tags as syntax warnings, report incomplete input at the end of source as a syntax warning when an incomplete token was encountered, and return `pending: false`.
- An unmatched closing tag produces `syntax` and is ignored. Closing a known void tag or `State` is ignored.
- Mismatched nested closing tags close intermediate frames and emit an `Implicitly closed` syntax warning at the closing tag offset.
- Source exceeding `200,000` characters is clipped to that limit with a `limit` diagnostic.
- More than `2,000` source nodes stops further parsing with a `limit` diagnostic; nesting beyond `64` elements emits `limit`.

### 3.5 Compiler validation and diagnostics

`compileSurface` returns `{ ir, pending, diagnostics }` and does not evaluate expressions, execute actions, or touch a renderer. The compiler emits typed `SurfaceDiagnostic` objects:

```ts
interface SurfaceDiagnostic {
  code: string;
  message: string;
  path?: string;
  offset?: number;
  severity?: "error" | "warning" | "info";
}
```

If `severity` is omitted, consumers MUST treat it as `error`. Compiler diagnostics are informational for host telemetry and do not throw for ordinary model mistakes; the compiler emits best-effort IR. External IR is stricter and MUST pass `validateSurfaceIR` (section 4.3).

Compiler validation covers:

- syntax and mismatched/unclosed tags;
- invalid, duplicate, or reserved state names;
- unknown props and events, missing required props, and invalid static enum/number/boolean types;
- invalid event attributes (must use expression syntax);
- invalid element children for the declared child mode;
- unknown element tags that are not valid extension names;
- extension name limits and reserved/malformed extension props;
- source limits and sandbox HTML length/type.

Prop type validation is precise at render time and best-effort for statically represented source values. `number` props accept numeric literals or finite numeric strings during compilation; boolean props accept boolean literals; enum props warn on invalid static strings; required props are checked by attribute presence. Runtime coercion and fallback rules are in section 7.2.

## 4. Surface IR

### 4.1 IR schema

Surface IR is JSON data only. It contains no functions, DOM objects, class instances, or source HTML:

```ts
export interface SurfaceIR {
  kind: "surface-ir";
  version: "0.1.0";
  state: IRStateDeclaration[];
  nodes: IRNode[];
}

export interface IRStateDeclaration {
  name: string;
  expr: SurfaceExpr;
  source: string;
}

export type IRValue =
  | { kind: "static"; value: JsonValue }
  | { kind: "expr"; expr: SurfaceExpr; source: string };

export type IRSegment =
  | { kind: "text"; value: string }
  | { kind: "expr"; expr: SurfaceExpr; source: string };

export interface IREventBinding {
  expr: SurfaceExpr;
  source: string;
}

export interface IRMarkdownNode { kind: "markdown"; segments: IRSegment[]; }
export interface IRTextNode { kind: "text"; segments: IRSegment[]; }

export interface IRElementNode {
  kind: "element";
  tag: PrimitiveTag;
  props: Record<string, IRValue>;
  events: Record<string, IREventBinding>;
  children: IRElementChildNode[];
  fallback?: IRValue;
}

export interface IRShowNode {
  kind: "show";
  when: IRValue;
  children: IRNode[];
  fallback?: IRValue;
}

export interface IREachNode {
  kind: "each";
  items: IRValue;
  as: string;
  key?: IRValue;
  children: IRNode[];
  fallback?: IRValue;
}

export interface IRSandboxNode {
  kind: "sandbox";
  html: IRValue;
  title: IRValue;
  profile: "visual" | "interactive";
  height?: number;
  fallback?: IRValue;
}

export interface IRExtensionNode {
  kind: "extension";
  name: string;
  props: Record<string, IRValue>;
  events: Record<string, IREventBinding>;
  children: IRNode[];
  fallback?: IRValue;
}

export type IRElementChildNode = IRTextNode | IRNode;
export type IRNode =
  | IRMarkdownNode
  | IRTextNode
  | IRElementNode
  | IRShowNode
  | IREachNode
  | IRSandboxNode
  | IRExtensionNode;

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
```

The complete expression AST and allowed operator set are in section 5.2.

### 4.2 IR representation rules

- `kind` MUST be `"surface-ir"` and `version` MUST be `"0.1.0"` for this revision.
- State declarations MUST be valid unique state names; declaration order is initializer order.
- Primitive element nodes MUST use only one of the 16 primitive tags; `Show`, `Each`, `Sandbox`, and extensions use their dedicated node kinds.
- Extension props and events use the same value/binding representation as primitives; fallback is an optional `IRValue` on every node that supports failure fallback.
- A static `JsonValue` MUST be JSON-compatible: finite numbers only, no `undefined`, no functions, no cycles, no forbidden keys (`__proto__`, `prototype`, `constructor`), maximum JSON nesting depth 32.
- Expression AST nodes MUST be valid for the section 5.2 grammar; object keys and identifiers MUST reject forbidden keys.

### 4.3 Validation of untrusted IR

`validateSurfaceIR(value)` returns `{ ok, diagnostics }`. It MUST be used before accepting IR from a host, peer, network, or storage. Invalid IR MUST be rejected; the runtime's last good view MUST remain mounted.

Validation MUST check:

- root record, `kind`, exact supported `version`, and state array shape;
- valid unique state names; expression ASTs and source length limits;
- node array shape, cycle rejection, node count and depth limits;
- known primitive tags, valid prop names/values, required props, event bindings, allowed event names;
- control-flow node fields (`when`, `items`, `as`, `key`, `fallback`), sandbox fields (`profile`, `height` in `120..640`), and extension name/shape;
- child shapes for each primitive child mode and all recursive nodes;
- JSON safety of static values and forbidden property keys.

The validator MUST return `ok: false` if any diagnostic has defaulted or explicit `error` severity.

### 4.4 Limits

| Limit | Value | Enforcement |
| --- | --- | --- |
| Source length | 200,000 characters | Parser clips and emits `limit` |
| Source nodes | 2,000 | Parser stops adding nodes and emits `limit` |
| Source element depth | 64 | Parser emits `limit` |
| IR nodes | 4,000 | `validateSurfaceIR` counts recursively |
| IR depth | 64 | `validateSurfaceIR` |
| Expression source | 4,000 characters | Parser and validator |
| Expression parser nesting | 32 | Expression parser |
| Expression AST depth accepted in IR | 64 | `validateSurfaceIR` |
| JSON static nesting | 32 | IR validation |
| Expression array/object entries | 1,000 each | IR validation emits `limit` |
| Call expression arguments | 256 | IR validation emits `limit` |
| Sandbox HTML | 80,000 characters | Compiler and view/runtime |
| URL length | 4,096 characters | URL sanitizer |
| Extension name | 64 characters | Compiler and IR validator |
| Sandbox height | `120..640` pixels, default `240` | Compiler clamps static numeric values; IR validation rejects out-of-range host IR; view uses `240` for missing/invalid values |

### 4.6 Diagnostic code catalog

All `SurfaceDiagnostic` codes emitted by the retained core are listed below. Codes from `validateHostCapabilities` are returned as `HostHealthIssue` values with the same code field. If `severity` is omitted, the diagnostic is an error; the warning cases are listed explicitly.

| Code | Producer / meaning | Severity notes |
| --- | --- | --- |
| `syntax` | Parser: malformed tag/attribute tokens, unexpected closing tag, implicit close, unclosed final tag, incomplete final input, non-top-level State warning | Implicit close, unclosed final tag, incomplete final input, and non-top-level State are warnings; others error |
| `expression` | Parser: invalid expression syntax in attributes/content; runtime: initializer, prop, fallback, or event evaluation failure | Error |
| `limit` | Source, IR, expression, sandbox, JSON/AST limits exceeded | Error |
| `invalid-state` | Invalid/reserved State name; runtime `setState` for undeclared/invalid name | Error |
| `duplicate-state` | Compiler ignores a duplicate State declaration | Warning |
| `invalid-prop` | Invalid prop value/type/schema/options/title/html/alt/profile/`as`, or static enum/number/boolean mismatch | Warning for compiler static enum/number/boolean mismatch and Sandbox height type; otherwise error |
| `unknown-prop` | Compiler ignored an unrecognized prop on a core/control/sandbox component | Warning |
| `invalid-event` | Event prop is not an expression, unknown `on*` prop on a primitive, or extension event not allowed by host | Compiler error for non-expression; compiler/view warnings for unknown or disallowed events |
| `missing-prop` | Required prop absent on primitive, `Show.when`, `Each.items`, or `Sandbox` `html`/`title` | Error |
| `invalid-children` | Child elements are not accepted by an inline/markdown primitive or extension `acceptsChildren` is false; defensive `none`-mode check | Error |
| `unknown-tag` | Unknown tag that is not a valid extension/core/control tag | Error |
| `unsafe-url` | Image src rejected by the default inline-only policy or by the host image resolver/URL validation | Error (Image uses fallback) |
| `empty-label` | `Button` has no visible non-whitespace label | Error (Button uses fallback) |
| `invalid-key` | `Each` key evaluated to an unsupported type; index token used | Warning |
| `duplicate-key` | `Each` key duplicates an earlier item key; disambiguated by index | Warning |
| `render-error` | View node construction threw | Error; increments `renderErrors` |
| `renderer-error` | `SurfaceRenderer.render` threw | Error; increments `renderErrors`; fallback render attempted |
| `extension-missing` | Host does not declare the extension | Warning; fallback |
| `extension-unavailable` | Host declares extension but view or DOM renderer lacks support | Warning; fallback |
| `extension-error` | DOM extension renderer returned a non-Node/threw | Error; increments `renderErrors`; fallback |
| `sandbox-unavailable` | Profile is not enabled by host or renderer lacks sandbox support | Warning; fallback |
| `action-rejected` | Action failed host capability/handler/risk/schema validation | Error |
| `action-error` | Host `onAction` threw or rejected asynchronously | Error |
| `invalid-ir` | `validateSurfaceIR` structural/type/schema failure | Error |
| `unsupported-version` | `validateSurfaceIR` sees a version other than `0.1.0` | Error |
| `invalid-action` | `validateHostCapabilities`: empty action name | Host health issue |
| `duplicate-action` | `validateHostCapabilities`: duplicate action name | Host health issue |
| `invalid-extension` | `validateHostCapabilities`: empty extension name | Host health issue |
| `duplicate-extension` | `validateHostCapabilities`: duplicate extension name | Host health issue |

## 5. Expression language

### 5.1 Purpose and bounds

Expressions are a small, side-effect-free evaluation language used in attributes, children interpolation, state initializers, and event handlers. Expression source is limited to 4,000 characters and parser nesting to 32 levels. The parser produces the JSON AST below and never executes source as JavaScript.

### 5.2 Grammar and AST

Operator precedence, lowest to highest:

1. conditional: `test ? consequent : alternate`
2. logical OR: `||` (short-circuit)
3. logical AND: `&&` (short-circuit)
4. equality: `==`, `!=`, `===`, `!==`
5. relational: `<`, `<=`, `>`, `>=`
6. additive: `+`, `-`
7. multiplicative: `*`, `/`, `%`
8. unary prefix: `!`, `-`, `+`
9. postfix: `.name`, `[expr]`, `?.name`, `?.[expr]`, calls `(args)`

Supported literals: strings (single/double quoted with escapes), template literals with `${expr}` interpolation, finite numbers, booleans, `null`, array literals, and object literals with identifier/string/numeric keys and shorthand entries. Trailing commas are accepted in arrays, objects, and call arguments. `undefined` is an identifier that evaluates to `undefined`.

Not supported: assignment, update operators, loops, function expressions, `new`, `this`, `class`, imports, regular expressions, spread syntax, arbitrary JS built-ins, or arbitrary method calls.

```ts
export type SurfaceExpr =
  | { kind: "literal"; value: unknown }
  | { kind: "identifier"; name: string }
  | { kind: "array"; items: SurfaceExpr[] }
  | { kind: "object"; entries: Array<{ key: string; value: SurfaceExpr }> }
  | { kind: "template"; parts: Array<string | SurfaceExpr> }
  | { kind: "unary"; op: "!" | "-" | "+"; arg: SurfaceExpr }
  | {
      kind: "binary";
      op: "+" | "-" | "*" | "/" | "%" | "==" | "!=" | "===" | "!==" | "<" | "<=" | ">" | ">=" | "&&" | "||";
      left: SurfaceExpr;
      right: SurfaceExpr;
    }
  | { kind: "conditional"; test: SurfaceExpr; consequent: SurfaceExpr; alternate: SurfaceExpr }
  | {
      kind: "member";
      object: SurfaceExpr;
      property: SurfaceExpr;
      computed: boolean;
      optional: boolean;
    }
  | { kind: "call"; callee: SurfaceExpr; args: SurfaceExpr[] };
```

### 5.3 Evaluation semantics

- Identifier lookup uses own properties of the evaluation scope only. Unknown identifiers evaluate to `undefined`; forbidden prototype keys throw `SurfaceEvaluationError`.
- Member reads use own properties only. String and array length/index reads are supported; object reads MUST NOT traverse inherited properties; numeric/boolean primitives have no readable members.
- `__proto__`, `prototype`, and `constructor` MUST be rejected as identifiers, member keys, and object keys. Attempting them throws `SurfaceEvaluationError` or produces an expression diagnostic.
- Operations use JavaScript-like primitive coercions for the supported operators. `&&` and `||` short-circuit; the ternary evaluates only the selected branch. `==`/`!=` are loose equality; `===`/`!==` are strict equality.
- Calls are allowed only to:
  - helper functions provided by the current scope (`format`, `round`, `clamp`; plus `set` and `action` only during event dispatch);
  - selected methods listed below;
  - `Math` methods listed below.
- Calling an unknown function/method or a forbidden helper MUST throw `SurfaceEvaluationError` and become a local diagnostic/fallback.
- Optional member access (`value?.name`) evaluates to `undefined` when the object is `null` or `undefined`; optional index access behaves the same way. A call on an optional member short-circuits to `undefined` when the receiver is `null`/`undefined`; a method call on a non-null receiver whose property is absent or non-callable throws `SurfaceEvaluationError`.
- `set(name, value)` MUST throw unless executed in an event handler, `name` is a valid non-reserved state name, and the state is currently declared. It updates state and returns the value.
- `action(name, args)` MUST throw unless executed in an event handler, `name` is a non-empty string after trimming, and `args` is a plain record (or omitted to use `{}`). It passes the proposal through the Host Contract in section 6.4 and returns a boolean result.

### 5.4 Allowed helpers and methods

Runtime helpers:

| Helper | Semantics |
| --- | --- |
| `format(value, digits?)` | Formats finite numbers with `Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: 0 })`; `digits` is clamped to 0..20 and defaults to 0; non-numbers use display text; invalid locale falls back to string conversion. |
| `round(value, digits?)` | Rounds a numeric value to 0..20 fractional digits using factor multiplication and `Math.round`; `digits` defaults to 0; invalid input uses 0. |
| `clamp(value, min?, max?)` | Clamps a numeric value between min (default 0) and max (default 1). |

Allowed methods:

| Receiver | Methods / members |
| --- | --- |
| string | `length`, numeric index, `toUpperCase`, `toLowerCase`, `trim`, `slice`, `includes`, `startsWith`, `endsWith`, `replaceAll`, `toString` |
| number | `toFixed` (digits clamped 0..20), `toString` |
| boolean | `toString` |
| array | `length`, numeric index, `join`, `includes` |
| `Math` | `round`, `floor`, `ceil`, `trunc`, `abs`, `min`, `max` |

### 5.5 Errors and diagnostics

`SurfaceExpressionError` is thrown by the parser for syntax failures and carries `offset` and `incomplete`; `SurfaceEvaluationError` is thrown for unsafe or unavailable evaluation operations. Compile/runtime expression failures MUST be reported as `expression` diagnostics; runtime evaluation diagnostics include the expression source in their message, and failures MUST produce a local fallback or omitted node rather than aborting unrelated content.

## 6. Runtime, state, events, and Host Contract

### 6.1 Runtime API

`SurfaceRuntime` is the reference runtime state machine. It is constructed with a renderer and optional host:

```ts
export interface SurfaceRuntimeOptions {
  renderer: SurfaceRenderer;
  host?: SurfaceHost;
  locale?: string;
  initialState?: Record<string, unknown>;
  onDiagnostic?: (diagnostic: SurfaceDiagnostic) => void;
}

export class SurfaceRuntime {
  constructor(options: SurfaceRuntimeOptions);
  push(chunk: string): this;
  finish(): SurfaceDiagnostic[];
  setSource(source: string): SurfaceDiagnostic[];
  updateIR(value: unknown): boolean;
  reset(source?: string): this;
  getState(): Record<string, unknown>;
  setState(name: string, value: unknown): boolean;
  getMetrics(): SurfaceMetrics;
  destroy(): void;
  get diagnostics(): SurfaceDiagnostic[];
  get isPending(): boolean;
  get currentIR(): SurfaceIR;
  get isDestroyed(): boolean;
}
```

Behavior:

- The constructor MUST require a renderer and MUST resolve locale by trimming candidates in this order: `options.locale`, then `host.locale`, then `"en-US"`. It creates an instance-unique ID prefix for control IDs.
- `push(chunk)` appends source, increments `compileCount`, compiles non-final, re-syncs state, and renders.
- `finish()` compiles final, increments `compileCount`, applies the result, re-syncs state, renders, and returns all diagnostics.
- `setSource(source)` replaces the buffered source, clears runtime diagnostics and compile-notification dedupe state, compiles final, applies the result, re-syncs state, renders, and returns all diagnostics.
- `updateIR(value)` validates the candidate; invalid IR returns `false` without replacing the last good IR/view. Valid IR replaces IR, clears runtime diagnostics, records validation diagnostics, notifies validation listeners, sets `pending` to `false`, syncs state, and renders.
- `reset(source = "")` clears compiler, IR, state including unconsumed `initialState` presets, diagnostics, pending, and metrics derived from IR, then either calls `setSource(source)` for non-empty source or renders an empty surface.
- `setState(name, value)` succeeds only for a declared valid state name; success renders and returns `true`; failure reports `invalid-state` and returns `false`.
- `destroy()` is idempotent; it calls `renderer.destroy?.()` without propagating errors, clears state/IR/diagnostics/pending, sets `isDestroyed`, and makes subsequent mutating calls throw. A destroyed event callback MUST become a no-op.
- `diagnostics` returns compile diagnostics followed by runtime diagnostics.
- Diagnostic deduplication uses `(code, path, message)` keys; compile notification deduplication and runtime diagnostic deduplication MUST prevent repeated identical callbacks.

### 6.2 State lifecycle

`SurfaceState` stores values for one mounted surface.

1. `initialState` entries are accepted only when the name is a valid non-reserved state name; they become one-time presets.
2. `sync(declarations)` removes values/declarations for state names no longer present, then processes declarations in order.
3. A new declaration whose name has a preset consumes the preset instead of evaluating its initializer; the preset is deleted after consumption.
4. A new declaration without a preset evaluates its initializer once in declaration order using the current render scope, so later declarations may read earlier state. An initializer failure sets that state value to `undefined` and reports an `expression` diagnostic; it does not prevent later declarations.
5. Values survive IR revisions while the declaration remains present. Removing a declaration removes its value; re-adding it runs the initializer again (or consumes an unconsumed preset if one exists).
6. Host `setState` and event `set` MUST NOT write undeclared or reserved names.
7. `getState()` returns a snapshot object containing only currently declared names.

### 6.3 Events

Event bindings are IR expressions. During event dispatch the runtime increments `eventCount`, evaluates the expression with current state values, local `Each` variables (when applicable), `event`, base helpers, and `set`/`action` helpers, then re-renders unless destroyed. Event evaluation errors become `expression` diagnostics and do not throw into the host.

Event payloads:

| Source | Event name | Payload |
| --- | --- | --- |
| `Button` | `click` | `{ type: "click" }` |
| `Slider` | `input` | `{ type: "input", value: number }`; invalid numeric input falls back to current value |
| `NumberInput` | `input` | `{ type: "input", value: number \| null }`; blank/non-finite becomes `null` |
| `TextInput` | `input` | `{ type: "input", value: string }` |
| `Select` | `change` | `{ type: "change", value: string }` |
| Extension | declared event name | `{ type: "extension", value }` where value is supplied by the extension renderer |

For input controls, `onInput` is preferred when both `onInput` and `onChange` are bound; otherwise `onChange` is used as the alias. `Select` prefers `onChange`, then `onInput`. A disabled `Button` MUST NOT bind its click event.

### 6.4 Host Contract

The host is represented by:

```ts
export interface SurfaceHost {
  locale?: string;
  capabilities?: HostCapabilities;
  messages?: Partial<SurfaceMessages>;
  onAction?: (intent: SurfaceActionIntent) => void | Promise<void>;
}

export interface HostCapabilities {
  actions?: readonly ActionCapability[];
  extensions?: readonly ExtensionCapability[];
  sandbox?: SandboxCapability | boolean;
  images?: ImageCapability | boolean;
  links?: LinkCapability | boolean;
}

export interface ActionCapability {
  name: string;
  description?: string;
  risk?: "read" | "reversible" | "irreversible"; // default: "reversible"
  argsSchema?: JsonSchema;
}

export interface ExtensionCapability {
  name: string;
  description?: string;
  propsSchema?: JsonSchema;
  acceptsChildren?: boolean;
  allowedEvents?: readonly string[];
}

export interface SandboxCapability {
  profiles?: readonly ("visual" | "interactive")[];
}

export interface ImageCapability {
  /**
   * Resolve a model-authored Image src to a trusted host URL, or return null
   * to reject it. Omit to allow inline data:image URLs only.
   */
  resolve?: (source: string) => string | null;
}

export interface LinkCapability {
  /** Return false to render a Markdown link as its plain label. */
  allow?: (url: string) => boolean;
  /** Host-owned activation; anchors call preventDefault before invoking it. */
  open?: (url: string) => void;
}
```

#### 6.4.1 Action rules

- An action is identified by `name`. `risk` defaults to `"reversible"`. `description` and `argsSchema` are optional.
- `checkSurfaceAction` MUST reject an action when: the name is empty/whitespace, no `host.onAction` handler exists, the action is not declared in `capabilities.actions`, the effective risk is `irreversible`, `args` is not a plain record, or `argsSchema` validation fails.
- `read` and `reversible` actions are both eligible to produce a validated intent in the reference runtime. `irreversible` actions MUST always be rejected and MUST NOT produce an intent. The host still owns confirmation and execution for any proposed intent.
- A successful check returns `{ name, args }` with a shallow copy of arguments; the runtime increments `actionIntents`, calls `host.onAction(intent)`, and treats synchronous throws/rejected promises/returned promise rejections as `action-error` diagnostics.
- A rejected check increments `actionRejections`, reports `action-rejected`, and returns `false` to the expression. The host MUST treat an intent as a proposal, not proof that an effect occurred.
- `validateHostCapabilities(host)` returns `HostHealthIssue[]` and reports `invalid-action`/`invalid-extension` for empty names and `duplicate-action`/`duplicate-extension` for repeated names. It does not validate action/extension name patterns beyond the host declaration checks described here.

#### 6.4.2 JSON Schema subset for arguments and extension props

`validateJsonSchema` supports this bounded subset:

- `type`: `object`, `array`, `string`, `number` (finite), `integer`, `boolean`, `null`, or an array of those types;
- `enum` using `Object.is`;
- string `minLength`, `maxLength` (JavaScript string length), and `pattern` (RegExp; invalid pattern reports an issue);
- number `minimum` and `maximum`;
- array `minItems`, `maxItems`, and recursive `items`;
- object `properties`, own-property `required`, and `additionalProperties` as boolean or schema;
- recursion depth above `32` is rejected (`depth > 32`); object values MUST be plain records.

Unsupported JSON Schema keywords are outside this contract. An invalid schema/argument relationship MUST reject the action or extension prop use with a diagnostic/fallback as specified in sections 6.4.1 and 8.1.

#### 6.4.3 Link and image policy

- **Images.** `capabilities.images` controls `Image.src`:
  - When `images` is absent, `true`, or an object without a `resolve` function, `safeSurfaceUrl(src, "image")` is used. It accepts only inline raster `data:image/(png|jpeg|jpg|gif|webp|avif)` URLs with optional parameters; remote, `blob:`, relative, and protocol-relative URLs are rejected. This default prevents model-authored images from causing network requests.
  - When `images` is `false`, every image is rejected.
  - When `images` is an object with `resolve(source)`, the trusted host resolver receives the model's raw value and returns a trusted URL string or `null`. A `null`/non-string return, a thrown exception, or a URL failing `safeResolvedImageUrl` rejects the image. `safeResolvedImageUrl` accepts `http://`, `https://`, inline raster `data:image` URLs, `blob:`, root-relative `/...` (not `//`), and `./`/`../` relative URLs. The host owns the network decision and MUST NOT blindly echo model input.
  - All URL checks strip control characters and spaces (`U+0000..U+0020`, `U+007F`), reject empty URLs, and enforce the 4,096-character limit. Rejected images emit `unsafe-url` and render the image fallback. `resolveHostImageSource` is the exported helper.
- **Links.** `capabilities.links` controls Markdown links in `Markdown`, inline `Text`, and Markdown fallbacks after `safeSurfaceUrl` validation:
  - When `links` is absent or `true`, safe links render as anchors with `href`, `target="_blank"`, and `rel="noopener noreferrer"`, with no host activation hook.
  - When `links` is `false`, every Markdown link degrades to its plain label text.
  - When `links` is an object, `allow(url)` receives the sanitized URL and may return `false` to degrade the link to its label; omitting `allow` allows safe URLs, and an exception denies the link. When `open(url)` is present, anchors receive a click handler that calls `preventDefault()` and invokes the host hook with the sanitized allowed URL; exceptions from `open` are contained. Without `open`, normal anchor behavior applies.
  - `resolveHostLinkPolicy` is the exported helper. Host policy can narrow the core link schemes; for example, the DSH binding allows only absolute `https:` links. Hosts MUST validate any URL they navigate or fetch and MUST NOT place personal data in model-authored Image src or Markdown link URLs.

#### 6.4.4 Default messages

`resolveMessages(host)` merges `host.messages` over these defaults:

| Message key | Default |
| --- | --- |
| `fallbackUnavailable` | `This content is unavailable.` |
| `fallbackEmpty` | `No items to show.` |
| `sandboxUnavailable` | `Interactive content is not available in this host.` |
| `extensionUnavailable` | `This feature is not available in this host.` |
| `actionRejected` | `The action was not proposed.` |
| `tableLabel` | `Data table` |
| `buttonLabel` | `Button` |

### 6.5 Metrics and policy/prompt APIs

`SurfaceMetrics` has exactly these counters:

| Field | Meaning |
| --- | --- |
| `inputBytes` | Current compiler source length as `compiler.length` (UTF-16 code units, despite the historical field name) |
| `irBytes` | UTF-8 byte length of serialized current IR (`TextEncoder` when available) |
| `irNodes` | Recursive IR node count via `countIRNodes` |
| `stateCount` | Currently declared state names |
| `compileCount` | Compiler push/finish/setSource operations |
| `renderCount` | Runtime `render()` passes (fallback renderer retry does not increment again) |
| `eventCount` | Event dispatches |
| `actionIntents` | Actions that passed validation and called the handler |
| `actionRejections` | Actions rejected before handler invocation |
| `diagnostics` | Current compile + runtime diagnostic count |
| `renderErrors` | Incremented for `render-error`, `renderer-error`, and `extension-error` diagnostics |
| `revision` | Incremented on every runtime render |

`chooseRepresentation(input)` prefers sandbox when `needsSandbox` is true and the requested profile (default `visual`) is allowed; otherwise it considers a declared `needsExtension`, then `core` when `interactive` or `structured`, then `markdown`. If the requested sandbox is unavailable, selection still proceeds to an available declared extension or the `core`/`markdown` fallback; if the requested extension is undeclared, it immediately returns the best available fallback (`core` for interactive/structured, otherwise `markdown`). The result carries a reason and, when applicable, `requires` and `fallback` fields.

`recommendRepresentation(signals)` applies the layer policy to explicit host-provided task signals. It recommends core for useful interaction, custom layout, or collection of multiple fields. It retains capability requirements and fallbacks from `chooseRepresentation`. It does not classify natural-language requests.

`surfaceViewToText(view)` produces a linear text fallback from a renderer-facing view, including table rows, control values and extension or sandbox fallbacks. Layout and interactive behavior may be lost.

`buildSurfacePrompt(options)` produces a host-specific authoring prompt with:

- base IUI-2 authoring rules and `REPRESENTATION_POLICY`, including inline-data-only default images and sandbox egress caution;
- host locale when provided;
- exact list of declared extensions with descriptions/schema summaries/events/children flag;
- actions excluding only `irreversible` actions, including declared argument schemas and risk;
- sandbox enabled profiles and profile restrictions;
- output contract requiring only surface source compiling to IUI-2 IR;
- maximum length `options.maxChars`, clamped to at least 40, default `12,000`, with `[contract truncated]` suffix when clipped; truncation prefers a newline in the second half of the budget.

`SURFACE_PROMPT_VERSION` is `0.1.0`. `SURFACE_PROMPT` is the baseline prompt built with no extensions, actions, or sandbox profiles.

## 7. View model and built-in primitives

### 7.1 View model and fallback behavior

`buildSurfaceView(ir, ctx)` returns a renderer-neutral `SurfaceView`:

```ts
export interface SurfaceView {
  kind: "surface-view";
  children: ViewNode[];
}

export type ViewNode =
  | { kind: "text"; key?: string; text: string }
  | {
      kind: "element";
      key?: string;
      tag: string;
      classes?: string[];
      attrs?: Record<string, string | number | boolean | null | undefined>;
      props?: Record<string, unknown>;
      events?: Record<string, (event: ViewEvent) => void>;
      children: ViewNode[];
    }
  | {
      kind: "extension";
      key?: string;
      name: string;
      path: string;
      props: Record<string, unknown>;
      events: Record<string, (value: unknown) => void>;
      children: ViewNode[];
      fallback: ViewNode[];
      signature: string;
    }
  | {
      kind: "sandbox";
      key?: string;
      path: string;
      html: string;
      title: string;
      profile: "visual" | "interactive";
      height: number;
      fallback: ViewNode[];
      signature: string;
    };
```

```ts
export interface ViewEvent {
  type: string;
  value?: string;
  preventDefault(): void;
}
```

Element renderers MUST pass a normalized `ViewEvent` to the matching handler. For `input` and `change` controls, `value` is the displayed text. `preventDefault()` cancels the native default when one exists and may be a no-op otherwise. The DOM renderer translates native events to this contract. Custom renderers using the earlier DOM `Event` signature must update their event translation. This is a package API change and leaves IUI-2 source and IR unchanged.

Key and fallback rules:

- Keys are derived from structural paths (root prefix `r`, child `${prefix}/${index}`, nested `${prefix}/then`/`${prefix}/item/${encodeURIComponent(token)}`). `Each` keys are encoded item tokens; duplicate keys are disambiguated as `${token}#${index}` and emit a warning diagnostic.
- Each node is evaluated in isolation. On failure (expression error, invalid prop, renderer exception, unavailable capability), the node uses its `fallback` IRValue when it evaluates to non-empty display text; otherwise it uses the relevant default message. Fallback views are Markdown-rendered `div.iui-p-md.iui-p-fallback` with `data-fallback="error|unavailable|empty"`; error and unavailable fallbacks use `role="status"`, while empty fallbacks do not.
- Missing props or invalid values produce local failure fallbacks where section 7.2 says so; they do not abort sibling nodes.
- Markdown links carry a click event handler when `capabilities.links.open` is configured; the handler prevents default navigation and invokes the host open hook with the allowed safe URL. Links denied by host policy, or with invalid URLs, render only their label.
- `buildSurfaceView` MUST NOT mutate the input IR or runtime state.

### 7.2 Primitive contract

In the tables below, `*` marks a compiler-required prop, values after `=` are defaults, `event` means an `on...` expression prop, and `fallback` is an optional common attribute on every primitive that supplies an IRValue rendered on failure/empty/unavailable.

#### Layout and structure

| Tag | Children | Props | Rendered contract |
| --- | --- | --- | --- |
| `Stack` | blocks | `gap: sm\|md\|lg = md` | `div.iui-p-stack.iui-p-gap-{gap}` containing rendered children in order. |
| `Row` | blocks | `gap = md`; `wrap: boolean = true`; `align: start\|center\|end\|stretch = stretch`; `justify: start\|center\|end\|between = start` | `div.iui-p-row` with gap, alignment, justification, and optional `iui-p-wrap` classes. |
| `Grid` | blocks | `columns: number(1..4) = 2`; `gap = md` | `div.iui-p-grid.iui-p-cols-{n}.iui-p-gap-{gap}`; invalid columns coerce/clamp to rounded 1..4 in the view. |
| `Box` | blocks | `tone: plain\|surface\|muted\|accent\|warning = surface`; `padding: none\|sm\|md\|lg = md` | `div.iui-p-box.iui-p-box--{tone}.iui-p-pad-{padding}` containing children. |

#### Content, data, and media

| Tag | Children | Props | Rendered contract |
| --- | --- | --- | --- |
| `Markdown` | markdown text/interpolation | none | Concatenates evaluated text, trims, renders Markdown to safe nodes in a `div.iui-p-md`; empty result renders nothing; child elements are rejected. |
| `Text` | inline text/interpolation | `variant: body\|title\|subtitle\|caption\|label = body`; `tone: default\|muted\|accent\|success\|warning\|danger = default` | `p` (body/caption/label), `h2` (title), or `h3` (subtitle) with `iui-p-text`, variant, and tone classes; inline Markdown rendering. |
| `Callout` | blocks | `tone: info\|success\|warning\|danger = info`; `title: string` | `div.iui-p-callout.iui-p-callout--{tone}[role=note]`; optional `p.iui-p-callout-title` followed by block children. |
| `Metric` | void | `label*: string`; `value*: any`; `detail: string`; `tone = default` | `div.iui-p-metric.iui-p-tone-{tone}` with `p.iui-p-metric-label`, formatted `p.iui-p-metric-value`, optional `p.iui-p-metric-detail`; numeric values formatted with locale and max 2 fraction digits; non-numeric values displayed as text. |
| `Badge` | inline text/interpolation | `tone: neutral\|accent\|success\|warning\|danger = neutral` | `span.iui-p-badge.iui-p-badge--{tone}` with trimmed plain text (interpolations still evaluate); empty text renders an empty span. |
| `Table` | void | `columns*: array` (non-empty); `rows*: array`; `caption: string` | Validates columns/rows; rows are arrays or records keyed by own column names; columns with all present values numeric align end; `div.iui-p-table-wrap` (`role=region`, `tabindex=0`, aria-label caption or table label) wraps `table.iui-p-table` with `caption` when supplied, `thead` own-column `th[scope=col]`, and `tbody` rows. Invalid columns/rows produce local fallback and `invalid-prop`. |
| `Image` | void | `src*: string`; `alt*: string` (non-empty after trim); `caption: string` | Resolves `src` under the host image policy (inline raster data URL only by default, or a trusted host resolver result); rejected or invalid URLs produce `unsafe-url` fallback; invalid alt produces `invalid-prop` fallback. Renders `figure.iui-p-figure` containing `img.iui-p-image` with safe `src`, `alt`, `loading=lazy`, `decoding=async`, and optional `figcaption.iui-p-figure-caption`. |

#### Controls

| Tag | Children | Props | Rendered contract and event |
| --- | --- | --- | --- |
| `Button` | inline text/interpolation | `variant: primary\|secondary\|quiet = primary`; `disabled: boolean = false`; `onClick: event` | Requires non-empty trimmed label; empty label reports `empty-label` and renders fallback (`buttonLabel` message). Renders `button[type=button].iui-p-button.iui-p-button--{variant}` with disabled state; when enabled, click dispatches `onClick` with `{type:"click"}`. |
| `Slider` | void | `label*: string`; `value*: any`; `min: number = 0`; `max: number = 100`; `step: number = 1` (minimum effective step .0001); `suffix: string`; `onInput: event`; `onChange: event` | Clamps value to min..max; renders `div.iui-p-field.iui-p-field--range` with label, `output` (formatted value + suffix), and `input[type=range]` with id/min/max/step/aria-valuetext. Input dispatch uses `onInput` if bound else `onChange`, with `{type:"input", value:number}`. |
| `NumberInput` | void | `label*: string`; `value*: any`; `min: number`; `max: number`; `step: number`; `placeholder: string`; `suffix: string`; `onInput: event`; `onChange: event` | Renders label + `input[type=number][inputmode=decimal].iui-p-input`, optional suffix; finite numeric value displayed as string; input dispatch uses `onInput` if bound else `onChange`, with value number or `null` for blank/non-finite input. |
| `TextInput` | void | `label*: string`; `value*: any`; `placeholder: string`; `onInput: event`; `onChange: event` | Renders label + `input[type=text].iui-p-input`; optional placeholder; dispatch uses `onInput` if bound else `onChange`, with string value. |
| `Select` | void | `label*: string`; `value*: any`; `options*: array`; `onInput: event`; `onChange: event` | Normalizes string/number/boolean options or object records with own `value` and/or `label` (a missing side falls back to the other); invalid/empty options produce `invalid-prop` fallback. Renders label + `select.iui-p-input.iui-p-select` with options; dispatch prefers `onChange` else `onInput`, with `{type:"change", value:string}`. |

Every control field includes a visible `<label>` linked by `for` to the control id. All primitive `fallback` attributes are optional and evaluated in the parent/local scope. Prop type mismatches that are not explicitly coerced by the runtime use the view defaults in the table where safe, or the component's failure fallback/diagnostic as specified. Void primitives are self-closing in source parsing as described in section 3.2.

### 7.3 Control-flow and special nodes

- **`Show`** requires `when` (compiler emits `missing-prop` if absent, defaulting the compiled value to static false). Truthy `when` renders children; falsy `when` renders `fallback` with empty fallback state/message if provided, otherwise renders nothing. Evaluation failure renders the node fallback with error state.
- **`Each`** requires `items` (array) and optional `as` local name (default `"item"`, must be valid local/state name), optional `key` expression, optional `fallback`. Non-array items emit `invalid-prop` and fallback; empty items render fallback (`fallbackEmpty`) or nothing. Each item renders block children with the item local bound. A key evaluation failure renders the `Each` error fallback. Key evaluation must yield string, number, or boolean (or null/undefined -> index); other key values emit `invalid-key` warning and use the indexed token; duplicate keys emit `duplicate-key` warning and are disambiguated.
- **`Sandbox`** requires `title` and `html`, is void and accepts no children, optional `profile` static `visual`/`interactive` (default `visual`), optional `height` number. See section 10 for runtime isolation and CSP.
- **`Extension`** (`L2`) uses an uppercase name and is validated against the host declaration; props schema/children/event rules are in section 8.1 and renderer rules are in section 8.2.

### 7.4 Markdown (L0)

Markdown rendering MUST use safe host view nodes and MUST NOT interpret raw HTML:

- Block constructs: headings (`#` through `######`; implementation maps heading depth `n` to `h(min(6, n+1))`), paragraphs, unordered lists (`-`, `*`, `+`), ordered lists (decimal marker, preserving start value), blockquotes, fenced code blocks with an optional language (`data-lang`) and a closing backtick run of at least the opening length, horizontal rules, pipe tables with separator rows and alignment markers.
- Inline constructs: `**strong**`, `*em*`, `` `code` `` (matched by exact backtick run length), and `[label](url)`.
- Code fence and inline code content is literal: component tags and interpolation markers inside it are never parsed as source syntax by the parser (section 3.4) or as markup by the Markdown renderer.
- Raw HTML remains text. Lowercase unknown tags remain Markdown text; uppercase unknown names are extension candidates as described in section 3.1.
- Table parsing requires a header row containing `|`, a separator row whose cells match the alignment pattern, and zero or more following pipe-containing body rows; cells are inline-rendered.
- URLs pass `safeSurfaceUrl` or the host image policy, after control characters and spaces (`U+0000..U+0020`, `U+007F`) are stripped and empty/over-4,096-character URLs are rejected:
  - links allow `http://`, `https://`, `mailto:`, `tel:`, `#...`, `?...`, root-relative `/...` (not `//`), and relative `./` or `../`; the host `capabilities.links` allow/open policy is then applied and a denied or invalid link degrades to its label;
  - images by default allow only raster `data:image/(png|jpeg|jpg|gif|webp|avif)` URLs with optional parameters; no remote, `blob:`, root-relative, protocol-relative, or relative URLs are fetched directly. A host `capabilities.images.resolve` result is validated by `safeResolvedImageUrl`, which allows `http://`, `https://`, inline raster `data:image`, `blob:`, root-relative `/...` (not `//`), and `./` or `../` relative URLs; `capabilities.images: false` disables images;
  - invalid or rejected image URLs report `unsafe-url` and use the image fallback.
- Image `alt` MUST be a non-empty string after trimming; images with no descriptive alt are invalid and produce a local fallback.

## 8. Host extensions (L2)

### 8.1 Compilation and validation

- Extension tag names must satisfy section 3.1 and be <= 64 characters. Props are compiled into IR value maps, with `on[A-Z]...` event bindings; props with reserved names or illegal characters are rejected; events must be expression attributes.
- At view construction, the host must declare the extension in `host.capabilities.extensions`. If absent, emit `extension-missing` and use `extensionUnavailable` fallback. If no renderer supports the name, emit `extension-unavailable` and use the same fallback.
- Declared props must pass `propsSchema` (section 6.4.2) when present; invalid props emit `invalid-prop` and fallback.
- Children are allowed only when `acceptsChildren` is true; otherwise any compiled child node produces `invalid-children` and fallback. Whitespace-only source children compile to an empty child list.
- Event bindings are allowed only when listed in `allowedEvents`; unsupported events emit `invalid-event` warning and are ignored. Allowed events become view event callbacks that dispatch `{ type: "extension", value }` through the runtime.

### 8.2 DOM extension renderer contract

`DomRenderer` accepts `extensions: Record<string, DomExtensionRenderer>`. A DOM extension renderer receives:

```ts
export interface DomExtensionRenderContext {
  name: string;
  props: Record<string, unknown>;
  children: Node[];
  dispatch(eventName: string, value?: unknown): void;
  document: Document;
}

export type DomExtensionRenderer = (context: DomExtensionRenderContext) => Node | null;
```

The renderer MUST return a DOM `Node`; returning a `DocumentFragment` is wrapped in `div.iui-p-extension-root`, and returning any non-Node or throwing produces `extension-error` and the computed extension fallback. Extension renderers are trusted host code; the `children` passed to them are generated by the host DOM renderer and follow the same safe node/attribute/event rules. `dispatch` reads the event callback map from the extension root's current metadata; patching unchanged output updates that metadata to the new view so future dispatches use current handlers, while removed roots are detached from the host DOM. Extension output, including a fallback cached after a renderer error, is reused only when the extension name and stable signature are unchanged; otherwise it is recreated.

## 9. DOM renderer and sandbox

### 9.1 Renderer interface and mounting

```ts
export interface RenderContext { report(diagnostic: SurfaceDiagnostic): void; }

export interface SurfaceRenderer {
  render(view: SurfaceView, context: RenderContext): void;
  supportsExtension?(name: string): boolean;
  supportsSandbox?(): boolean;
  destroy?(): void;
}
```

`DomRenderer` requires a document (`options.document` or `container.ownerDocument`) and creates and appends one root `div.iui-surface` to the supplied container, with `data-iui-version="2"`, `data-theme` (`auto` default, or `light`/`dark`/`inherit`), and `lang` when a locale is supplied. `DomRendererOptions` also accepts optional trusted `sandboxThemeCSS` inserted into L3 sandbox documents. It patches children in place by stable key and positional compatibility, updates class/attrs/props/events/children, and removes the root on `destroy()`. `setTheme(theme)` updates `data-theme`.

`mountSurface(options)` is the convenience binder: it resolves locale (`options.locale` > `host.locale` > `document.documentElement.lang` > `en-US`), creates a `DomRenderer` with theme/extensions/document/locale and optional `sandboxThemeCSS`, and returns a `SurfaceRuntime` using that renderer.

### 9.2 DOM patching rules

- Text nodes are updated through `Text.data`; elements are reused only for the same kind and tag name; differing kind/tag replaces the node subtree.
- `syncAttrs` MUST NOT set `class`, `className`, `srcdoc`, `style`, or any `on*` attribute from arbitrary view attrs. Boolean `false`/`null`/`undefined` attrs are removed; `true` sets an empty string value; other values are stringified.
- `value` is applied to `INPUT`, `SELECT`, and `TEXTAREA` controls through the host DOM property; other props are not reflected into DOM attributes by the reference renderer.
- Event listeners are managed by event type and updated from the latest view handler map; stale listeners are removed.
- Before patching, active focus and text selection inside the root are captured; after patching, focus and selection are restored when the element remains connected and inside the root. Keyed moves MUST preserve element identity where compatible.
- All L0–L2 model-derived text MUST reach the host DOM as text nodes, not HTML parsing; only L3 sandbox HTML is inserted through `iframe.srcdoc`. `innerHTML` MUST NOT be used for model content.
- Runtime renderer exceptions emit `renderer-error` and attempt one safe fallback view render; repeated renderer failure is swallowed without corrupting the container.

### 9.3 Default theme and accessibility baseline

`@intelligent-ui/core/styles.css` provides scoped default styles under `.iui-surface` (never global selectors) with:

- light, dark, auto (`prefers-color-scheme`), and host-inherited (`--iui-*` custom properties) themes;
- layout, typography, controls, tables, fallbacks, extension roots, and sandbox iframe presentation; L3 documents receive a minimal base style using `--iui-text`/`--iui-bg`/`--iui-font` with fallbacks and an optional trusted host `sandboxThemeCSS` for theme continuity;
- container queries for narrow layouts (`max-width: 460px` and `300px`);
- visible `:focus-visible` outlines and reduced-motion handling (`prefers-reduced-motion: reduce`);
- default fallback visual states (`error`, `unavailable`, `empty`) distinct from normal content.

Baseline accessibility requirements for the core and theme:

- Every input control MUST have a visible label associated by `for`/`id`; sliders MUST expose `aria-valuetext` with formatted value/suffix.
- Valid tables MUST have a caption when supplied; otherwise they MUST have an accessible label from `messages.tableLabel`; the scroll region MUST be keyboard-focusable (`tabindex=0`) with an accessible label.
- Images MUST require non-empty alt text; decorative/empty alt is not accepted by the core Image primitive.
- Valid buttons MUST render native `<button type="button">` with visible text and disabled semantics (an empty-label button renders the error fallback); callouts use `role="note"`; error and unavailable fallbacks use `role="status"`.
- The default theme SHOULD target WCAG 2.2 AA contrast/focus/reduced-motion expectations, but a formal audit is not part of this repository revision and no conformance claim may be made without audit evidence.

## 10. Sandbox isolation (L3)

### 10.1 Host capability and profile rules

- `capabilities.sandbox` absent/false disables sandbox rendering; `true` enables both `visual` and `interactive`; an object enables only its listed profiles.
- Enabling `interactive` is a host security decision: the host MUST provide external egress isolation as described in section 10.2. The runtime cannot enforce network isolation from inside the frame; a host that cannot provide it MUST NOT enable `interactive` (the DSH binding disables all L3 profiles).
- A `Sandbox` node is allowed only when its profile is enabled by the host and the renderer supports sandbox (`DomRenderer.supportsSandbox()` returns true). Otherwise the runtime emits `sandbox-unavailable` warning and renders the sandbox fallback with `messages.sandboxUnavailable`.
- `html` and `title` must evaluate to strings; title must be non-empty after trim; html must be non-empty after trim and <= 80,000 characters. Invalid cases emit `invalid-prop` or `limit` and fallback.
- Height is an integer in `120..640` pixels. The compiler clamps finite static numeric values into that range; IR validation rejects out-of-range host IR; at view build, missing or out-of-range values become `240` pixels and valid values are rounded.

### 10.2 Generated document and frame attributes

`buildSandboxDocument(view, options?)` produces a complete HTML document with charset, viewport, a CSP meta element ahead of the base style and content, minimal base style (theme variables `--iui-text`, `--iui-bg`, `--iui-font` with dark-mode text fallback), reduced-motion CSS and the supplied HTML body. `options.themeCSS` is trusted host CSS inserted as an additional style after the base style, with `</style` escaped. A leading doctype in supplied HTML is removed before insertion, and obvious `<meta http-equiv="refresh" ...>` tags are stripped as defense-in-depth. The document MUST be loaded through `iframe.srcdoc`; the iframe has:

- `class="iui-p-sandbox"`, `title` from the node;
- `sandbox=""` for `visual` (scripts blocked) and `sandbox="allow-scripts"` for `interactive` (inline scripts allowed only inside the frame);
- `sandbox` MUST NEVER include `allow-same-origin`;
- `referrerpolicy="no-referrer"`, `loading="lazy"`, `style.height = "${clampedHeight}px"`;
- CSP: `default-src 'none'; img-src data: blob:; media-src data: blob:; style-src 'unsafe-inline'; font-src data:; script-src 'none'` for visual or `script-src 'unsafe-inline'` for interactive; `connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; navigate-to 'none'`.

The iframe content MUST NOT receive host cookies, host storage, host DOM access, or a host action bridge. Personal data, forms, host actions, and model credentials MUST NOT be placed in sandbox HTML. The runtime validates sandbox inputs in section 10.1 but does not sanitize or inspect arbitrary sandbox HTML. The sandbox attribute and CSP block subresources, connections, and forms; stripping obvious meta-refresh tags and adding `navigate-to 'none'` are defense-in-depth, NOT a guaranteed network egress boundary for `interactive` L3. Browser CSP support varies, and an inline script in the `interactive` profile can assign `location.href` or otherwise navigate the frame, causing a network request. Therefore a host MUST enforce network egress isolation outside the frame (for example, an isolated process/origin with network access blocked) before enabling `interactive`, and MUST NOT place sensitive data in sandbox HTML. `visual` blocks scripts and is also defense-in-depth. Content blocked by CSP is contained within the frame; it does not trigger a host fallback by itself.

## 11. Packaging, project standards, and verification

### 11.1 Package and build contract

The repository contains the core implementation, this normative specification, a packaged DSH binding, a terminal renderer example, and private decision toolkit and MCP Apps prototypes, and an opt-in DSH travel example:

- core package `@intelligent-ui/core@0.3.0`, ESM (`"type": "module"`), Node >= 22;
- core exports:
  - `.` -> `dist-lib/index.js` + declaration entry `dist-lib/types/index.d.ts`;
  - `./styles.css` -> `dist-lib/surface.css`;
  - `./package.json` -> package metadata;
- build command: `npm run build` (core Vite library build targeting ES2022, TypeScript declarations via `tsc -p tsconfig.lib.json`, postbuild CSS declaration stub, then the DSH host binding build);
- typecheck command: `npm run typecheck`;
- formatting and lint command: `npm run check`
- package consumer verification: `npm run test:package`
- core source location: `packages/core/src/surface`;
- public entry `src/surface/index.ts` exports the APIs and types defined in this specification: version constants (`SURFACE_PROTOCOL`, `SURFACE_LAYER`, `SURFACE_IR_VERSION`), parser (`parseSurfaceSource`, `probeTagStart`, `SurfaceCompiler`, `compileSurface`) and limit constants, IR validator (`validateSurfaceIR`), expression parser/evaluator (`parseExpression`, `evaluateExpression`, `evaluateExpressionSource`, `findMatchingBrace`, `SurfaceExpressionError`, `SurfaceEvaluationError`), runtime/state (`SurfaceRuntime`, `SurfaceState`, state-name helpers), host helpers (`checkSurfaceAction`, `validateJsonSchema`, `validateHostCapabilities`, `allowedSandboxProfiles`, `resolveHostImageSource`, `resolveHostLinkPolicy`, `HostLinkPolicy`, capability lookup, `resolveMessages`), view builders (`buildSurfaceView`, `renderBlocks`, `countIRNodes`), Markdown/URL helpers (`renderMarkdown`, `renderInline`, `MarkdownRenderOptions`, `safeSurfaceUrl`, `safeResolvedImageUrl`), policy/prompt APIs, component/tag metadata, DOM adapter (`DomRenderer`, `mountSurface`, `buildSandboxDocument`, `SandboxDocumentOptions`), messages, and all supporting TypeScript types including `ImageCapability` and `LinkCapability`;
- host binding package `@intelligent-ui/dsh@0.3.0` under `packages/dsh`, built into `packages/dsh/lib` with server entry `index.js` and client entry `client.js`; it bundles the core runtime, registers the `render_surface` tool with the IUI-2 prompt, mounts compiled Surface IR through `DomRenderer` in the keyed `tool.call.toolview`, and handles only the declared read-only `copy_text` and `open_link` actions (`open_link` accepts absolute HTTPS URLs and opens with `noopener,noreferrer`). The binding disables all L3 sandbox profiles (`DSH_SANDBOX_PROFILES = []`), allows only absolute HTTPS Markdown links through a host link capability and host click handler, permits only inline raster `data:image` URLs (no host image resolver), renders valid partial `source` while arguments stream without transient diagnostics, and keeps final presentation metadata with a source replay fallback. Its README is operational documentation and does not modify this core specification;
- private workspaces `@intelligent-ui/decision-kit` and `@intelligent-ui/mcp-apps` provide a deterministic plan comparison example and an MCP Apps server and view. These prototypes do not change the IUI-2 protocol or IR schema.
- the DSH travel example reuses the surface view for its `plan_trip` tool. Its simulated planning rules and acceptance procedure are documented in `examples/dsh-travel-planner/README.md`.
- a host must explicitly import `@intelligent-ui/core/styles.css`; no framework adapter package or shared host framework is part of the retained tree.

Build and packaging constraints:

- Production build and typecheck MUST pass under strict TypeScript settings (`strict` and `noUncheckedIndexedAccess`); the build emits ESM output, CSS, and declarations at the exported paths above.
- Core runtime code MUST have no runtime dependencies; only build/dev tooling may depend on Vite and TypeScript. The DSH binding bundles core into its package and relies only on host-provided DSH packages and React.
- `specs/specification.md` MUST be the single normative document. Protocol, IR schema, and package versions MUST remain explicit in code and documentation.
- Component metadata returned by `componentSpec` and `primitiveSpecs` MUST be recursively frozen and exposed through readonly types.
- Public exports MUST match the documented API surface. Behavior changes MUST update this specification in the same change set.
- The repository MUST NOT reintroduce legacy catalogs, compatibility layers, or generated build output without explicit approval. DSH is the packaged host binding. The private MCP Apps prototype, terminal example, playground, evaluation tools, deterministic tests, browser verification, CI and project participation documents are also retained.

### 11.2 Engineering and change-control standards

- **Traceability.** Every behavior change MUST identify the affected normative sections, source locations, and verification method.
- **One architecture.** IUI-2 v2 is the only supported architecture. Do not add aliases, migrations, or dual paths for the previous fixed-block design.
- **Untrusted-by-default review.** Changes touching parsing, expression evaluation, URL/Markdown rendering, DOM patching, extensions, or sandboxing MUST include a security review of trust boundaries and safe fallback behavior.
- **Deterministic verification first.** Prefer focused deterministic tests or type/build checks over live model runs. Live model tests require explicit token-budget approval.
- **Honest evidence.** Do not claim security, accessibility, compatibility, or performance conformance without recorded evidence. State gaps explicitly in the verification section.
- **Minimal repository surface.** Keep source, documentation, examples, and verification relevant to the supported contracts. Keep generated outputs out of version control.
- **Versioning.** Use Semantic Versioning for the package and specification revision. Protocol (`IUI-2`), IR schema (`0.1.0`), and package versions are distinct and MUST be updated when their contracts change. Breaking protocol or schema changes require a new version, not silent reinterpretation.
- **No unsafe primitives.** New runtime features MUST NOT introduce `eval`, `new Function`, arbitrary script execution, `innerHTML` for model content, prototype-key access, or unbounded recursion without explicit design review and bounded fallbacks.
- **Accessibility by construction.** New primitives MUST define semantic labels/roles, keyboard and focus behavior, error/fallback announcements, and reduced-motion/theme behavior in this specification before implementation.
- **Code style.** Biome formats and checks TypeScript, JavaScript modules, CSS, and package configuration. Run `npm run format` to apply formatting and `npm run check` to verify it.
- **Build gate.** A change is not complete until `npm run build` and `npm run typecheck` pass and this specification is updated for changed behavior.

### 11.3 Current verification status and known limitations

Revision 1.2.0 retains the following verification paths.

| Contract | Source | Verification |
| --- | --- | --- |
| Sections 6–7, normalized view events | `packages/core/src/surface/types.ts`, `view.ts`, `markdown.ts` | `npm test` exercises renderer-independent input, selection, clicks, state, actions, and link activation. |
| Section 9, DOM event translation and lifecycle | `packages/core/src/surface/dom-renderer.ts` | `npm run test:browser` runs the retained Chrome/Chromium browser check for input, clicks, streaming, focus, links, and teardown. |
| Sections 2 and 7, renderer integration | `examples/terminal-renderer.mjs` | `npm test` exercises the terminal renderer as a non-DOM target. |
| Sections 6 and 11, task signals and text fallback | `policy.ts`, `text-renderer.ts` | `npm test` and `npm run eval` check explicit signals and text output. |
| Section 11, private prototypes | `packages/decision-kit`, `packages/mcp-apps`, `examples/playground` | `npm test`, `npm run eval` and `npm run test:product-browser` check calculations, MCP tool integration and a local browser host. |
| Section 11, DSH travel example | `examples/dsh-travel-planner` | `npm test` checks planning constraints and surface behavior. `npm run test:dsh-travel` exercises a local DSH Web profile with a fixture model. |
| Section 11, build and types | Workspaces | `npm run check`, `npm run typecheck`, and `npm test` verify formatting, types, and behavior. |
| Sections 3 and 11, metadata and packages | `components.ts`, package manifests, declaration postbuild | `npm test` checks immutable metadata and DSH tool registration. `npm run test:package` checks packed files and strict NodeNext and Bundler consumers. |

The CI workflow runs these checks on Node.js 22 and 24. Browser verification requires a local Chrome or Chromium executable. The terminal example linearizes layout and uses fallbacks for extensions and sandbox nodes.

DSH is the packaged host integration. The travel example is verified in local DSH Web with a fixture model. The private MCP Apps prototype is tested with an in-memory client and a local browser bridge. The terminal example demonstrates a rendering target. Live model behavior, external MCP Apps host products, A2UI conformance, formal accessibility conformance and independent review remain outside the current verification evidence. Synthetic evaluation reports local compile and render timings. Model token efficiency and user outcomes require external measurements.

Revision 1.0.2 recorded temporary deterministic and headless-browser checks and a DSH web-profile startup. Those historical checks are not part of the retained suite and do not establish current release conformance.
