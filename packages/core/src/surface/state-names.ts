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

export const STATE_NAME_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

export function isValidStateName(name: string): boolean {
  return STATE_NAME_PATTERN.test(name) && !FORBIDDEN_STATE_NAMES.has(name);
}

export function isValidLocalName(name: string): boolean {
  return isValidStateName(name);
}
