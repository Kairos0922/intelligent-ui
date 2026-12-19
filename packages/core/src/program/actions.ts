import {
  findAction,
  validateJsonSchema,
  type ContractIssue,
  type HostCapabilityManifest,
} from "../iui/contracts";
import type { ProgramActionIntent, ProgramRuntimeError } from "./types";

export interface ProgramActionCheckInput {
  name: string;
  args: Record<string, unknown>;
  capabilities?: HostCapabilityManifest | null;
  hasHandler: boolean;
}

export type ProgramActionCheckResult =
  | { ok: true; intent: ProgramActionIntent }
  | { ok: false; diagnostic: ProgramRuntimeError };

/**
 * Check one program action proposal against the host capability manifest.
 * Pure helper shared by the DOM runtime and Node tests.
 */
export function checkProgramAction(input: ProgramActionCheckInput): ProgramActionCheckResult {
  const { name, args, capabilities, hasHandler } = input;
  if (!capabilities) {
    return {
      ok: false,
      diagnostic: {
        code: "action-rejected",
        message: `Action "${name}" was not proposed because no capability manifest is set`,
      },
    };
  }
  if (!hasHandler) {
    return {
      ok: false,
      diagnostic: {
        code: "action-rejected",
        message: `Action "${name}" was not proposed because the host has no action handler`,
      },
    };
  }
  const descriptor = findAction(capabilities, name);
  if (!descriptor) {
    return {
      ok: false,
      diagnostic: {
        code: "action-rejected",
        message: `Action "${name}" is not declared by the host`,
      },
    };
  }
  if (descriptor.risk === "irreversible") {
    return {
      ok: false,
      diagnostic: {
        code: "action-rejected",
        message: `Action "${name}" is irreversible and cannot run from a program`,
      },
    };
  }
  const issues: ContractIssue[] = [];
  validateJsonSchema(descriptor.argsSchema, args, "args", issues);
  if (issues.length > 0) {
    const first = issues[0];
    return {
      ok: false,
      diagnostic: {
        code: "action-rejected",
        message: first
          ? `Action "${name}" has invalid arguments: ${first.message}`
          : `Action "${name}" has invalid arguments`,
      },
    };
  }
  return { ok: true, intent: { name, args: { ...args } } };
}
