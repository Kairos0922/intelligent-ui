/** All prices, opening windows, travel times and reservations are simulated. */
export type Focus = "balanced" | "culture" | "nature";
export type Scenario =
  "standard" | "rain" | "completedRain" | "late" | "closure" | "reservationClosed";
export type Pace = "normal" | "relaxed";

export interface TripOptions {
  focus: Focus;
  scenario: Scenario;
  pace: Pace;
  budgetYuan: number;
}

interface Place {
  id: string;
  name: string;
  minutes: number;
  open: number;
  close: number;
  walkMeters: number;
  ticketCents: number;
  culture: number;
  nature: number;
  outdoor: boolean;
}

export const PLACES: readonly Place[] = [
  {
    id: "lake",
    name: "西湖漫步",
    minutes: 90,
    open: 540,
    close: 1080,
    walkMeters: 2200,
    ticketCents: 0,
    culture: 2,
    nature: 5,
    outdoor: true,
  },
  {
    id: "lingyin",
    name: "灵隐文化游览",
    minutes: 110,
    open: 540,
    close: 1020,
    walkMeters: 2600,
    ticketCents: 6000,
    culture: 5,
    nature: 3,
    outdoor: true,
  },
  {
    id: "xixi",
    name: "西溪湿地",
    minutes: 120,
    open: 540,
    close: 1020,
    walkMeters: 2800,
    ticketCents: 8000,
    culture: 2,
    nature: 5,
    outdoor: true,
  },
  {
    id: "kiln",
    name: "南宋官窑博物馆",
    minutes: 90,
    open: 540,
    close: 1020,
    walkMeters: 900,
    ticketCents: 0,
    culture: 5,
    nature: 1,
    outdoor: false,
  },
  {
    id: "silk",
    name: "中国丝绸博物馆",
    minutes: 75,
    open: 540,
    close: 1020,
    walkMeters: 1000,
    ticketCents: 0,
    culture: 5,
    nature: 1,
    outdoor: false,
  },
  {
    id: "canal",
    name: "京杭大运河博物馆",
    minutes: 75,
    open: 540,
    close: 1020,
    walkMeters: 1000,
    ticketCents: 0,
    culture: 5,
    nature: 2,
    outdoor: false,
  },
  {
    id: "tea",
    name: "中国茶叶博物馆展览",
    minutes: 75,
    open: 540,
    close: 1020,
    walkMeters: 1100,
    ticketCents: 2000,
    culture: 4,
    nature: 3,
    outdoor: false,
  },
];

// Index 0 is the hotel. Other indexes follow PLACES. Values are simulated minutes.
export const TRAVEL_MINUTES: readonly (readonly number[])[] = [
  [0, 20, 35, 45, 30, 25, 35, 30],
  [20, 0, 20, 35, 20, 15, 30, 20],
  [35, 20, 0, 30, 35, 30, 40, 15],
  [45, 35, 30, 0, 50, 45, 35, 35],
  [30, 20, 35, 50, 0, 15, 40, 25],
  [25, 15, 30, 45, 15, 0, 35, 20],
  [35, 30, 40, 35, 40, 35, 0, 35],
  [30, 20, 15, 35, 25, 20, 35, 0],
];

export const SCENARIOS: readonly { value: Scenario; label: string }[] = [
  { value: "standard", label: "常规出行" },
  { value: "rain", label: "出发前获知第二天下雨" },
  { value: "completedRain", label: "第一天已完成，第二天下雨" },
  { value: "late", label: "第一天 11:00 才出发" },
  { value: "closure", label: "西溪临时关闭" },
  { value: "reservationClosed", label: "固定预约地点关闭" },
];

export const BUDGETS = [600, 1000, 1500] as const;
export const PACES: readonly Pace[] = ["relaxed", "normal"];
export const DEFAULT_OPTIONS: TripOptions = {
  focus: "balanced",
  scenario: "standard",
  pace: "normal",
  budgetYuan: 1500,
};
export const MEAL_CENTS_PER_DAY = 13000;
export const PEOPLE = 2;
export const LUNCH_START = 720;
export const LUNCH_END = 780;
export const RESERVATION = { placeId: "kiln", day: 2, start: 600, end: 690 } as const;

