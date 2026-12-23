import { buildSurfacePrompt } from "@intelligent-ui/core";
import { TASKS } from "../evals/tasks.mjs";

function option(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index < 0) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
  return value;
}

const split = option("--split", "holdout");
const variant = option("--variant", "core");
if (!["all", "development", "holdout"].includes(split) || !["markdown", "core"].includes(variant)) {
  throw new Error("Use --split all|development|holdout and --variant markdown|core.");
}
const system =
  variant === "core"
    ? buildSurfacePrompt()
    : "Answer the user's task in concise Markdown. Include all information needed to complete it.";
for (const task of TASKS.filter((item) => split === "all" || item.split === split)) {
  process.stdout.write(
    `${JSON.stringify({ caseId: task.id, split: task.split, variant, system, prompt: task.prompt })}\n`,
  );
}
