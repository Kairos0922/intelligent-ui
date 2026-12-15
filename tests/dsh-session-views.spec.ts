import { expect, test } from "@playwright/test";
import {
  createSessionViewRegistry,
  type SessionViewRoot,
} from "../packages/dsh/src/session-views.js";

function fakeNode(order: number): SessionViewRoot & { isConnected: boolean } {
  return {
    order,
    isConnected: true,
    style: { display: "" },
    compareDocumentPosition(other: unknown): number {
      const otherOrder = (other as { order: number }).order;
      if (order < otherOrder) return 4;
      if (order > otherOrder) return 2;
      return 0;
    },
  } as SessionViewRoot & { isConnected: boolean; order: number };
}

test("session view registry restores a hidden card when a transient duplicate unmounts", () => {
  const registry = createSessionViewRegistry<SessionViewRoot>();
  const survivor = fakeNode(1);
  const transient = fakeNode(2);

  registry.mount("session-a", survivor);
  registry.mount("session-a", transient);
  expect(survivor.style.display).toBe("none");
  expect(transient.style.display).toBe("");

  registry.unmount("session-a", transient);
  expect(survivor.style.display).toBe("");
});

test("session view registry hides earlier mounts and isolates sessions", () => {
  const registry = createSessionViewRegistry<SessionViewRoot>();
  const older = fakeNode(1);
  const newer = fakeNode(2);
  const other = fakeNode(3);

  registry.mount("session-a", older);
  registry.mount("session-a", newer);
  registry.mount("session-b", other);

  expect(older.style.display).toBe("none");
  expect(newer.style.display).toBe("");
  expect(other.style.display).toBe("");

  registry.unmount("session-a", newer);
  expect(older.style.display).toBe("");
  expect(other.style.display).toBe("");
});
