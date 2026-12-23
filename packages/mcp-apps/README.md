# MCP Apps prototype

This private workspace exposes a real MCP Apps resource through the MCP SDK. It registers `compare_plans` and `render_surface`. Both tools return text for hosts that do not display the UI, along with structured IUI-2 IR for the view.

## Start

From the repository root run

```sh
npm ci
npm run build
node packages/mcp-apps/server.mjs
```

The server uses stdio. Configure your MCP Apps host to run Node with the absolute path to `packages/mcp-apps/server.mjs` after building the workspace. A typical configuration looks like this.

```json
{
  "mcpServers": {
    "intelligent-ui": {
      "command": "node",
      "args": ["/absolute/path/to/intelligent-ui/packages/mcp-apps/server.mjs"]
    }
  }
}
```

Host configuration formats vary. Launch the server directly so package-manager output does not enter the protocol stream. The UI resource is built into `packages/mcp-apps/dist/view.html`.

## Tools

`compare_plans` accepts the case shape described in the [decision toolkit guide](../decision-kit/README.md). Monetary amounts are integer minor units. The example fixture is exported as `EXAMPLE_DECISION` from the toolkit.

`render_surface` accepts a complete IUI-2 source string. The server compiles it and returns a text fallback and Surface IR. The view validates the IR before rendering it.

Selecting a plan sends a message to the host conversation through the MCP Apps SDK. The prototype does not purchase plans. A host that supports tools without MCP Apps can read the text result.

## Verification

`npm test` exercises tool registration, tool calls and resource retrieval through an in-memory MCP client, and launches the server over stdio. `npm run test:product-browser` exercises the view with the official SDK bridge in a local test host and checks the playground in Chrome or Chromium. External host products still require their own end-to-end verification.
