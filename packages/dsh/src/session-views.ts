/**
 * One visible card per session.
 *
 * DSH 0.3 mounts overlapping tool views while a turn streams or retries. A
 * freshly mounted duplicate can finish first and unmount moments later. The
 * registry keeps every host alive and recalculates visibility from the DOM, so
 * removing a transient view restores the surviving card instead of leaving a
 * hidden, empty mount behind.
 */
export interface SessionViewRoot {
  readonly isConnected: boolean;
  readonly style: { display: string };
  compareDocumentPosition(other: this): number;
}

export interface SessionViewRegistry<Root extends SessionViewRoot> {
  mount(sessionId: string, root: Root): void;
  unmount(sessionId: string, root: Root): void;
}

const DOCUMENT_POSITION_PRECEDING = 2;
const DOCUMENT_POSITION_FOLLOWING = 4;

function compareDomOrder<Root extends SessionViewRoot>(left: Root, right: Root): number {
  const position = left.compareDocumentPosition(right);
  if (position & DOCUMENT_POSITION_FOLLOWING) return -1;
  if (position & DOCUMENT_POSITION_PRECEDING) return 1;
  return 0;
}

export function createSessionViewRegistry<Root extends SessionViewRoot>(): SessionViewRegistry<Root> {
  const mounted = new Map<string, Set<Root>>();

  function sync(sessionId: string): void {
    const views = mounted.get(sessionId);
    if (!views) return;
    const connected = [...views].filter((view) => view.isConnected);
    if (connected.length === 0) return;
    connected.sort(compareDomOrder);
    const latest = connected[connected.length - 1];
    for (const view of connected) {
      view.style.display = view === latest ? "" : "none";
    }
  }

  return {
    mount(sessionId, root) {
      let views = mounted.get(sessionId);
      if (!views) {
        views = new Set();
        mounted.set(sessionId, views);
      }
      views.add(root);
      sync(sessionId);
    },
    unmount(sessionId, root) {
      const views = mounted.get(sessionId);
      if (!views) return;
      views.delete(root);
      if (views.size === 0) {
        mounted.delete(sessionId);
        return;
      }
      sync(sessionId);
    },
  };
}
