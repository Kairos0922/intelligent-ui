import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isSurfaceId,
  parseSurfaceLink,
  surfaceLinkFor,
} from "../packages/core/dist-lib/agent.js";

class FixtureHost {
  constructor() {
    this.surfaces = new Map();
  }

  register(ref, state) {
    this.surfaces.set(ref.answerId, { ref, state });
  }

  openLink(link) {
    const ref = parseSurfaceLink(link);
    if (!ref) return null;
    const entry = this.surfaces.get(ref.answerId);
    if (!entry) return null;
    if (ref.blockId === undefined) return entry.state;
    return entry.state.blocks?.[ref.blockId] ?? null;
  }
}

test("surface link roundtrips answer and block references", () => {
  assert.deepEqual(parseSurfaceLink(surfaceLinkFor({ answerId: "ans1" })), {
    answerId: "ans1",
  });
  assert.deepEqual(
    parseSurfaceLink(surfaceLinkFor({ answerId: "ans1", blockId: "c1" })),
    { answerId: "ans1", blockId: "c1" },
  );
  assert.deepEqual(
    parseSurfaceLink("https://host.example/chat#iui-open/ans1/c1"),
    { answerId: "ans1", blockId: "c1" },
  );
});

test("surface link rejects malformed inputs", () => {
  const bad = [
    "",
    "#other",
    "#iui-open/",
    "#iui-open/a/b/c",
    "#iui-open/bad id",
    "#iui-open/%E0%A4%A",
    42,
    null,
    undefined,
  ];
  for (const input of bad) {
    assert.equal(parseSurfaceLink(input), null, String(input));
  }
  assert.equal(isSurfaceId("ans-1_ok"), true);
  assert.equal(isSurfaceId(""), false);
  assert.equal(isSurfaceId("has space"), false);
  assert.throws(() => surfaceLinkFor({ answerId: "bad id" }), TypeError);
});

test("fixture host restores the target block state from a link", () => {
  const host = new FixtureHost();
  host.register(
    { answerId: "ans1", blockId: "c1" },
    {
      title: "Morning plan",
      blocks: {
        c1: { kind: "taskList", scroll: 42 },
        c2: { kind: "reminder", scroll: 7 },
      },
    },
  );
  const blockLink = surfaceLinkFor({ answerId: "ans1", blockId: "c1" });
  assert.deepEqual(host.openLink(blockLink), { kind: "taskList", scroll: 42 });
  const answerLink = surfaceLinkFor({ answerId: "ans1" });
  assert.equal(host.openLink(answerLink).title, "Morning plan");
  assert.equal(host.openLink(surfaceLinkFor({ answerId: "missing" })), null);
  assert.equal(host.openLink("#iui-open/ans1/nope"), null);
  assert.equal(host.openLink("not a link"), null);
});
