import { MAX_EXPRESSION_LENGTH } from "./expression.js";
import { componentSpec } from "./components.js";
import { isValidLocalName, isValidStateName } from "./state-names.js";
import { isExtensionTagName } from "./tags.js";
import {
  SURFACE_IR_VERSION,
  type IRValue,
  type SurfaceDiagnostic,
  type SurfaceIRValidation,
} from "./types.js";
import type { SurfaceExpr as Expr } from "./expression.js";

const MAX_EXPR_DEPTH = 64;
const MAX_JSON_DEPTH = 32;
const MAX_IR_NODES = 4000;
const MAX_IR_DEPTH = 64;
const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const BINARY_OPS = new Set([
  "+",
  "-",
  "*",
  "/",
  "%",
  "==",
  "!=",
  "===",
  "!==",
  "<",
  "<=",
  ">",
  ">=",
  "&&",
  "||",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isJsonValue(value: unknown, depth = 0, seen = new WeakSet<object>()): boolean {
  if (depth > MAX_JSON_DEPTH) return false;
  if (value === null) return true;
  if (typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) {
    if (seen.has(value)) return false;
    seen.add(value);
    for (const item of value) {
      if (!isJsonValue(item, depth + 1, seen)) return false;
    }
    seen.delete(value);
    return true;
  }
  if (isRecord(value)) {
    if (seen.has(value)) return false;
    seen.add(value);
    for (const [key, item] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(key) || !isJsonValue(item, depth + 1, seen)) return false;
    }
    seen.delete(value);
    return true;
  }
  return false;
}

function validateExpr(
  value: unknown,
  path: string,
  diagnostics: SurfaceDiagnostic[],
  depth = 0,
): value is Expr {
  if (depth > MAX_EXPR_DEPTH) {
    diagnostics.push({ code: "invalid-ir", message: "Expression is too deep", path });
    return false;
  }
  if (!isRecord(value) || typeof value.kind !== "string") {
    diagnostics.push({ code: "invalid-ir", message: "Expression node must be an object", path });
    return false;
  }
  const before = diagnostics.length;
  switch (value.kind) {
    case "literal": {
      const literal = value.value;
      if (
        literal !== null &&
        typeof literal !== "string" &&
        typeof literal !== "boolean" &&
        !(typeof literal === "number" && Number.isFinite(literal))
      ) {
        diagnostics.push({
          code: "invalid-ir",
          message: "Expression literal must be a JSON primitive",
          path,
        });
      }
      break;
    }
    case "identifier": {
      if (
        typeof value.name !== "string" ||
        !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(value.name) ||
        FORBIDDEN_KEYS.has(value.name)
      ) {
        diagnostics.push({ code: "invalid-ir", message: "Invalid expression identifier", path });
      }
      break;
    }
    case "array": {
      if (!Array.isArray(value.items)) {
        diagnostics.push({ code: "invalid-ir", message: "Array expression needs items", path });
      } else {
        if (value.items.length > 1000) {
          diagnostics.push({ code: "limit", message: "Array expression is too large", path });
        }
        value.items.forEach((item, index) => {
          validateExpr(item, `${path}.items.${index}`, diagnostics, depth + 1);
        });
      }
      break;
    }
    case "object": {
      if (!Array.isArray(value.entries)) {
        diagnostics.push({ code: "invalid-ir", message: "Object expression needs entries", path });
      } else {
        if (value.entries.length > 1000) {
          diagnostics.push({ code: "limit", message: "Object expression is too large", path });
        }
        value.entries.forEach((entry, index) => {
          if (!isRecord(entry) || typeof entry.key !== "string" || FORBIDDEN_KEYS.has(entry.key)) {
            diagnostics.push({
              code: "invalid-ir",
              message: "Invalid object expression entry",
              path: `${path}.entries.${index}`,
            });
            return;
          }
          validateExpr(entry.value, `${path}.entries.${index}.value`, diagnostics, depth + 1);
        });
      }
      break;
    }
    case "template": {
      if (!Array.isArray(value.parts)) {
        diagnostics.push({ code: "invalid-ir", message: "Template expression needs parts", path });
      } else {
        value.parts.forEach((part, index) => {
          if (typeof part === "string") return;
          validateExpr(part, `${path}.parts.${index}`, diagnostics, depth + 1);
        });
      }
      break;
    }
    case "unary": {
      if (value.op !== "!" && value.op !== "-" && value.op !== "+") {
        diagnostics.push({ code: "invalid-ir", message: "Invalid unary operator", path });
      }
      validateExpr(value.arg, `${path}.arg`, diagnostics, depth + 1);
      break;
    }
    case "binary": {
      if (typeof value.op !== "string" || !BINARY_OPS.has(value.op)) {
        diagnostics.push({ code: "invalid-ir", message: "Invalid binary operator", path });
      }
      validateExpr(value.left, `${path}.left`, diagnostics, depth + 1);
      validateExpr(value.right, `${path}.right`, diagnostics, depth + 1);
      break;
    }
    case "conditional": {
      validateExpr(value.test, `${path}.test`, diagnostics, depth + 1);
      validateExpr(value.consequent, `${path}.consequent`, diagnostics, depth + 1);
      validateExpr(value.alternate, `${path}.alternate`, diagnostics, depth + 1);
      break;
    }
    case "member": {
      if (typeof value.computed !== "boolean" || typeof value.optional !== "boolean") {
        diagnostics.push({ code: "invalid-ir", message: "Invalid member expression", path });
      }
      validateExpr(value.object, `${path}.object`, diagnostics, depth + 1);
      validateExpr(value.property, `${path}.property`, diagnostics, depth + 1);
      break;
    }
    case "call": {
      validateExpr(value.callee, `${path}.callee`, diagnostics, depth + 1);
      if (!Array.isArray(value.args)) {
        diagnostics.push({ code: "invalid-ir", message: "Call expression needs args", path });
      } else {
        if (value.args.length > 256) {
          diagnostics.push({
            code: "limit",
            message: "Call expression has too many arguments",
            path,
          });
        }
        value.args.forEach((arg, index) => {
          validateExpr(arg, `${path}.args.${index}`, diagnostics, depth + 1);
        });
      }
      break;
    }
    default:
      diagnostics.push({
        code: "invalid-ir",
        message: `Unknown expression kind "${String(value.kind)}"`,
        path,
      });
  }
  return diagnostics.length === before;
}

function validateIRValue(
  value: unknown,
  path: string,
  diagnostics: SurfaceDiagnostic[],
): value is IRValue {
  if (!isRecord(value) || (value.kind !== "static" && value.kind !== "expr")) {
    diagnostics.push({ code: "invalid-ir", message: "IR value must be static or expr", path });
    return false;
  }
  if (value.kind === "static") {
    if (!isJsonValue(value.value)) {
      diagnostics.push({ code: "invalid-ir", message: "Static IR value must be JSON data", path });
      return false;
    }
    return true;
  }
  if (typeof value.source !== "string") {
    diagnostics.push({ code: "invalid-ir", message: "Expression source must be a string", path });
    return false;
  }
  if (value.source.length > MAX_EXPRESSION_LENGTH) {
    diagnostics.push({ code: "limit", message: "Expression source is too long", path });
  }
  return validateExpr(value.expr, `${path}.expr`, diagnostics);
}

function validateSegments(value: unknown, path: string, diagnostics: SurfaceDiagnostic[]): void {
  if (!Array.isArray(value)) {
    diagnostics.push({ code: "invalid-ir", message: "Segments must be an array", path });
    return;
  }
  value.forEach((segment, index) => {
    const segPath = `${path}.${index}`;
    if (!isRecord(segment)) {
      diagnostics.push({ code: "invalid-ir", message: "Invalid segment", path: segPath });
      return;
    }
    if (segment.kind === "text") {
      if (typeof segment.value !== "string") {
        diagnostics.push({
          code: "invalid-ir",
          message: "Text segment must be a string",
          path: segPath,
        });
      }
    } else if (segment.kind === "expr") {
      if (typeof segment.source !== "string") {
        diagnostics.push({
          code: "invalid-ir",
          message: "Expression segment needs source",
          path: segPath,
        });
      } else if (segment.source.length > MAX_EXPRESSION_LENGTH) {
        diagnostics.push({
          code: "limit",
          message: "Expression source is too long",
          path: segPath,
        });
      }
      validateExpr(segment.expr, `${segPath}.expr`, diagnostics);
    } else {
      diagnostics.push({ code: "invalid-ir", message: "Unknown segment kind", path: segPath });
    }
  });
}

function validateBindings(value: unknown, path: string, diagnostics: SurfaceDiagnostic[]): void {
  if (!isRecord(value)) {
    diagnostics.push({ code: "invalid-ir", message: "Events must be an object", path });
    return;
  }
  for (const [name, binding] of Object.entries(value)) {
    if (
      !/^on[A-Z][A-Za-z0-9]*$/.test(name) ||
      !isRecord(binding) ||
      typeof binding.source !== "string"
    ) {
      diagnostics.push({ code: "invalid-ir", message: `Invalid event binding "${name}"`, path });
      continue;
    }
    if (binding.source.length > MAX_EXPRESSION_LENGTH) {
      diagnostics.push({
        code: "limit",
        message: "Event source is too long",
        path: `${path}.${name}`,
      });
    }
    validateExpr(binding.expr, `${path}.${name}.expr`, diagnostics);
  }
}

function validateIRValueMap(value: unknown, path: string, diagnostics: SurfaceDiagnostic[]): void {
  if (!isRecord(value)) {
    diagnostics.push({ code: "invalid-ir", message: "Props must be an object", path });
    return;
  }
  for (const [name, item] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(name) || !/^[A-Za-z_$][A-Za-z0-9_$-]*$/.test(name)) {
      diagnostics.push({ code: "invalid-ir", message: `Invalid prop "${name}"`, path });
      continue;
    }
    validateIRValue(item, `${path}.${name}`, diagnostics);
  }
}