export interface Visit {
  placeId: string;
  start: number;
  end: number;
}
export interface Leg {
  from: string;
  to: string;
  start: number;
  end: number;
  costCents: number;
}
export interface DayPlan {
  day: number;
  start: number;
  end: number;
  visits: Visit[];
  legs: Leg[];
  walkMeters: number;
  ticketCents: number;
  travelCents: number;
  mealCents: number;
  totalCents: number;
  mask: number;
}
export interface TripPlan {
  ok: true;
  days: DayPlan[];
  ticketCents: number;
  travelCents: number;
  mealCents: number;
  totalCents: number;
  remainingCents: number;
  omitted: { name: string; reason: string }[];
  changes: string[];
  rationale: string;
}
export interface TripConflict {
  ok: false;
  conflicts: string[];
  minimumBudgetCents?: number;
}
export type TripResult = TripPlan | TripConflict;

const KILN = PLACES.findIndex((p) => p.id === RESERVATION.placeId);
const byId = new Map(PLACES.map((p, i) => [p.id, i]));
function placeAt(index: number): Place {
  const place = PLACES[index];
  if (!place) throw new Error("Unknown place");
  return place;
}
function duration(from: number, to: number): number {
  const value = TRAVEL_MINUTES[from + 1]?.[to + 1];
  if (value === undefined) throw new Error("Unknown route");
  return value;
}
function routeDuration(from: number, to: number): number {
  return duration(from, to);
}
// The hotel is represented by -1. Breaks cannot overlap travel or visits.
function fit(start: number, minutes: number): number {
  return start < LUNCH_END && start + minutes > LUNCH_START ? LUNCH_END : start;
}
function windowFor(day: number, options: TripOptions): { start: number; end: number } {
  return {
    start: day === 1 && options.scenario === "late" ? 660 : 540,
    end: day === 3 ? 990 : 1080,
  };
}
function closedIds(options: TripOptions): string[] {
  return options.scenario === "closure"
    ? ["xixi"]
    : options.scenario === "reservationClosed"
      ? [RESERVATION.placeId]
      : [];
}

function scheduleDay(day: number, order: number[], options: TripOptions): DayPlan | null {
  const window = windowFor(day, options);
  const maxWalk = options.pace === "relaxed" ? 4500 : 6500;
  const walkMeters = order.reduce((sum, i) => sum + placeAt(i).walkMeters, 0);
  if (walkMeters > maxWalk) return null;
  let cursor = window.start;
  let previous = -1;
  let ticketCents = 0;
  let travelCents = 0;
  let mask = 0;
  const visits: Visit[] = [];
  const legs: Leg[] = [];
  function travel(to: number): void {
    const minutes = routeDuration(previous, to);
    const start = fit(cursor, minutes);
    const costCents = minutes * 120; // Simulated group fare, in cents per minute.
    legs.push({
      from: previous === -1 ? "酒店" : placeAt(previous).name,
      to: to === -1 ? "酒店" : placeAt(to).name,
      start,
      end: start + minutes,
      costCents,
    });
    cursor = start + minutes;
    travelCents += costCents;
    previous = to;
  }
  for (const i of order) {
    const place = placeAt(i);
    travel(i);
    const fixed = i === KILN && day === RESERVATION.day;
    const start = fixed ? RESERVATION.start : fit(Math.max(cursor, place.open), place.minutes);
    if (
      start < cursor ||
      start < place.open ||
      start + place.minutes > place.close ||
      (fixed && start + place.minutes !== RESERVATION.end) ||
      (start < LUNCH_END && start + place.minutes > LUNCH_START)
    )
      return null;
    visits.push({ placeId: place.id, start, end: start + place.minutes });
    cursor = start + place.minutes;
    ticketCents += place.ticketCents * PEOPLE;
    mask |= 1 << i;
  }
  if (order.length) travel(-1);
  if (cursor > window.end) return null;
  return {
    day,
    ...window,
    visits,
    legs,
    walkMeters,
    ticketCents,
    travelCents,
    mealCents: MEAL_CENTS_PER_DAY,
    totalCents: ticketCents + travelCents + MEAL_CENTS_PER_DAY,
    mask,
  };
}

