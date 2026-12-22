import { isValidStateName } from "./state-names.js";
import type { IRStateDeclaration } from "./types.js";

export interface StateInitError {
  name: string;
  error: unknown;
}

/**
 * State store for one mounted surface.
 *
 * Rules:
 * - A declaration initializer runs once when its name first becomes active.
 * - Host-provided initialState is consumed instead of the initializer.
 * - Values survive IR revisions while the declaration remains present.
 * - Removing a declaration removes its value; re-adding runs the initializer.
 * - Only declared, non-reserved names can be written by events.
 */
export class SurfaceState {
  private readonly values = new Map<string, unknown>();
  private readonly declared = new Set<string>();
  private readonly presets = new Map<string, unknown>();

  constructor(initialState: Record<string, unknown> = {}) {
    for (const [name, value] of Object.entries(initialState)) {
      if (isValidStateName(name)) this.presets.set(name, value);
    }
  }

  snapshot(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const name of this.declared) out[name] = this.values.get(name);
    return out;
  }

  has(name: string): boolean {
    return this.declared.has(name);
  }

  get(name: string): unknown {
    return this.values.get(name);
  }

  isDeclared(name: string): boolean {
    return this.declared.has(name);
  }

  isPreset(name: string): boolean {
    return this.presets.has(name);
  }

  /** Remove all state values, declarations and presets. */
  clear(): void {
    this.values.clear();
    this.declared.clear();
    this.presets.clear();
  }

  set(name: string, value: unknown): boolean {
    if (!isValidStateName(name) || !this.declared.has(name)) return false;
    this.values.set(name, value);
    return true;
  }

  sync(
    declarations: readonly IRStateDeclaration[],
    evaluate: (declaration: IRStateDeclaration) => unknown,
  ): StateInitError[] {
    const errors: StateInitError[] = [];
    const wanted = new Set<string>();
    for (const declaration of declarations) {
      if (isValidStateName(declaration.name)) wanted.add(declaration.name);
    }
    for (const name of [...this.declared]) {
      if (!wanted.has(name)) {
        this.declared.delete(name);
        this.values.delete(name);
      }
    }
    for (const declaration of declarations) {
      const { name } = declaration;
      if (!isValidStateName(name) || this.declared.has(name)) continue;
      this.declared.add(name);
      if (this.presets.has(name)) {
        this.values.set(name, this.presets.get(name));
        this.presets.delete(name);
        continue;
      }
      try {
        this.values.set(name, evaluate(declaration));
      } catch (error) {
        this.values.set(name, undefined);
        errors.push({ name, error });
      }
    }
    return errors;
  }
}
