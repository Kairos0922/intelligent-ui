# Final Scorecard (2026-12-06)

Scope: optimization tasks P0 to P8 in TASKS.md.
npm publication (P8-04 to P8-07) is blocked by npm account
registration. The user reported the block on 2026-12-06.
Every other task is complete. See the ledger for evidence.

## Before and After

| Measure | Before (P0 baseline) | After (this commit) |
|---|---|---|
| Working tree files | 202 tracked | 246 with build outputs excluded |
| Working tree bytes | 6222632 | 1688864 |
| Experiments share | 76.4 percent | about 9 percent |
| Node unit tests | 90 | 135 |
| Conformance tests | 0 | 12 (2 hosts x 6 steps) |
| Playwright day-plan tests | 3 | 5 (stale mark, scroll, playground) |
| Default prompt chars | 13734 | 13141 |
| Personal preset prompt chars | n/a | 8246 |
| Core index gzip bytes | 31930 | 28310 |
| Root builds in CI path | 4 or more | 1 |
| Agent root instruction | none (110397 byte plan) | AGENTS.md 1751 bytes |
| Property tests | 0 | 18 across 8 files |
| Lint errors | no linter | 0 errors (98 warnings remain) |

Working tree method: recursive file sizes excluding .git,
node_modules, dist, dist-lib, dist-pkg, lib, test-results,
playwright-report, coverage, and bench/results.

## Ablation Result

- Automatic scores tied at 70/70 in all 18 runs.
- Judge medians: A 99, B 97, C 98.
- Frozen rule: A set kept, B set retired as agent instruction.
- Human-facing reference docs stay for human readers.
- Full detail: SCORECARD.md and PILOT-REPORT.md in this folder.

## Verification at Commit Time

- Unit tests: 135 pass, 0 fail.
- Typecheck: all six workspaces exit 0.
- Lint: exit 0 with warnings only.
- Docs check and doc claims check: pass.
- Bundle budget check: 11 targets pass.
- Conformance suite: 12 pass, 2 hosts.
- Spike verification: 41 of 41 checks pass.
- Clean install rehearsal: pass with local tarballs.

## Blocked Items (npm Only)

- P8-04 scope and credential confirmation: blocked by user.
- P8-05 publish six packages: blocked, needs P8-04.
- P8-06 registry install verification: blocked, needs P8-05.
- P8-07 tag and release update: blocked, needs P8-05 decision.
- Nothing else is blocked. Code is ready to publish as-is.

## Repository Cleanup Accompanying This Commit

- Local branch fix/stage-1b-conformance-followup deleted.
- Remote dependabot branches deleted with their PRs closed.
- Open dependabot PRs 47, 48, 49, 50 closed without merging.
  Reason: the consolidation commit changes the same manifests.
  Dependabot will re-propose updates against the new main.
- Issues: none existed at cleanup time.
- Remaining branches after cleanup: main only.