function validateNodes(
  value: unknown,
  path: string,
  diagnostics: SurfaceDiagnostic[],
  ancestors: Set<object>,
  state: { count: number },
  depth: number,
): void {
  if (depth > MAX_IR_DEPTH) {
    diagnostics.push({ code: "invalid-ir", message: "IR tree is too deep", path });
    return;
  }
  if (!Array.isArray(value)) {
    diagnostics.push({ code: "invalid-ir", message: "Children must be an array", path });
    return;
  }
  value.forEach((node, index) => {
    validateNode(node, `${path}.${index}`, diagnostics, ancestors, state, depth + 1);
  });
}

function validateNode(
  node: unknown,
  path: string,
  diagnostics: SurfaceDiagnostic[],
  ancestors: Set<object>,
  state: { count: number },
  depth: number,
): void {
  if (!isRecord(node) || typeof node.kind !== "string") {
    diagnostics.push({ code: "invalid-ir", message: "IR node must be an object", path });
    return;
  }
  if (ancestors.has(node)) {
    diagnostics.push({ code: "invalid-ir", message: "IR node has a cycle", path });
    return;
  }
  state.count += 1;
  if (state.count > MAX_IR_NODES) {
    diagnostics.push({ code: "limit", message: `IR exceeds ${MAX_IR_NODES} nodes`, path });
    return;
  }
  ancestors.add(node);
  try {
    switch (node.kind) {
      case "markdown":
      case "text":
        validateSegments(node.segments, `${path}.segments`, diagnostics);
        break;
      case "element": {
        if (typeof node.tag !== "string") {
          diagnostics.push({ code: "invalid-ir", message: "Element tag must be a string", path });
          break;
        }
        const spec = componentSpec(node.tag);
        if (!spec) {
          diagnostics.push({
            code: "invalid-ir",
            message: `Unknown core tag "${node.tag}"`,
            path,
          });
          break;
        }
        validateIRValueMap(node.props, `${path}.props`, diagnostics);
        validateBindings(node.events, `${path}.events`, diagnostics);
        if (isRecord(node.props)) {
          for (const name of Object.keys(node.props)) {
            if (!Object.hasOwn(spec.props, name)) {
              diagnostics.push({
                code: "invalid-ir",
                message: `Unknown prop "${name}" on <${spec.tag}>`,
                path: `${path}.props.${name}`,
              });
            }
          }
          for (const [name, prop] of Object.entries(spec.props)) {
            if (prop.required && !Object.hasOwn(node.props, name)) {
              diagnostics.push({
                code: "invalid-ir",
                message: `Missing required prop "${name}" on <${spec.tag}>`,
                path: `${path}.props`,
              });
            }
          }
        }
        if (isRecord(node.events)) {
          for (const name of Object.keys(node.events)) {
            if (!Object.hasOwn(spec.props, name) || spec.props[name]?.type !== "event") {
              diagnostics.push({
                code: "invalid-ir",
                message: `Unknown event "${name}" on <${spec.tag}>`,
                path: `${path}.events.${name}`,
              });
            }
          }
        }
        if (node.fallback !== undefined) {
          validateIRValue(node.fallback, `${path}.fallback`, diagnostics);
        }
        if (spec.childMode === "blocks") {
          validateNodes(
            node.children,
            `${path}.children`,
            diagnostics,
            ancestors,
            state,
            depth + 1,
          );
        } else {
          if (!Array.isArray(node.children)) {
            diagnostics.push({ code: "invalid-ir", message: "Children must be an array", path });
          } else {
            for (const child of node.children) {
              if (!isRecord(child) || child.kind !== "text") {
                diagnostics.push({
                  code: "invalid-ir",
                  message: `Children of <${spec.tag}> must be text nodes`,
                  path: `${path}.children`,
                });
              } else {
                validateSegments(child.segments, `${path}.children.segments`, diagnostics);
              }
            }
          }
        }
        break;
      }
      case "show": {
        validateIRValue(node.when, `${path}.when`, diagnostics);
        if (node.fallback !== undefined) {
          validateIRValue(node.fallback, `${path}.fallback`, diagnostics);
        }
        validateNodes(node.children, `${path}.children`, diagnostics, ancestors, state, depth + 1);
        break;
      }
      case "each": {
        validateIRValue(node.items, `${path}.items`, diagnostics);
        if (typeof node.as !== "string" || !isValidLocalName(node.as)) {
          diagnostics.push({ code: "invalid-ir", message: "Each item name is invalid", path });
        }
        if (node.key !== undefined) validateIRValue(node.key, `${path}.key`, diagnostics);
        if (node.fallback !== undefined) {
          validateIRValue(node.fallback, `${path}.fallback`, diagnostics);
        }
        validateNodes(node.children, `${path}.children`, diagnostics, ancestors, state, depth + 1);
        break;
      }
      case "sandbox": {
        validateIRValue(node.html, `${path}.html`, diagnostics);
        validateIRValue(node.title, `${path}.title`, diagnostics);
        if (node.profile !== "visual" && node.profile !== "interactive") {
          diagnostics.push({ code: "invalid-ir", message: "Invalid sandbox profile", path });
        }
        if (
          node.height !== undefined &&
          (!isFiniteNumber(node.height) || node.height < 120 || node.height > 640)
        ) {
          diagnostics.push({ code: "invalid-ir", message: "Invalid sandbox height", path });
        }
        if (node.fallback !== undefined) {
          validateIRValue(node.fallback, `${path}.fallback`, diagnostics);
        }
        break;
      }
      case "extension": {
        if (
          typeof node.name !== "string" ||
          node.name.length > 64 ||
          !isExtensionTagName(node.name)
        ) {
          diagnostics.push({ code: "invalid-ir", message: "Invalid extension name", path });
          break;
        }
        validateIRValueMap(node.props, `${path}.props`, diagnostics);
        validateBindings(node.events, `${path}.events`, diagnostics);
        if (node.fallback !== undefined) {
          validateIRValue(node.fallback, `${path}.fallback`, diagnostics);
        }
        validateNodes(node.children, `${path}.children`, diagnostics, ancestors, state, depth + 1);
        break;
      }
      default:
        diagnostics.push({
          code: "invalid-ir",
          message: `Unknown IR node kind "${node.kind}"`,
          path,
        });
    }
  } finally {
    ancestors.delete(node);
  }
}

