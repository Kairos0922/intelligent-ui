import type { AuditEvent } from "./contracts";

/**
 * Scoped standing grants (P9-15, mainline item 15).
 *
 * The user answers four scopes when asked to approve (wording from the
 * 2026-12-06 decision: like phone app permissions, risks stated plainly,
 * the user decides):
 *  - once:    this one action only, consumed on use
 *  - task:    this task only (same taskId), until it ends
 *  - pattern: this kind of action (pattern), optionally capped by amount
 *  - always:  this kind of action without a cap, until revoked/expired
 *
 * Hard rules (anti-laundering): a grant can only be created from a user
 * decision or a host setting, never from model output or agent memory.
 * Every grant carries the evidence it came from (the user's own words or
 * the setting id) so execution can re-anchor to the original request.
 */
export type GrantScope = "once" | "task" | "pattern" | "always";
export type GrantSource = "user" | "host_setting";

export interface ScopeGrant {
  id: string;
  scope: GrantScope;
  /** action name, or prefix pattern ending in ":*" */
  pattern: string;
  taskId?: string;
  maxAmount?: number;
  currency?: string;
  source: GrantSource;
  /** what the user actually said or the setting id; never model prose */
  evidenceRef: string;
  grantedAt: string;
  expiresAt?: string;
  revokedAt?: string;
  usedOnceAt?: string;
}

export interface GrantQuery {
  actionName: string;
  taskId?: string;
  amount?: number;
  currency?: string;
  at?: Date;
}

export interface ScopeGrantStore {
  save(grant: ScopeGrant): void;
  get(id: string): ScopeGrant | undefined;
  list(): ScopeGrant[];
  revoke(id: string, at?: Date): boolean;
  consumeOnce(id: string, at?: Date): boolean;
  serialize(): string;
  load(json: string): void;
}

let grantSeq = 0;

export function createGrant(
  draft: Omit<ScopeGrant, "id" | "grantedAt"> & { id?: string; grantedAt?: string },
): ScopeGrant {
  if (draft.source !== "user" && draft.source !== "host_setting") {
    throw new Error(
      `grant source must be user or host_setting, got ${String(draft.source)}; model output cannot create grants`,
    );
  }
  if (!draft.pattern || typeof draft.pattern !== "string") {
    throw new Error("grant pattern is required");
  }
  if (!draft.evidenceRef || typeof draft.evidenceRef !== "string") {
    throw new Error("grant evidenceRef is required (the user's own words or setting id)");
  }
  if (draft.scope === "task" && !draft.taskId) {
    throw new Error("task-scoped grant requires taskId");
  }
  return {
    ...draft,
    id: draft.id ?? `grant_${++grantSeq}`,
    grantedAt: draft.grantedAt ?? new Date().toISOString(),
  };
}

function patternMatches(pattern: string, actionName: string): boolean {
  if (pattern.endsWith(":*")) return actionName.startsWith(pattern.slice(0, -1));
  return pattern === actionName;
}

export function grantCovers(grant: ScopeGrant, query: GrantQuery): boolean {
  if (grant.revokedAt) return false;
  const at = query.at ?? new Date();
  if (grant.expiresAt && Date.parse(grant.expiresAt) <= at.getTime()) return false;
  if (grant.scope === "once" && grant.usedOnceAt) return false;
  if (!patternMatches(grant.pattern, query.actionName)) return false;
  if (grant.scope === "task" && grant.taskId !== query.taskId) return false;
  if (grant.maxAmount !== undefined) {
    if (query.amount === undefined) return false;
    if (grant.currency && query.currency && grant.currency !== query.currency) return false;
    if (query.amount > grant.maxAmount) return false;
  }
  return true;
}

export function findCoveringGrant(
  store: ScopeGrantStore | undefined | null,
  query: GrantQuery,
): ScopeGrant | undefined {
  if (!store) return undefined;
  return store.list().find((grant) => grantCovers(grant, query));
}

/** Human risk text per scope, shown beside the four choices. */
export function describeGrantScope(scope: GrantScope, opts: { pattern: string; maxAmount?: number; currency?: string }): string {
  const limit =
    opts.maxAmount !== undefined
      ? ` up to ${opts.maxAmount}${opts.currency ? ` ${opts.currency}` : ""}`
      : "";
  switch (scope) {
    case "once":
      return `Only this one "${opts.pattern}" action. You will be asked again next time.`;
    case "task":
      return `"${opts.pattern}" actions for this task only, until the task ends.`;
    case "pattern":
      return `Every "${opts.pattern}" action${limit} runs without asking. Anything over the limit asks again.`;
    case "always":
      return `Every "${opts.pattern}" action${limit} runs without asking, until you revoke this. Highest risk.`;
  }
}

export function createMemoryGrantStore(initial: ScopeGrant[] = []): ScopeGrantStore {
  const grants = new Map<string, ScopeGrant>();
  for (const grant of initial) grants.set(grant.id, { ...grant });
  return {
    save(grant) {
      grants.set(grant.id, { ...grant });
    },
    get(id) {
      const found = grants.get(id);
      return found ? { ...found } : undefined;
    },
    list() {
      return [...grants.values()].map((g) => ({ ...g }));
    },
    revoke(id, at = new Date()) {
      const found = grants.get(id);
      if (!found || found.revokedAt) return false;
      found.revokedAt = at.toISOString();
      return true;
    },
    consumeOnce(id, at = new Date()) {
      const found = grants.get(id);
      if (!found || found.scope !== "once" || found.usedOnceAt) return false;
      found.usedOnceAt = at.toISOString();
      return true;
    },
    serialize() {
      return JSON.stringify([...grants.values()]);
    },
    load(json) {
      const parsed = JSON.parse(json) as ScopeGrant[];
      grants.clear();
      for (const grant of parsed) grants.set(grant.id, { ...grant });
    },
  };
}

export interface ReceiptEntry {
  operationId: string;
  action: string;
  at: string;
  result: "succeeded" | "failed" | "cancelled" | "unknown";
  /** how the action was authorized: asked now, standing grant, or policy */
  source: "grant" | "asked" | "policy";
}

/** Build the user-facing receipt from the audit chain (P9-15). */
export function buildReceipt(events: AuditEvent[]): ReceiptEntry[] {
  const grantOperations = new Set(
    events
      .filter((e) => e.operationId && e.policyVersion?.startsWith("grant"))
      .map((e) => e.operationId as string),
  );
  const byOperation = new Map<string, ReceiptEntry>();
  for (const event of events) {
    if (!event.operationId || !event.action || !event.result) continue;
    const source: ReceiptEntry["source"] = grantOperations.has(event.operationId)
      ? "grant"
      : event.actor?.kind === "user"
        ? "asked"
        : "policy";
    byOperation.set(event.operationId, {
      operationId: event.operationId,
      action: event.action,
      at: event.at,
      result: event.result,
      source,
    });
  }
  return [...byOperation.values()].sort((a, b) => a.at.localeCompare(b.at));
}
