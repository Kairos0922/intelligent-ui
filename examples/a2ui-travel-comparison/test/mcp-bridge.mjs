import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";

const frame = document.getElementById("view");
const result = document.getElementById("result");
const check = (condition, message) => {
  if (!condition) throw new Error(message);
};
async function waitFor(predicate) {
  for (let i = 0; i < 400; i++) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("MCP view timed out");
}
function elements(root, selector) {
  const found = [];
  function walk(node) {
    if (node.nodeType === Node.ELEMENT_NODE && node.matches(selector)) found.push(node);
    for (const child of (node.shadowRoot || node).childNodes) walk(child);
  }
  walk(root);
  return found;
}
function text(root) {
  const parts = [];
  function walk(node) {
    if (node.nodeType === Node.TEXT_NODE) parts.push(node.textContent);
    else if (!(node.nodeType === Node.ELEMENT_NODE && ["STYLE", "SCRIPT"].includes(node.tagName))) {
      for (const child of (node.shadowRoot || node).childNodes) walk(child);
    }
  }
  walk(root);
  return parts.join(" ").replace(/\s+/g, " ");
}

try {
  const [fixture, second, expected] = await Promise.all([
    fetch("/fixture").then((r) => r.json()),
    fetch("/fixture-2").then((r) => r.json()),
    fetch("/expected").then((r) => r.json()),
  ]);
  const bridge = new AppBridge(null, { name: "Local A2UI MCP host", version: "1" }, {});
  bridge.oninitialized = () => {
    void bridge
      .sendToolInput({ arguments: { focus: "balanced" } })
      .then(() => bridge.sendToolResult(fixture))
      .catch((error) => {
        result.textContent = String(error);
      });
  };
  await bridge.connect(new PostMessageTransport(frame.contentWindow, frame.contentWindow));
  frame.src = "/view";
  const doc = () => frame.contentDocument;
  const buttons = () => elements(doc(), "button");
  const click = (label) => {
    const button = buttons().find((item) => item.textContent.trim() === label);
    check(button, `Missing button ${label}`);
    button.click();
  };
  await waitFor(() => buttons().some((item) => item.textContent.trim() === "重新规划"));
  check(text(doc()).includes("杭州三日旅行规划"), "Initial title missing");
  for (const label of ["第一天已完成，第二天下雨", "轻松", "¥1000", "自然风景"]) click(label);
  click("重新规划");
  await waitFor(() => text(doc()).includes("已完成") && text(doc()).includes(expected.estimate));
  Object.defineProperty(frame.contentWindow.navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: async (value) => {
        frame.contentWindow.copied = value;
      },
    },
  });
  click("复制行程");
  await waitFor(() => frame.contentWindow.copied);
  check(frame.contentWindow.copied === expected.summary, "Copy summary differs");
  click("固定预约地点关闭");
  click("重新规划");
  await waitFor(() => text(doc()).includes("固定预约地点已关闭"));
  check(
    !buttons().some((item) => item.textContent.trim() === "复制行程"),
    "Conflict still offers copy",
  );
  await bridge.sendToolResult(second);
  await waitFor(() => buttons().some((item) => item.textContent.trim() === "重新规划"));
  await waitFor(() =>
    buttons().some(
      (item) =>
        item.textContent.trim() === "历史文化" && item.getAttribute("aria-pressed") === "true",
    ),
  );
  await bridge.sendToolResult({
    content: [{ type: "text", text: "Invalid" }],
    structuredContent: { messages: [{}] },
  });
  await waitFor(() => doc().getElementById("status")?.textContent.includes("加载失败"));
  check(
    !buttons().some((item) => item.textContent.trim() === "重新规划"),
    "Invalid result left old surface",
  );
  await bridge.close();
  document.body.dataset.result = "pass";
  result.textContent = "MCP Apps A2UI bridge passed.";
} catch (error) {
  document.body.dataset.result = "fail";
  result.textContent = String(error?.stack ?? error);
}
