import type { AgentToRendererMessage } from "@a2ui/web_core/v1_0";
import {
  BUDGETS,
  DEFAULT_OPTIONS,
  SCENARIOS,
  planTrip,
  type Focus,
  type Pace,
  type Scenario,
  type TripOptions,
} from "../../dsh-travel-planner/src/planner.js";
import { presentTrip } from "../../dsh-travel-planner/src/surface.js";

export const SURFACE_ID = "hangzhou-trip";
export const BASIC_CATALOG_ID = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";

const interests = [
  { value: "balanced", label: "均衡" },
  { value: "culture", label: "历史文化" },
  { value: "nature", label: "自然风景" },
] as const;
const paces = [
  { value: "relaxed", label: "轻松" },
  { value: "normal", label: "均衡" },
] as const;

type Choice = { readonly value: string; readonly label: string };

function picker(id: string, label: string, choices: readonly Choice[]) {
  return {
    id,
    component: "ChoicePicker",
    label,
    variant: "mutuallyExclusive",
    displayStyle: "chips",
    options: choices,
    value: { "@path": `/options/${id}` },
  };
}

function resultComponents(result: ReturnType<typeof presentTrip>) {
  const lines = result.ok
    ? [
        result.total,
        result.costs,
        ...result.days.flatMap((day) => [day.title, ...day.lines]),
        `调整说明 · ${result.changes}`,
        `未选活动 · ${result.omitted}`,
      ]
    : ["预算与约束冲突", result.costs];
  const children = lines.map((_, index) => `line${index}`);
  if (result.ok) children.push("copy");
  return [
    { id: "resultBody", component: "Column", children },
    ...lines.map((text, index) => ({ id: `line${index}`, component: "Text", text })),
    ...(result.ok
      ? [
          {
            id: "copy",
            component: "Button",
            child: "copyLabel",
            action: { event: { name: "copy" } },
          },
          { id: "copyLabel", component: "Text", text: "复制行程" },
        ]
      : []),
  ];
}

function resultData(result: ReturnType<typeof presentTrip>) {
  return { summary: result.summary, status: "" };
}

/** The same v1.0 messages are consumed by both hosts. */
export function createTripMessages(focus: Focus = DEFAULT_OPTIONS.focus): AgentToRendererMessage[] {
  const options = { ...DEFAULT_OPTIONS, focus };
  const result = presentTrip(planTrip(options), options.scenario === "completedRain");
  return [
    { version: "1.0", createSurface: { surfaceId: SURFACE_ID, catalogId: BASIC_CATALOG_ID } },
    {
      version: "1.0",
      updateDataModel: {
        surfaceId: SURFACE_ID,
        path: "/",
        value: {
          options: {
            scenario: [options.scenario],
            pace: [options.pace],
            budget: [String(options.budgetYuan)],
            focus: [options.focus],
          },
          result: resultData(result),
        },
      },
    },
    {
      version: "1.0",
      updateComponents: {
        surfaceId: SURFACE_ID,
        components: [
          {
            id: "root",
            component: "Column",
            children: [
              "title",
              "note",
              "scenario",
              "pace",
              "budget",
              "focus",
              "apply",
              "status",
              "result",
            ],
          },
          { id: "title", component: "Text", text: "杭州三日旅行规划" },
          {
            id: "note",
            component: "Text",
            variant: "caption",
            text: "两人 · 价格、时段和交通均为模拟数据 · 不含住宿及往返大交通",
          },
          picker("scenario", "旅行情景", SCENARIOS),
          picker("pace", "旅行节奏", paces),
          picker(
            "budget",
            "两人总预算",
            BUDGETS.map((value) => ({ value: String(value), label: `¥${value}` })),
          ),
          picker("focus", "兴趣偏好", interests),
          {
            id: "apply",
            component: "Button",
            child: "applyLabel",
            action: { event: { name: "replan" } },
          },
          { id: "applyLabel", component: "Text", text: "重新规划" },
          {
            id: "status",
            component: "Text",
            variant: "caption",
            text: { "@path": "/result/status" },
          },
          { id: "result", component: "Card", child: "resultBody" },
          ...resultComponents(result),
        ],
      },
    },
  ];
}

function readChoice(value: unknown): string | undefined {
  return Array.isArray(value) && value.length === 1 && typeof value[0] === "string"
    ? value[0]
    : undefined;
}

/** Convert the catalog's single-selection lists to the planner's domain values. */
export function readTripOptions(value: unknown): TripOptions | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  const focus = readChoice(record.focus);
  const scenario = readChoice(record.scenario);
  const pace = readChoice(record.pace);
  const budget = Number(readChoice(record.budget));
  if (
    !interests.some((item) => item.value === focus) ||
    !SCENARIOS.some((item) => item.value === scenario) ||
    !paces.some((item) => item.value === pace) ||
    !BUDGETS.some((item) => item === budget)
  )
    return undefined;
  return {
    focus: focus as Focus,
    scenario: scenario as Scenario,
    pace: pace as Pace,
    budgetYuan: budget,
  };
}

export function createReplanMessages(options: TripOptions): AgentToRendererMessage[] {
  const result = presentTrip(planTrip(options), options.scenario === "completedRain");
  return [
    {
      version: "1.0",
      updateDataModel: { surfaceId: SURFACE_ID, path: "/result", value: resultData(result) },
    },
    {
      version: "1.0",
      updateComponents: { surfaceId: SURFACE_ID, components: resultComponents(result) },
    },
  ];
}