function candidates(day: number, options: TripOptions): DayPlan[] {
  const closed = closedIds(options);
  const maxVisits = options.pace === "relaxed" ? 2 : 3;
  const eligible = PLACES.map((_, i) => i).filter((i) => {
    const p = placeAt(i);
    return (
      !closed.includes(p.id) &&
      (i !== KILN || day === 2) &&
      !(
        day === 2 &&
        (options.scenario === "rain" || options.scenario === "completedRain") &&
        p.outdoor
      )
    );
  });
  const result: DayPlan[] = [];
  function visit(order: number[]): void {
    if (order.length && (day !== 2 || order.includes(KILN))) {
      const plan = scheduleDay(day, order, options);
      if (plan) result.push(plan);
    }
    if (order.length >= maxVisits) return;
    for (const i of eligible) if (!order.includes(i)) visit([...order, i]);
  }
  visit([]);
  return result;
}

function score(mask: number, focus: Focus): number {
  return PLACES.reduce(
    (sum, p, i) =>
      sum +
      (mask & (1 << i)
        ? focus === "culture"
          ? 3 * p.culture + p.nature
          : focus === "nature"
            ? p.culture + 3 * p.nature
            : p.culture + p.nature
        : 0),
    0,
  );
}
interface Solution {
  days: DayPlan[];
  total: number;
  score: number;
  balance: number;
  variety: number;
  travel: number;
}
function solve(options: TripOptions, lockedDay?: DayPlan): Solution | TripConflict {
  if (closedIds(options).includes(RESERVATION.placeId)) {
    return { ok: false, conflicts: ["固定预约地点已关闭，必须先调整预约。"] };
  }
  const first = lockedDay ? [lockedDay] : candidates(1, options);
  const second = candidates(2, options);
  const third = candidates(3, options);
  let best: Solution | undefined;
  let minimum = Number.POSITIVE_INFINITY;
  for (const a of first)
    for (const b of second) {
      if (a.mask & b.mask) continue;
      for (const c of third) {
        if ((a.mask | b.mask) & c.mask) continue;
        const total = a.totalCents + b.totalCents + c.totalCents;
        minimum = Math.min(minimum, total);
        if (total > options.budgetYuan * 100) continue;
        const value = score(a.mask | b.mask | c.mask, options.focus);
        const balance = [a, b, c].reduce((sum, day) => sum + day.visits.length ** 2, 0);
        const variety = [a, b, c].filter(
          (day) =>
            day.visits.some((v) => placeAt(byId.get(v.placeId) ?? -1).outdoor) &&
            day.visits.some((v) => !placeAt(byId.get(v.placeId) ?? -1).outdoor),
        ).length;
        const travel = a.legs
          .concat(b.legs, c.legs)
          .reduce((sum, leg) => sum + leg.end - leg.start, 0);
        if (
          !best ||
          value > best.score ||
          (value === best.score &&
            (balance < best.balance ||
              (balance === best.balance &&
                (variety > best.variety ||
                  (variety === best.variety &&
                    (travel < best.travel || (travel === best.travel && total < best.total)))))))
        ) {
          best = { days: [a, b, c], total, score: value, balance, variety, travel };
        }
      }
    }
  if (!best) {
    return Number.isFinite(minimum)
      ? {
          ok: false,
          conflicts: ["预算不足以覆盖每日活动、固定预约、交通和三天餐饮。"],
          minimumBudgetCents: minimum,
        }
      : { ok: false, conflicts: ["固定预约与时间、交通或活动限制冲突。"] };
  }
  return best;
}

