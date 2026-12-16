import type {
  AnswerOp,
  ContractIssue,
  HostCapabilityManifest,
  ProposedAction,
  ProvenanceRecord,
  ProvenanceSummary,
  RiskLevel,
  Units,
} from "../iui/contracts";
import {
  ANSWER_SCHEMA_VERSION,
  findAction,
  validateJsonSchema,
} from "../iui/contracts";
import { COMP, DONE, MD, P, type Op } from "../iui/protocol";

/** One existing catalog block used as the proof in a landing answer. */
export interface ClaimProofActionProof {
  type: string;
  props?: Record<string, unknown>;
  id?: string;
}

/** One host-declared action shown after the claim and proof. */
export interface ClaimProofActionProposal {
  name: string;
  /** Visible button label. Falls back to the manifest description. */
  label?: string;
  id?: string;
  args?: Record<string, unknown>;
  riskHint?: RiskLevel;
}

export interface ClaimProofActionInput {
  /** Markdown claim. It may start with a heading. */
  claim: string;
  /** Optional heading level for the claim, for example 2 for a landing page. */
  claimLevel?: 2 | 3 | 4;
  /** One existing catalog block that supports the claim. */
  proof: ClaimProofActionProof;
  /** Optional markdown that explains the proof. */
  explanation?: string;
  /** Optional markdown shown with the provenance slot. */
  provenanceNote?: string;
  /**
   * Optional host action. The action renders only when `capabilities`
   * declares it, its arguments pass the descriptor schema, and its risk is
   * read or reversible.
   */
  action?: ClaimProofActionProposal;
  capabilities?: HostCapabilityManifest;
  answerId?: string;
  locale: string;
  timeZone: string;
  currency?: string;
  units?: Units;
  /** Host-owned provenance. The helper passes it through unchanged. */
  provenance?: ProvenanceSummary;
  fieldProvenance?: ProvenanceRecord[];
  assumptions?: string[];
  /** Prefix for generated ids. Defaults to `landing`. */
  idPrefix?: string;
}

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const PREFIX_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/;
const RISK_HINTS = new Set<RiskLevel>(["read", "reversible", "irreversible"]);

function requiredText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(`[iui] ${field} is required`);
  }
  return value.trim();
}

function optionalText(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    throw new TypeError(`[iui] ${field} must be a string`);
  }
  const text = value.trim();
  return text || undefined;
}

function makeId(value: string | undefined, fallback: string, field: string): string {
  const id = value?.trim() || fallback;
  if (!ID_RE.test(id)) {
    throw new TypeError(`[iui] ${field} must be 1 to 64 letters, digits, underscores or hyphens`);
  }
  return id;
}

function makeAction(
  input: ClaimProofActionProposal | undefined,
  capabilities: HostCapabilityManifest | undefined,
  fallbackId: string,
): ProposedAction | null {
  if (!input) return null;
  if (!capabilities) {
    throw new TypeError("[iui] action requires the host capabilities manifest");
  }
  const name = requiredText(input.name, "action.name");
  const descriptor = findAction(capabilities, name);
  if (!descriptor) {
    throw new TypeError(`[iui] action "${name}" is not declared by the host manifest`);
  }
  if (descriptor.risk === "irreversible") {
    throw new TypeError(`[iui] action "${name}" is irreversible and is not open`);
  }
  if (
    input.args !== undefined &&
    (typeof input.args !== "object" || input.args === null || Array.isArray(input.args))
  ) {
    throw new TypeError("[iui] action.args must be an object");
  }
  if (input.riskHint !== undefined && !RISK_HINTS.has(input.riskHint)) {
    throw new TypeError("[iui] action.riskHint must be read, reversible or irreversible");
  }
  const issues: ContractIssue[] = [];
  validateJsonSchema(descriptor.argsSchema, input.args ?? {}, "action.args", issues);
  if (issues.length) {
    throw new TypeError(
      `[iui] action arguments are invalid: ${issues.map((issue) => issue.message).join(", ")}`,
    );
  }
  const confirmHint = optionalText(input.label, "action.label");
  return {
    id: makeId(input.id, fallbackId, "action.id"),
    name,
    ...(input.args ? { args: input.args } : {}),
    ...(confirmHint ? { confirmHint } : {}),
    ...(input.riskHint ? { riskHint: input.riskHint } : {}),
  };
}

