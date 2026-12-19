# Decision Log

This log records product decisions in short form.
The full plan text is in the archive file.
Read the archive at `specs/archive/INTELLIGENT-UI-PLAN.full.md`.
Code and tests are the authority for current facts.
This log records decisions and reasons only.

## Beachhead Decisions

- On 2026-11-04 the plan received approval for stage 1a.
- Stage 1a delivered contracts with no beachhead dependency.
- Travel pass was a conditional first beachhead at that time.
- The condition required a real issuer gate at stage 2.
- On 2026-11-13 a test issuer override allowed a pass slice.
- The override kept the real issuer gate open at stage 2.
- On 2026-11-20 the beachhead switched to Day plan.
- The switch followed a failed real issuer gate review.
- Travel pass stays as a mock and fallback profile today.
- Day plan covers tasks, reminders, conflicts, and offline sync.
- The host owns storage, calendar, and notification execution.

## Protocol Decisions

- Model output is untrusted input for every host.
- The host owns trust decisions and credential checks.
- A model never sets permission or trust fields.
- The answer envelope carries conclusion and artifact slots.
- The envelope also carries the primary action slot.
- A capability manifest drives prompt, validator, and UI.
- Action states include timeout, cancel, and reconcile paths.
- Idempotency keys bind tenant, user, action, and args.
- Provenance stays at answer level plus high-risk fields.
- Pass trust uses integrity and freshness as separate axes.
- Irreversible actions stay blocked in the current runtime.
- Unknown outcomes reconcile before any retry attempt.

## Direction Decisions

- On 2026-12-19 the project changed its main direction.
- The model writes a compact UI program instead of selecting fixed blocks.
- The new kernel entry is `@intelligent-ui/core/program`.
- The format mixes Markdown with JSX-like primitives, state, and local events.
- IUI-1 block expansion is frozen.
- Existing blocks stay for compatibility and recipes.
- The host keeps trust decisions, actions, and personal data.
- The design record is `specs/IUI-2-ARCHITECTURE.md`.

## Non-Goals

- Do not add generic blocks as a growth strategy.
- Do not ship three recipes side by side as products.
- Do not let a model decide permissions for an action.
- Do not retry an unknown outcome as a plain failure.
- Do not treat a code image as a valid credential.
- Do not use mock benchmark results as product proof.
- Do not call AI review a human expert audit.
- Do not claim verified status without an evidence package.
- Do not build a personal data platform in this SDK.
- Do not collect private user data in this SDK.

## Evidence Pointers

- Pass spike checks live in `experiments/pass-spike/`.
- Scenario coverage lives in `specs/SCENARIO-COVERAGE.md`.
- Issuer gate status lives in `specs/STAGE-2-ISSUER-INTEGRATION.md`.
- Phase state lives in `docs/PHASE-SUMMARY-2026-11-25-DAY-PLAN.md`.
