# Agent Instructions

This file is the only root instruction file for agents.
Machine sources hold commands, types, and test names.
Read `package.json` scripts before you run a command.
Read `TASKS.md` before you start any planned work.

## Map

- `packages/core/` holds the core runtime and block catalog.
- `packages/` holds adapter and host packages.
- `tests/` holds unit tests and browser tests.
- `bench/` holds model scoring tasks and fixtures.
- `docs/` holds release and style guides.

## Commands

Run `npm run build` before tests that import built files.
Run `npm run lint` before you commit code changes.
Run `npm run check:docs` after each Markdown change.
Run `npm run check:doc-claims` after claim text changes.
Run `npm run test:unit` to run the full unit suite.

## Personal Agent Loop

The beachhead is the Day plan loop for a personal agent.

- Step one shows a morning plan with source labels.
- Step two completes tasks offline with queued sync.
- Step three marks a changed plan as stale on screen.
- Step four opens a task surface from a notification.
- Step five removes personal records after sign-out.
- Step six shows a receipt for executed actions.

Memory and personal data stay with the host.
This SDK owns surfaces, actions, and trust marks.

## Red Lines

- Model output is untrusted input.
- The host owns trust decisions and personal data.
- Demo blocks are not in this repository.
- The travel pass uses a test issuer only.
- Never claim production pass verification status.
- Public docs use Simplified Technical English.
- Spec drafts in `specs/` are working documents.

## Task Ledger Rule

Work on one ledger task at a time.
Run the gate for the task before the next task.
Record evidence in `TASKS.md` after each pass.
