import { defineTool } from "@deepseek-ai/dsh-tools";
import type { Context } from "@deepseek-ai/cordis";
import {
  BLOCK_TYPES,
  IUI_TOOL_NAME,
  iuiSystemPrompt,
  iuiToolDescription,
  validateAnswerOps,
} from "@intelligent-ui/core/agent";
import { DSH_MANIFEST } from "./manifest.js";

export { DSH_ALLOWED_RISKS, DSH_LOCAL_EVENTS, DSH_MANIFEST, dshAction, dshForwardBlockEvent } from "./manifest.js";
export { createDshPassHost } from "./pass.js";
export type {
  DshPassHost,
  DshPassOptions,
  PassRefreshResult,
  PassRefreshStatus,
} from "./pass.js";
export {
  applyDayPlanPatch,
  applyOfflineQueue,
  createBackendDayPlanStorage,
  createDshDayPlanHost,
  createLocalStorageDayPlanStorage,
  createMemoryDayPlanStorage,
} from "./day-plan.js";
export type {
  DayPlanOfflinePatch,
  DayPlanPatchKind,
  DayPlanStorage,
  DayPlanTaskPatch,
} from "./day-plan.js";
export {
  installPassLifecycleCleanup,
  isSignedOutAccountState,
} from "./pass-lifecycle.js";
export type { PassLifecycleContext } from "./pass-lifecycle.js";
export { createPassActionRunner } from "./pass-actions.js";
export type {
  PassActionRunInput,
  PassActionRunResult,
  PassActionRunner,
  PassActionRunnerOptions,
} from "./pass-actions.js";

export const name = "intelligent-ui";

/** Services this plugin needs before `apply` runs. */
export const inject = ["tools", "systemPrompt"];

/** Compact prompt switch for hosted coverage runs (P9-27): IUI_COMPACT_PROMPT=1. */
export const DSH_COMPACT_PROMPT =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.IUI_COMPACT_PROMPT === "1";

const DESCRIPTION = iuiToolDescription({
  name: IUI_TOOL_NAME,
  capabilities: DSH_MANIFEST,
  answerEnvelope: true,
  compact: DSH_COMPACT_PROMPT,
});

const DSH_RULES = [
  "The DSH host renders the tool result inline as one card. Call `render_iui` exactly once per turn. Calling it again in the same turn stacks duplicate cards in the DSH host, so one call then brief text is the whole answer.",
  "Use at most 3 blocks in one DSH answer. Put the main content first and any form last. Do not use the `ask` op in DSH; put choices in a form block instead.",
  "Suggestion chips and form CTAs arrive as normal user text. Declared host actions are executed by the host locally and are not sent to you as messages; do not expect a message after them. Tab, step, and calendar selections stay in the UI and are not sent to you; do not treat a missing selection message as a missing answer.",
  "Only propose actions declared in the host capability manifest. The host confirms every reversible action before sending it back to the session; never invent an action or describe an irreversible operation.",
  "A request for an interface, dashboard, comparison, plan, chart, form, itinerary, or interactive tool is answered by calling `render_iui` immediately. Do not call `working_directory`, `read`, `glob`, `grep`, shell, or other tools first; they are unnecessary for a self-contained interface answer. Exception: for travel or place requests, if a web search tool is available, search first and copy real image URLs from the results into item img fields. Never invent image URLs; omit img when no real URL was found.",
  "Host runtime-context and time-context messages are metadata, not user requests. Ignore their contents when deciding what to answer; the last actual human message is the task.",
  "Every `render_iui` call replaces the previous interface. When the user interacts through a declared action, resend the complete interface with the same block ids, including unchanged blocks. Never send patch or delta ops such as `{\"t\":\"set\"}`.",
].join(" ");

export function buildDshSystemPrompt(compact: boolean): string {
  return [
    iuiSystemPrompt({
      mode: "tool",
      productName: "DeepSeek Harness",
      capabilities: DSH_MANIFEST,
      answerEnvelope: true,
      compact,
    }),
    "## DSH host rules",
    "",
    DSH_RULES,
  ].join("\n\n");
}

