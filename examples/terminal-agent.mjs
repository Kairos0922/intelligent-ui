import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { SurfaceRuntime } from "../packages/core/dist-lib/index.js";
import { TerminalRenderer } from "./terminal-renderer.mjs";

const renderer = new TerminalRenderer();
const runtime = new SurfaceRuntime({
  renderer,
  host: {
    capabilities: {
      links: false,
      actions: [
        {
          name: "report",
          risk: "read",
          argsSchema: {
            type: "object",
            properties: { count: { type: "number" } },
            required: ["count"],
          },
        },
      ],
    },
    onAction: (intent) =>
      console.log(`Host received ${intent.name}: ${JSON.stringify(intent.args)}`),
  },
});

runtime.setSource(`<State count={0} />
<Stack>
  <Text variant="title">Counter</Text>
  <Metric label="Count" value={count} />
  <Button onClick={set("count", count + 1)}>Add one</Button>
  <Button onClick={action("report", { count: count })}>Report to host</Button>
</Stack>`);

const input = createInterface({ input: stdin, output: stdout });
function showPrompt() {
  console.log(`\n${renderer.lines.join("\n")}`);
  stdout.write("Control number or q to quit: ");
}
try {
  showPrompt();
  for await (const line of input) {
    const answer = line.trim();
    if (answer === "q") break;
    if (!renderer.activate(Number(answer))) console.log("Choose a listed control.");
    showPrompt();
  }
} finally {
  input.close();
  runtime.destroy();
}