/**
 * Compose a claim, one proof block and at most one host action into a complete
 * IUI-1 answer.
 *
 * The helper uses existing blocks. It never invents an action or a trust
 * decision. The returned list starts with the answer envelope, places the
 * claim first, the proof second, optional explanation and provenance after
 * the proof, and ends with `done`. The compiler renders the action after the
 * proof, or in the footer of a trailing form.
 */
export function composeClaimProofAction(input: ClaimProofActionInput): Op[] {
  const claim = requiredText(input.claim, "claim");
  const proofType = requiredText(input.proof?.type, "proof.type");
  if (
    input.proof.props !== undefined &&
    (typeof input.proof.props !== "object" ||
      input.proof.props === null ||
      Array.isArray(input.proof.props))
  ) {
    throw new TypeError("[iui] proof.props must be an object");
  }
  const locale = requiredText(input.locale, "locale");
  const timeZone = requiredText(input.timeZone, "timeZone");
  const answerId = optionalText(input.answerId, "answerId");
  const explanation = optionalText(input.explanation, "explanation");
  const provenanceNote = optionalText(input.provenanceNote, "provenanceNote");
  const currency = optionalText(input.currency, "currency")?.toUpperCase();
  if (currency && !/^[A-Z]{3}$/.test(currency)) {
    throw new TypeError("[iui] currency must be a three-letter ISO 4217 code");
  }
  if (input.units !== undefined && input.units !== "metric" && input.units !== "imperial") {
    throw new TypeError("[iui] units must be metric or imperial");
  }
  if (
    input.claimLevel !== undefined &&
    input.claimLevel !== 2 &&
    input.claimLevel !== 3 &&
    input.claimLevel !== 4
  ) {
    throw new TypeError("[iui] claimLevel must be 2, 3 or 4");
  }
  const prefix = input.idPrefix?.trim() || "landing";
  if (!PREFIX_RE.test(prefix)) {
    throw new TypeError("[iui] idPrefix must be 1 to 48 letters, digits, underscores or hyphens");
  }

  const claimId = makeId(undefined, `${prefix}-claim`, "claim id");
  const proofId = makeId(input.proof.id, `${prefix}-proof`, "proof.id");
  const action = makeAction(input.action, input.capabilities, `${prefix}-action`);
  const explanationId = explanation
    ? makeId(undefined, `${prefix}-explanation`, "explanation id")
    : undefined;
  const provenanceId = provenanceNote
    ? makeId(undefined, `${prefix}-provenance`, "provenance id")
    : undefined;

  const used = new Set<string>();
  for (const [field, id] of [
    ["claim", claimId],
    ["proof", proofId],
    ["action", action?.id],
    ["explanation", explanationId],
    ["provenance", provenanceId],
  ] as const) {
    if (!id) continue;
    if (used.has(id)) {
      throw new TypeError(`[iui] duplicate ${field} id "${id}"`);
    }
    used.add(id);
  }

  const slots: AnswerOp["slots"] = {
    conclusion: { kind: "op", id: claimId },
    primaryArtifact: { kind: "comp", id: proofId },
  };
  if (explanationId) slots.explanation = [{ kind: "op", id: explanationId }];
  if (provenanceId) slots.provenance = [{ kind: "op", id: provenanceId }];
  if (action) slots.primaryAction = { kind: "action", id: action.id };

  const envelope: AnswerOp = {
    t: "answer",
    schemaVersion: ANSWER_SCHEMA_VERSION,
    ...(answerId ? { answerId } : {}),
    locale,
    timeZone,
    ...(currency ? { currency } : {}),
    ...(input.units ? { units: input.units } : {}),
    slots,
    ...(action ? { actions: [action] } : {}),
    ...(input.provenance ? { provenance: input.provenance } : {}),
    ...(input.fieldProvenance ? { fieldProvenance: input.fieldProvenance } : {}),
    ...(input.assumptions?.length ? { assumptions: input.assumptions } : {}),
  };

  const claimOps: Op[] = input.claimLevel
    ? [P(input.claimLevel, claimId), MD(claim)]
    : [MD(claim, claimId)];
  const ops: Op[] = [
    envelope,
    ...claimOps,
    COMP(proofId, proofType, input.proof.props ?? {}),
  ];
  if (explanation && explanationId) ops.push(MD(explanation, explanationId));
  if (provenanceNote && provenanceId) ops.push(MD(provenanceNote, provenanceId));
  ops.push(DONE);
  return ops;
}
