import { parseProgram } from "./syntax";
import type { ProgramCompileResult } from "./types";
import { validateDocument } from "./validate";

export function compileProgram(
  source: string,
  options: { final?: boolean } = {},
): ProgramCompileResult {
  const parsed = parseProgram(source, options);
  const validation = validateDocument(parsed.document);
  return {
    document: parsed.document,
    pending: parsed.pending,
    diagnostics: [...parsed.diagnostics, ...validation],
  };
}

export class ProgramCompiler {
  private buffer = "";

  push(chunk: string): ProgramCompileResult {
    this.buffer += chunk;
    return compileProgram(this.buffer, { final: false });
  }

  finish(): ProgramCompileResult {
    return compileProgram(this.buffer, { final: true });
  }

  reset(source = ""): void {
    this.buffer = source;
  }
}