/** Validate untrusted or serialized Surface IR before a runtime accepts it. */
export function validateSurfaceIR(value: unknown): SurfaceIRValidation {
  const diagnostics: SurfaceDiagnostic[] = [];
  if (!isRecord(value)) {
    return {
      ok: false,
      diagnostics: [{ code: "invalid-ir", message: "Surface IR must be an object" }],
    };
  }
  if (value.kind !== "surface-ir") {
    diagnostics.push({ code: "invalid-ir", message: "Surface IR kind must be surface-ir" });
  }
  if (value.version !== SURFACE_IR_VERSION) {
    diagnostics.push({
      code: "unsupported-version",
      message: `Unsupported Surface IR version "${String(value.version)}"`,
    });
  }
  const stateList = value.state;
  const seenState = new Set<string>();
  if (!Array.isArray(stateList)) {
    diagnostics.push({
      code: "invalid-ir",
      message: "Surface IR state must be an array",
      path: "state",
    });
  } else {
    stateList.forEach((declaration, index) => {
      const path = `state.${index}`;
      if (!isRecord(declaration)) {
        diagnostics.push({ code: "invalid-ir", message: "Invalid state declaration", path });
        return;
      }
      if (typeof declaration.name !== "string" || !isValidStateName(declaration.name)) {
        diagnostics.push({ code: "invalid-ir", message: "Invalid state name", path });
      } else if (seenState.has(declaration.name)) {
        diagnostics.push({ code: "invalid-ir", message: "Duplicate state declaration", path });
      } else {
        seenState.add(declaration.name);
      }
      if (typeof declaration.source !== "string") {
        diagnostics.push({ code: "invalid-ir", message: "State needs initializer source", path });
      } else if (declaration.source.length > MAX_EXPRESSION_LENGTH) {
        diagnostics.push({ code: "limit", message: "State initializer source is too long", path });
      }
      validateExpr(declaration.expr, `${path}.expr`, diagnostics);
    });
  }
  validateNodes(value.nodes, "root", diagnostics, new Set(), { count: 0 }, 0);
  const ok = !diagnostics.some((diagnostic) => (diagnostic.severity ?? "error") === "error");
  return {
    ok,
    diagnostics,
  };
}
