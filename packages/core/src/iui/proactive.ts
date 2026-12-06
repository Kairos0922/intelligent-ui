/**
 * Scoped proactive triggers (P9-16, mainline item 16).
 *
 * A proactive agent may only raise what the user scoped in advance:
 * named sources, a keyword filter, quiet hours, and a default of
 * report-only (catch and ask; acting needs a grant or a fresh approval).
 * Anything outside the scope is suppressed before it can nag.
 */
export interface ProactiveTrigger {
  id: string;
  scope: {
    sources: string[];
    /** candidate must match at least one substring (case-insensitive) */
    queryAny?: string[];
  };
  quietHours?: { start: string; end: string };
}

export interface ProactiveCandidate {
  id: string;
  source: string;
  subject?: string;
  body?: string;
  at: Date;
  urgency: "low" | "normal" | "high";
}

export type ProactiveDecision = "report" | "defer" | "suppress";

export interface ProactiveEvaluation {
  decision: ProactiveDecision;
  /** report-only is the contract: raising never authorizes acting */
  action: "report_only" | "none";
  reasons: string[];
}

function minutesOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

function parseHHMM(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function inQuietHours(trigger: ProactiveTrigger, at: Date): boolean {
  if (!trigger.quietHours) return false;
  const start = parseHHMM(trigger.quietHours.start);
  const end = parseHHMM(trigger.quietHours.end);
  if (start === null || end === null || start === end) return false;
  const now = minutesOfDay(at);
  return start < end ? now >= start && now < end : now >= start || now < end;
}

export function evaluateProactive(
  trigger: ProactiveTrigger,
  candidate: ProactiveCandidate,
): ProactiveEvaluation {
  if (!trigger.scope.sources.includes(candidate.source)) {
    return { decision: "suppress", action: "none", reasons: ["out_of_scope_source"] };
  }
  const queries = trigger.scope.queryAny ?? [];
  if (queries.length) {
    const haystack = `${candidate.subject ?? ""} ${candidate.body ?? ""}`.toLowerCase();
    if (!queries.some((q) => haystack.includes(q.toLowerCase()))) {
      return { decision: "suppress", action: "none", reasons: ["out_of_scope_query"] };
    }
  }
  if (inQuietHours(trigger, candidate.at) && candidate.urgency !== "high") {
    return { decision: "defer", action: "none", reasons: ["quiet_hours"] };
  }
  return { decision: "report", action: "report_only", reasons: ["in_scope"] };
}