const SYSTEM_PROMPT = buildDshSystemPrompt(DSH_COMPACT_PROMPT);

const OUTPUT = {
  type: "object",
  additionalProperties: false,
  properties: {
    ops: {
      type: "array",
      required: true,
      items: { type: "json" },
      description: "Validated, sanitized IUI-1 ops in display order.",
    },
    issues: {
      type: "array",
      items: { type: "json" },
      description: "Validation issues; the valid ops still render.",
    },
    envelope: {
      type: "json",
      description: "The validated Answer Envelope, or null in legacy mode.",
    },
    legacy: {
      type: "boolean",
      description: "True when the model did not send an Answer Envelope.",
    },
    duplicate: {
      type: "boolean",
      description: "True when these exact ops were already rendered by the previous call.",
    },
  },
} as const;

interface IuiToolValue {
  ops: unknown[];
  issues?: unknown[];
  envelope?: unknown;
  legacy?: boolean;
  duplicate?: boolean;
}

/** Last rendered ops key for duplicate-call detection (P9-31). */
let lastRenderedKey = "";

function issueDetails(issues: unknown[]): string {
  return issues
    .slice(0, 8)
    .map((issue) => {
      if (issue && typeof issue === "object" && "path" in issue && "message" in issue) {
        return `${String((issue as { path: unknown }).path)}: ${String((issue as { message: unknown }).message)}`;
      }
      return String(issue);
    })
    .join("; ");
}

export function apply(ctx: Context): void {
  ctx.systemPrompt.section({
    name: "tool:render-iui",
    order: ctx.systemPrompt.getSectionOrder("TOOLS_SDK"),
    text: SYSTEM_PROMPT,
  });

  ctx.tools.register(
    defineTool({
      name: IUI_TOOL_NAME,
      description: DESCRIPTION,
      parameters: {
        ops: {
          // Heterogeneous JSON objects. Do not add an `items` schema: some
          // local chat-completions models (notably Qwen 2.5 via Ollama) drop
          // the tool call entirely when an array parameter has nested items.
          type: "array",
          required: true,
          description:
            "Complete, ordered IUI-1 ops for this assistant turn. Start with one answer op, then content ops, then comp ops, then ask, then done. Each entry is a JSON object in the IUI-1 wire format described above.",
        },
      },
      output: {
        schema: OUTPUT,
        render(_args: unknown, value: IuiToolValue) {
          if (value.duplicate) {
            return [
              {
                type: "text",
                text: "This exact interface is already visible to the user. Do not call render_iui again unless the user asks for a change.",
              },
            ];
          }
          const count = value.ops.length;
          const issues = value.issues ?? [];
          const mode = value.legacy ? "legacy mode" : "an answer envelope";
          if (issues.length > 0) {
            const recovery =
              count === 0
                ? " No interface was rendered. Resend the complete interface as a new render_iui call; do not send patch or delta ops."
                : " The valid ops were rendered; resend the complete interface if the requested change is missing.";
            return [
              {
                type: "text",
                text: `Rendered ${count} valid op(s) with ${issues.length} issue(s) in ${mode}: ${issueDetails(issues)}.${recovery}`,
              },
            ];
          }
          return [
            {
              type: "text",
              text: `Rendered ${count} IUI op(s) in ${mode}. The interface is now visible to the user. Do not call render_iui again unless the user asks for a change.`,
            },
          ];
        },
        presentationMeta(_args: unknown, value: IuiToolValue) {
          return value;
        },
      },
      presentCall() {
        return { card: "generic", title: "Rendering interface", kind: "other" };
      },
      async execute(args: { ops: unknown[] }): Promise<IuiToolValue> {
        const result = validateAnswerOps(args.ops, {
          blocks: BLOCK_TYPES,
          capabilities: DSH_MANIFEST,
        });
        const key = JSON.stringify(result.ops);
        const duplicate = key === lastRenderedKey && key.length > 2;
        lastRenderedKey = key;
        return {
          ops: result.ops as unknown[],
          issues: result.issues as unknown[],
          envelope: result.envelope,
          legacy: result.legacy,
          duplicate,
        };
      },
    }),
  );
}
