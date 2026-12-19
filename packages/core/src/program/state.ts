import { FORBIDDEN_STATE_NAMES } from "./state-names";

/**
 * Small state store for one program surface.
 *
 * Initializers run once per declaration. A host or event update that arrives
 * before its declaration keeps the touched value. Snapshots are shallow copies
 * so expression scopes cannot mutate stored values by reference to the store.
 */
export class ProgramState {
  private readonly values: Record<string, unknown> = Object.create(null);
  private readonly declared = new Set<string>();
  private readonly touched = new Set<string>();

  snapshot(): Record<string, unknown> {
    return { ...this.values };
  }

  set(name: string, value: unknown): unknown {
    this.touched.add(name);
    this.values[name] = value;
    return value;
  }

  /**
   * Mark a declaration as seen. Return true only when its initializer should
   * run now: not declared before, not touched before, and not forbidden.
   */
  claimDeclaration(name: string): boolean {
    if (this.declared.has(name)) return false;
    this.declared.add(name);
    if (this.touched.has(name)) return false;
    if (FORBIDDEN_STATE_NAMES.has(name)) return false;
    return true;
  }

  assignDeclaration(name: string, value: unknown): unknown {
    this.values[name] = value;
    return value;
  }

  isDeclared(name: string): boolean {
    return this.declared.has(name);
  }

  isTouched(name: string): boolean {
    return this.touched.has(name);
  }
}
