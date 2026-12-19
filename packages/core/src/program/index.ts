import "./program.css";

export { checkProgramAction } from "./actions";
export type {
  ProgramActionCheckInput,
  ProgramActionCheckResult,
} from "./actions";
export { compileProgram, ProgramCompiler } from "./compile";
export { componentSpec } from "./components";
export {
  evaluateExpression,
  evaluateExpressionSource,
  findMatchingBrace,
  MAX_EXPRESSION_DEPTH,
  MAX_EXPRESSION_LENGTH,
  parseExpression,
  ProgramEvaluationError,
  ProgramExpressionError,
} from "./expression";
export { PROGRAM_PROMPT, PROGRAM_VERSION } from "./prompt";
export { mountProgram, ProgramSurface, type ProgramSurfaceOptions } from "./runtime";
export { safeProgramUrl } from "./safety";
export { ProgramState } from "./state";
export { MAX_PROGRAM_LENGTH, MAX_PROGRAM_NODES, parseProgram } from "./syntax";
export {
  canonicalTagName,
  isKnownTagName,
  isProgramTag,
  PROGRAM_STATE_TAG,
  PROGRAM_TAGS,
  VOID_PROGRAM_TAGS,
  type ProgramTag,
} from "./tags";
export { validateDocument } from "./validate";

export type {
  HElementNode,
  HNode,
  HTextNode,
  ProgramActionIntent,
  ProgramAttr,
  ProgramChild,
  ProgramCompileResult,
  ProgramDiagnostic,
  ProgramDocument,
  ProgramElementNode,
  ProgramEvent,
  ProgramEventHandler,
  ProgramExpressionAttr,
  ProgramInterpolationNode,
  ProgramMarkdownNode,
  ProgramRuntimeError,
  ProgramStateDeclaration,
  ProgramStaticAttr,
  ProgramTextNode,
  ProgramTheme,
} from "./types";

export type { BuildContext, ChildMode, ComponentSpec, PropSpec, PropType } from "./components";
export type { ProgramEvalScope, ProgramExpr } from "./expression";
