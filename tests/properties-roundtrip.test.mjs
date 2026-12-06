import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import {
  IUI_ACTION_PREFIX,
  formatIuiAction,
  parseIuiAction,
} from "../packages/core/dist-lib/agent.js";

const idArb = fc.option(fc.stringMatching(/^[A-Za-z0-9_-]{1,20}$/), {
  nil: undefined,
});

test("action envelope survives format and parse roundtrip", () => {
  fc.assert(
    fc.property(
      fc.stringMatching(/^[a-z][a-z0-9_-]{0,20}$/),
      idArb,
      idArb,
      idArb,
      fc.option(
        fc.dictionary(
          fc.stringMatching(/^[a-z][a-z0-9]{0,10}$/),
          fc.jsonValue({ maxDepth: 2 }),
        ),
        { nil: undefined },
      ),
      (action, blockId, blockType, answerId, payload) => {
        const input = { action };
        if (blockId !== undefined) input.blockId = blockId;
        if (blockType !== undefined) input.blockType = blockType;
        if (answerId !== undefined) input.answerId = answerId;
        if (payload !== undefined) input.payload = payload;
        const formatted = formatIuiAction(input);
        assert.equal(formatted.includes("\n"), false);
        assert.equal(formatted.startsWith(IUI_ACTION_PREFIX), true);
        assert.deepEqual(parseIuiAction(formatted), JSON.parse(JSON.stringify(input)));
      },
    ),
    { seed: 20261206, numRuns: 200 },
  );
});

test("ordinary user text is not parsed as an action", () => {
  fc.assert(
    fc.property(fc.string({ maxLength: 100 }), (body) => {
      assert.equal(parseIuiAction(`x${body}`), null);
    }),
    { seed: 20261206, numRuns: 100 },
  );
});
