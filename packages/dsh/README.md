# @intelligent-ui/dsh

Thin DeepSeek Harness host binding for the IUI-2 (`@intelligent-ui/core`) runtime.

The package registers the `render_surface` tool, gives the model the IUI-2 authoring prompt, renders compiled Surface IR in a keyed `tool.call.toolview`, bridges DSH theme tokens, and handles the two read-only host actions it declares (`copy_text` and `open_link`).

- Server entry: `.` registers the tool and supplies the IUI-2 authoring prompt in the tool description.
- Client entry: `./client` mounts the DOM surface, handles action intents, and renders valid partial `source` while the call is streaming (`phase: "preparing"` / `"start"`). The final presentation metadata remains authoritative; replaying from tool arguments remains a fallback.
- Core is bundled into both halves; DSH supplies `@deepseek-ai/*` and React at runtime.
- The adapter declares no irreversible actions. Write actions, confirmations, persistence, and personal data remain host-owned.

## Host policy

- **Actions:** only read-only `copy_text` and `open_link`. `open_link` accepts absolute HTTPS URLs only and opens them with `noopener,noreferrer`.
- **Links:** Markdown links render only for absolute HTTPS URLs. Activation is intercepted by the host link policy and opened in a new tab with `noopener,noreferrer`; other targets degrade to their plain label.
- **Images:** only inline raster `data:image/...` URLs are allowed. Remote image URLs are blocked and render the fallback because this binding exposes no host image resolver.
- **Sandbox (L3):** all profiles are disabled. A `<Sandbox>` renders its unavailable fallback and never creates an iframe; DSH has no external egress isolation layer for interactive sandbox content.
- **Diagnostics:** transient parser diagnostics are suppressed while streaming. Final presentation diagnostics or replay compilation diagnostics are shown in the tool row.

## Build

From the repository root:

```bash
npm run typecheck
npm run build
```

The built package is in `packages/dsh/lib`.

## Install into a DSH profile

Build the package, then add it to a profile:

```bash
dsh plugin --profile web add link:/absolute/path/to/intelligent-ui/packages/dsh
```

Restart the DSH web or desktop app. Ask for an interactive answer to let the model call `render_surface`. With Work details set to Verbose, the tool row stays visible after the turn.

## Scope

This is a host binding, not a general adapter framework. Model output remains untrusted: core compiles and validates the source, the client renders only the evaluated view model, and the host executes declared actions.
