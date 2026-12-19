import { componentSpec } from "./components";
import { FORBIDDEN_STATE_NAMES } from "./state-names";
import type {
  ProgramChild,
  ProgramDiagnostic,
  ProgramDocument,
  ProgramElementNode,
} from "./types";

function isWhitespaceOnly(children: ProgramChild[]): boolean {
  for (const child of children) {
    if (child.kind === "text") {
      if (child.value.trim()) return false;
    } else if (child.kind === "interpolation" || child.kind === "element" || child.kind === "markdown") {
      return false;
    }
  }
  return true;
}

function validateChildren(
  children: ProgramChild[],
  path: string,
  diagnostics: ProgramDiagnostic[],
): void {
  children.forEach((child, index) => {
    const childPath = `${path}.${index}`;
    if (child.kind === "element") {
      validateElement(child, childPath, diagnostics);
    }
  });
}

function validateElement(
  node: ProgramElementNode,
  path: string,
  diagnostics: ProgramDiagnostic[],
): void {
  const spec = componentSpec(node.tag);
  if (!spec) {
    diagnostics.push({
      code: "unknown-tag",
      message: `Unknown tag <${node.tag}>`,
      path,
      severity: "warning",
    });
    validateChildren(node.children, path, diagnostics);
    return;
  }
  for (const [name, attr] of Object.entries(node.attrs)) {
    const prop = spec.props[name];
    if (!prop) {
      diagnostics.push({
        code: "unknown-prop",
        message: `Unknown prop "${name}" on <${spec.tag}>`,
        path,
        severity: "warning",
      });
      continue;
    }
    if (prop.type === "event") {
      if (attr.kind !== "expression") {
        diagnostics.push({
          code: "invalid-event",
          message: `Event prop "${name}" on <${spec.tag}> must use an expression`,
          path,
        });
      }
      continue;
    }
    if (attr.kind === "static") {
      if (prop.type === "enum" && prop.values && typeof attr.value === "string") {
        if (!prop.values.includes(attr.value)) {
          diagnostics.push({
            code: "invalid-prop",
            message: `Prop "${name}" on <${spec.tag}> must be one of ${prop.values.join(", ")}`,
            path,
            severity: "warning",
          });
        }
      }
    }
  }
  for (const [name, prop] of Object.entries(spec.props)) {
    if (prop.required && !(name in node.attrs)) {
      diagnostics.push({
        code: "missing-prop",
        message: `Missing required prop "${name}" on <${spec.tag}>`,
        path,
      });
    }
  }
  if (spec.childMode === "none" && !isWhitespaceOnly(node.children)) {
    diagnostics.push({
      code: "invalid-children",
      message: `<${spec.tag}> does not accept children`,
      path,
    });
  }
  if (spec.childMode === "inline" || spec.childMode === "markdown") {
    node.children.forEach((child, index) => {
      if (child.kind === "element") {
        diagnostics.push({
          code: "invalid-children",
          message: `<${spec.tag}> accepts inline text, not <${child.tag}>`,
          path: `${path}.${index}`,
        });
      }
    });
  }
  validateChildren(node.children, path, diagnostics);
}

export function validateDocument(document: ProgramDocument): ProgramDiagnostic[] {
  const diagnostics: ProgramDiagnostic[] = [];
  const seenState = new Set<string>();
  document.state.forEach((declaration, index) => {
    const name = declaration.name;
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) {
      diagnostics.push({
        code: "invalid-prop",
        message: `State name "${name}" must be an identifier`,
        path: `state.${index}`,
      });
    } else if (FORBIDDEN_STATE_NAMES.has(name)) {
      diagnostics.push({
        code: "invalid-prop",
        message: `State name "${name}" is reserved`,
        path: `state.${index}`,
      });
    }
    if (seenState.has(name)) {
      diagnostics.push({
        code: "invalid-prop",
        message: `Duplicate state declaration "${name}"`,
        path: `state.${index}`,
        severity: "warning",
      });
    }
    seenState.add(name);
  });
  validateChildren(document.children, "root", diagnostics);
  return diagnostics;
}
