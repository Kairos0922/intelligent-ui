import {
  BUDGETS,
  DEFAULT_OPTIONS,
  PACES,
  RESERVATION,
  SCENARIOS,
  planTrip,
  placeName,
  time,
  yuan,
  type DayPlan,
  type Focus,
  type TripResult,
} from "./planner.js";

function dayLines(day: DayPlan): string[] {
  const entries = [
    ...day.legs.map((leg) => ({
      start: leg.start,
      end: leg.end,
      text: `交通 · ${leg.from} → ${leg.to}（${yuan(leg.costCents)}）`,
    })),
    ...day.visits.map((visit) => ({
      start: visit.start,
      end: visit.end,
      text: `${placeName(visit.placeId)}${visit.placeId === RESERVATION.placeId ? " · 固定预约" : ""}`,
    })),
    { start: 720, end: 780, text: "午餐与休息" },
  ];
  return entries
    .sort((a, b) => a.start - b.start)
    .map((item) => `${time(item.start)}–${time(item.end)}  ${item.text}`);
}

export function presentTrip(
  result: TripResult,
  completed: boolean,
): {
  ok: boolean;
  failed: boolean;
  total: string;
  estimate: string;
  remaining: string;
  costs: string;
  changes: string;
  omitted: string;
  days: { title: string; lines: string[] }[];
  summary: string;
} {
  if (!result.ok) {
    const explanation = [
      ...result.conflicts,
      ...(result.minimumBudgetCents === undefined
        ? []
        : [`最低可行预算 ${yuan(result.minimumBudgetCents)}`]),
    ].join(" ");
    return {
      ok: false,
      failed: true,
      total: "暂无可行行程",
      estimate: "",
      remaining: "",
      costs: explanation,
      changes: "",
      omitted: "",
      days: [],
      summary: explanation,
    };
  }
  const days = result.days.map((day) => ({
    title: `第 ${day.day} 天${completed && day.day === 1 ? " · 已完成" : ""} · 步行 ${(day.walkMeters / 1000).toFixed(1)} km`,
    lines: dayLines(day),
  }));
  const total = `合计 ${yuan(result.totalCents)} · 剩余 ${yuan(result.remainingCents)}`;
  const remaining = yuan(result.remainingCents);
  const costs = `门票 ${yuan(result.ticketCents)} · 交通 ${yuan(result.travelCents)} · 餐饮 ${yuan(result.mealCents)}`;
  const changes = result.changes.length ? result.changes.join("；") : "与常规行程一致";
  const omitted = result.omitted.length
    ? result.omitted.map((item) => `${item.name}（${item.reason}）`).join("；")
    : "无";
  const summary = [
    "杭州三日行程 · 模拟数据 · 两人",
    total,
    costs,
    ...days.flatMap((day) => [day.title, ...day.lines]),
    `调整说明：${changes}`,
    result.rationale,
    `未选活动：${omitted}`,
  ].join("\n");
  return {
    ok: true,
    failed: false,
    total,
    estimate: yuan(result.totalCents),
    remaining,
    costs,
    changes: `${changes}。 ${result.rationale}`,
    omitted,
    days,
    summary,
  };
}

const focusLabels: Record<Focus, string> = {
  balanced: "均衡",
  culture: "历史文化",
  nature: "自然风景",
};
const sources = new Map<Focus, string>();

/** Compute bounded scenarios in the tool; the surface switches among them locally. */
export function createTripSurface(focus: Focus = DEFAULT_OPTIONS.focus): string {
  const cached = sources.get(focus);
  if (cached) return cached;
  const declarations: string[] = [];
  const names: string[] = [];
  const unique = new Map<string, string>();
  for (const interest of ["balanced", "culture", "nature"] as const)
    for (const scenario of SCENARIOS)
      for (const pace of PACES)
        for (const budgetYuan of BUDGETS) {
          const result = planTrip({ focus: interest, scenario: scenario.value, pace, budgetYuan });
          const data = presentTrip(result, scenario.value === "completedRain");
          const json = JSON.stringify(data);
          if (json.length > 3900) throw new Error("Scenario exceeds the IUI expression limit");
          let name = unique.get(json);
          if (!name) {
            name = `p${unique.size}`;
            unique.set(json, name);
            declarations.push(`<State ${name}={${json}} />`);
          }
          names.push(name);
        }
  const offsets = `${SCENARIOS.slice(1)
    .map(
      (scenario, i) =>
        `scenario === "${scenario.value}" ? ${(i + 1) * PACES.length * BUDGETS.length} : `,
    )
    .join("")}0`;
  const index = `((interest === "culture" ? 36 : interest === "nature" ? 72 : 0) + (${offsets}) + (pace === "normal" ? 3 : 0) + (budget === "600" ? 0 : budget === "1000" ? 1 : 2))`;
  const selected = `[${names.join(",")}][${index}]`;
  const scenarioOptions = JSON.stringify(SCENARIOS);
  const source = [
    '<State scenario="standard" />',
    '<State pace="normal" />',
    '<State budget="1500" />',
    `<State interest={${JSON.stringify(focus)}} />`,
    ...declarations,
    '<Stack gap="md">',
    '<Text variant="title">杭州三日旅行规划</Text>',
    '<Text variant="caption">两人 · 所有价格、时段和交通均为模拟数据 · 不含住宿及往返大交通</Text>',
    '<Grid columns={2} gap="sm">',
    `<Select label="旅行情景" value={scenario} options={${scenarioOptions}} onChange={set("scenario", event.value)} />`,
    '<Select label="旅行节奏" value={pace} options={[{value:"relaxed",label:"轻松"},{value:"normal",label:"均衡"}]} onChange={set("pace", event.value)} />',
    '<Select label="两人总预算" value={budget} options={[{value:"600",label:"¥600"},{value:"1000",label:"¥1,000"},{value:"1500",label:"¥1,500"}]} onChange={set("budget", event.value)} />',
    `<Select label="兴趣偏好" value={interest} options={${JSON.stringify(Object.entries(focusLabels).map(([value, label]) => ({ value, label })))}} onChange={set("interest", event.value)} />`,
    "</Grid>",
    `<Each items={[${selected}]} as="trip">`,
    '<Show when={trip.failed}><Callout title="预算与约束冲突" tone="warning"><Text>{trip.costs}</Text></Callout></Show>',
    "<Show when={trip.ok}>",
    '<Grid columns={2} gap="sm"><Metric label="预计费用" value={trip.estimate} /><Metric label="剩余预算" value={trip.remaining} /></Grid>',
    '<Callout title="费用构成" tone="info"><Text>{trip.costs}</Text></Callout>',
    '<Each items={trip.days} as="day"><Box><Text variant="subtitle">{day.title}</Text>',
    '<Each items={day.lines} as="line"><Text>{line}</Text></Each></Box></Each>',
    '<Box><Text variant="label">调整说明</Text><Text>{trip.changes}</Text></Box>',
    '<Text variant="caption">未选活动</Text><Text>{trip.omitted}</Text>',
    '<Button onClick={action("copy_text", {text: trip.summary})}>复制行程</Button>',
    "</Show></Each></Stack>",
  ].join("\n");
  sources.set(focus, source);
  return source;
}
