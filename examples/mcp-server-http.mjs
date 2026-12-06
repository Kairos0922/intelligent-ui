#!/usr/bin/env node
/**
 * HTTP MCP server with Intelligent UI enabled (P9-18 probe).
 *
 * the reference chat product cannot reach a stdio server. It needs a public HTTPS endpoint
 * at /mcp (or an OpenAI Secure MCP Tunnel to a local server). This file
 * serves the same createIuiServer() over streamable HTTP on loopback;
 * pair it with a tunnel (ngrok / cloudflared / Secure MCP Tunnel) for
 * the the reference chat product developer-mode probe:
 *
 *   npm run build
 *   node examples/mcp-server-http.mjs            # 127.0.0.1:8787/mcp
 *   ngrok http 8787                             # separate terminal
 *   # then add https://<ngrok-host>/mcp in the reference chat product Plugins
 *
 * Optional: IUI_ALLOWED_HOSTS=example.ngrok.app restricts the Host header.
 */
import { createServer } from "node:http";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createIuiServer } from "@intelligent-ui/mcp-apps";

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? "127.0.0.1";
const allowedHosts = (process.env.IUI_ALLOWED_HOSTS ?? "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const handler = createMcpHandler(() =>
  createIuiServer({ name: "intelligent-ui-example", version: "0.2.2" }),
);

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  if (url.pathname !== "/mcp") {
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not found: use /mcp" }));
    return;
  }
  const hostHeader = req.headers.host ?? "";
  if (allowedHosts.length && !allowedHosts.some((h) => hostHeader.startsWith(h))) {
    res.writeHead(403, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: `host not allowed: ${hostHeader}` }));
    return;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request(url, {
    method: req.method,
    headers: req.headers,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
  });
  const response = await handler.fetch(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if (response.body) {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
  }
  res.end();
});

server.listen(PORT, HOST, () => {
  console.log(`intelligent-ui MCP HTTP endpoint: http://${HOST}:${PORT}/mcp`);
});
