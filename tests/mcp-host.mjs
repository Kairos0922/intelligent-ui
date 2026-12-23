import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";

const result = document.getElementById("result");
const frame = document.getElementById("mcp-view");
const playground = document.getElementById("playground");
const check = (condition, message) => {
  if (!condition) throw new Error(message);
};
const waitFor = async (predicate) => {
  for (let i = 0; i < 300; i += 1) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("Timed out waiting for the view");
};

try {
  const fixture = await (await fetch("/fixture")).json();
  let message;
  const bridge = new AppBridge(null, { name: "Local test host", version: "1" }, { message: {} });
  bridge.onmessage = async (params) => {
    message = params;
    return {};
  };
  bridge.oninitialized = () => {
    void (async () => {
      await bridge.sendToolInput({ arguments: {} });
      await bridge.sendToolResult(fixture);
    })().catch((error) => {
      result.textContent = String(error);
    });
  };
  await bridge.connect(new PostMessageTransport(frame.contentWindow, frame.contentWindow));
  frame.src = "/mcp-view.html";
  await waitFor(() => frame.contentDocument?.querySelector("button"));
  const doc = frame.contentDocument;
  const input = doc.querySelector("input");
  check(input, "MCP input rendered");
  input.value = "20";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  doc.querySelector("button").click();
  await waitFor(() => message);
  check(message.content[0].text.includes('"seats":20'), "MCP selection contains edited seats");
  await waitFor(() => doc.getElementById("status").textContent.includes("sent"));
  const second = await (await fetch("/fixture-2")).json();
  await bridge.sendToolResult(second);
  await waitFor(() => doc.querySelector("input")?.value === "5");
  await bridge.sendToolResult({
    content: [{ type: "text", text: "Invalid" }],
    structuredContent: { ir: {} },
  });
  await waitFor(() => doc.getElementById("status").textContent.includes("could not be displayed"));
  check(!doc.querySelector("button"), "Invalid result removes the previous surface");
  await waitFor(() => playground.contentDocument?.querySelector("#surface input"));
  const play = playground.contentDocument;
  const seats = play.querySelector("#surface input");
  seats.value = "20";
  seats.dispatchEvent(new Event("input", { bubbles: true }));
  await waitFor(() => play.getElementById("baseline").textContent.includes("Seats: 20"));
  check(play.getElementById("policy").textContent.includes("core"), "Playground policy rendered");
  await bridge.close();
  document.body.dataset.result = "pass";
  result.textContent = "MCP Apps bridge and playground passed.";
} catch (error) {
  document.body.dataset.result = "fail";
  result.textContent = String(error?.stack ?? error);
}
