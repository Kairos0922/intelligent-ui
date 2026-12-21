/**
 * Minimal type surface for the DSH host packages used by this adapter.
 *
 * DSH supplies these modules at runtime. Keeping the compile-time surface
 * local lets the adapter build without pinning the whole DSH package closure
 * as repository dependencies.
 */
declare module "@deepseek-ai/cordis" {
  export interface Context {
    effect(callback: () => void | (() => void), label?: string): void;
    slots: {
      inject(key: string, callback: () => unknown): void;
      register(options: Record<string, unknown>, component: unknown): () => void;
    };
    tools: {
      register(tool: unknown): () => void;
    };
  }
}

declare module "@deepseek-ai/dsh-tools" {
  export function defineTool(options: unknown): unknown;
}

declare module "react" {
  export function createElement(
    type: unknown,
    props?: unknown,
    ...children: unknown[]
  ): unknown;
  export function useRef<T>(initial: T | null): { current: T | null };
  export function useEffect(
    effect: () => void | (() => void),
    deps?: readonly unknown[],
  ): void;
  export function useMemo<T>(factory: () => T, deps: readonly unknown[]): T;
  export function useState<T>(
    initial: T | (() => T),
  ): [T, (value: T | ((previous: T) => T)) => void];
}

declare module "*.css";
declare module "*?raw" {
  const contents: string;
  export default contents;
}
