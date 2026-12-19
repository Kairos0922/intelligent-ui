/** Names reserved by the expression and event runtime. */
export const FORBIDDEN_STATE_NAMES = new Set([
  "event",
  "set",
  "action",
  "format",
  "round",
  "clamp",
  "Math",
  "true",
  "false",
  "null",
  "undefined",
  "__proto__",
  "prototype",
  "constructor",
]);