function validateOptions(options: TripOptions): void {
  if (
    !["balanced", "culture", "nature"].includes(options.focus) ||
    !SCENARIOS.some((s) => s.value === options.scenario) ||
    !PACES.includes(options.pace) ||
    !Number.isSafeInteger(options.budgetYuan) ||
    options.budgetYuan < 0 ||
    options.budgetYuan > 100000
  ) {
    throw new RangeError("Invalid trip options");
  }
}
function isSolution(value: Solution | TripConflict): value is Solution {
  return "days" in value;
}
function changesFrom(base: DayPlan[], next: DayPlan[]): string[] {
  const positions = (days: DayPlan[]) =>
    new Map(
      days.flatMap((day) =>
        day.visits.map((v) => [v.placeId, { day: day.day, start: v.start }] as const),
      ),
    );
  const before = positions(base);
  const after = positions(next);
  const changes: string[] = [];
  for (const p of PLACES) {
    const a = before.get(p.id);
    const b = after.get(p.id);
    if (a && !b) changes.push(`取消${p.name}`);
    else if (!a && b) changes.push(`新增${p.name}（第${b.day}天）`);
    else if (a && b && (a.day !== b.day || a.start !== b.start)) {
      changes.push(`${p.name}移至第${b.day}天 ${time(b.start)}`);
    }
  }
  return changes;
}
export function time(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
export function yuan(cents: number): string {
  return `¥${(cents / 100).toFixed(2)}`;
}
export function placeName(id: string): string {
  const index = byId.get(id);
  return index === undefined ? id : placeAt(index).name;
}

/** Exhaustively enumerate bounded daily routes, then rank feasible three-day combinations. */
export function planTrip(options: TripOptions): TripResult {
  validateOptions(options);
  const baseline = solve({
    ...DEFAULT_OPTIONS,
    focus: options.scenario === "completedRain" ? DEFAULT_OPTIONS.focus : options.focus,
  });
  if (!isSolution(baseline)) throw new Error("The baseline must be feasible");
  const locked = options.scenario === "completedRain" ? baseline.days[0] : undefined;
  const result = solve(options, locked);
  if (!isSolution(result)) return result;
  const sum = (key: "ticketCents" | "travelCents" | "mealCents") =>
    result.days.reduce((total, day) => total + day[key], 0);
  const mask = result.days.reduce((value, day) => value | day.mask, 0);
  const omitted = PLACES.flatMap((p, i) =>
    mask & (1 << i)
      ? []
      : [
          {
            name: p.name,
            reason: closedIds(options).includes(p.id)
              ? "模拟关闭"
              : "在时间、步行量、预算和兴趣权衡后未选入",
          },
        ],
  );
  const reasons = [
    options.scenario === "rain" || options.scenario === "completedRain"
      ? "避开第二天户外活动"
      : options.scenario === "late"
        ? "适应第一天晚出发"
        : options.scenario === "closure"
          ? "避开关闭的西溪湿地"
          : "",
    options.scenario === "completedRain" ? "保留已完成的第一天" : "",
    options.pace === "relaxed" ? "降低每日活动量和步行上限" : "",
    options.budgetYuan < DEFAULT_OPTIONS.budgetYuan ? "按较低预算筛选" : "",
  ].filter(Boolean);
  return {
    ok: true,
    days: result.days,
    ticketCents: sum("ticketCents"),
    travelCents: sum("travelCents"),
    mealCents: sum("mealCents"),
    totalCents: result.total,
    remainingCents: options.budgetYuan * 100 - result.total,
    omitted,
    changes: changesFrom(baseline.days, result.days),
    rationale: reasons.length
      ? `${reasons.join("，")}，固定预约和休息时间保持有效。`
      : "先满足预约、时间和预算，再按兴趣、每日活动均衡、室内外搭配及交通时间排序。",
  };
}
