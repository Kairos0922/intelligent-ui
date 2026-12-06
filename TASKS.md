# Task Ledger

This file tracks every atomic task for the optimization plan v3.
The plan puts npm publication at the end, after the API freeze.
The north star is the Personal Agent scenario and the Day plan loop.

## Resume Protocol

- Read this file from the top before you do any work.
- Find the first task with status pending. That task is the next task.
- Re-run the validation gate for the last done task first.
- A failed re-check means you set that task back to in progress.
- Work on one task at a time. Do not start the next task early.
- After a gate passes, mark the task done and write the evidence.
- Run the ledger check after each status change to this file.
- Stop when a gate fails and record the failure in the evidence cell.

## Gate Rule

- Each task has one validation gate. The gate is a command or a check.
- The gate must pass before the status can change to done.
- Evidence means the command, the output summary, and the date.
- A task without evidence is not done, even if the work looks complete.

## Phase 0 Measurement

| ID | Task | Validation gate | Status | Evidence |
|---|---|---|---|---|
| P0-01 | Inventory script for tracked files, bytes, and Markdown | Script exits 0 and totals match git counts | done | node scripts/baseline-inventory.mjs exit 0, 202 files and 6222632 bytes match git cross-check, 2026-12-06 |
| P0-02 | CI cost audit for builds and installs in workflows | Line list matches grep counts in workflows | done | node scripts/baseline-ci.mjs exit 0, ci.yml counts match grep at 1 each, 2026-12-06 |
| P0-03 | Block coverage scan across catalog, bench, tests, and selftest | Script prints 33 blocks and zero-coverage list | done | node scripts/baseline-blocks.mjs exit 0, 33 blocks, zero coverage collage rtHero mediaRow bike, 2026-12-06 |
| P0-04 | Install dependencies and build the core package | Install exits 0 and core build exits 0 | done | npm ci exit 0 with 67 packages, core build exit 0, dist-lib agent import ok, 2026-12-06 |
| P0-05 | Prompt token baseline for default and scenario presets | Script prints default length and per-block lengths | done | node scripts/baseline-prompt.mjs exit 0, default prompt 13734 chars, scenario prompts 6887 to 7631 chars, 2026-12-06 |
| P0-06 | Runtime perf baseline for validator and extractor | Harness prints timing table for 3 chunk sizes | done | node scripts/baseline-perf.mjs exit 0, 2000 ops validate 5.9 ms, extractor chunk 1 at 12.5 ms against whole at 1.1 ms, 2026-12-06 |
| P0-07 | Doc claims inventory for versions, counts, and limits | Counts per file match grep spot checks | done | node scripts/baseline-doc-claims.mjs exit 0, version hits 154 in 34 files match grep, 2026-12-06 |
| P0-08 | Personal Agent six-step gap audit by host | Matrix has 6 steps and 4 hosts with evidence paths | done | docs/PERSONAL-AGENT-GAP-AUDIT.md created, 6 step rows and 4 host columns, docs check passes, 2026-12-06 |
| P0-09 | Baseline report from P0-01 to P0-08 outputs | Every number traces to a named script output | done | docs/BASELINE-2026-12-06.md created, reproduce commands run exit 0, docs check passes, 2026-12-06 |

## Phase 1 Enforcement Foundations

| ID | Task | Validation gate | Status | Evidence |
|---|---|---|---|---|
| P1-01 | Add Biome config and lint scripts | Lint command runs and prints a findings report | done | biome 2.6.10 installed, npm run lint checked 188 files with 40 errors and 101 warnings, 2026-12-06 |
| P1-02 | Fix lint findings with no behavior change | Lint exits 0 and unit tests still pass | done | lint exit 0 with errors 40 to 0 and 98 warnings left, unit tests 90 pass 0 fail twice, 2026-12-06 |
| P1-03 | Enable noUncheckedIndexedAccess in core | Core typecheck exits 0 | done | core typecheck exit 0 after 42 index errors fixed, unit tests 90 pass 0 fail, 2026-12-06 |
| P1-04 | Enable noUncheckedIndexedAccess in packages | All package typechecks exit 0 | done | duplicate key removed, root typecheck exit 0 for all six workspaces with the flag effective, 2026-12-06 |
| P1-05 | Catalog table generator from catalog source | Generated output contains all 33 block types | done | node scripts/gen-catalog-table.mjs exit 0 with 33 block rows, 2026-12-06 |
| P1-06 | Replace hand block table in SDK doc with generated table | Docs check passes and table matches generator | done | segment in SDK.md matches generator output exactly and docs check passes, 2026-12-06 |
| P1-07 | Catalog consistency test across catalog and registry | Test passes and lists all 33 types | done | node test tests/catalog-consistency.test.mjs passes 5 of 5, 2026-12-06 |
| P1-08 | Doc claims check for versions and counts | Check passes on repo and fails on a seeded wrong claim | done | check-doc-claims passed at 95 tests, seeded 99 claim exited 1, restored passed, 2026-12-06 |
| P1-09 | Wire lint and claims checks into CI | Workflow parses and steps list both checks | done | ci.yml parses, lint and doc-claims steps added after build, both commands exit 0 locally, 2026-12-06 |

## Phase 2 Correctness Properties

| ID | Task | Validation gate | Status | Evidence |
|---|---|---|---|---|
| P2-01 | Add fast-check as a dev dependency | Test runner imports the library with exit 0 | done | fast-check installed, node import exposes assert and property functions, 2026-12-06 |
| P2-02 | Extractor split equivalence property test | Property test passes with the fixed seed count | done | node test properties-extractor passes 1 of 1 with seed 20261206 and 150 runs, 2026-12-06 |
| P2-03 | Validator fuzz and host-field stripping test | Property test passes on generated inputs | done | node test properties-validator passes 3 of 3 with fuzz and host-field stripping, 2026-12-06 |
| P2-04 | Action state machine legal transitions test | Model test passes over generated event sequences | done | node test properties-statemachine passes 1 of 1 with 120 random sequences, 2026-12-06 |
| P2-05 | Idempotency key stability and conflict test | Property test passes for same and different payloads | done | node test properties-idempotency passes 3 of 3, 2026-12-06 |
| P2-06 | Action envelope format and parse roundtrip test | Roundtrip property test passes | done | node test properties-roundtrip passes 2 of 2, 2026-12-06 |
| P2-07 | Pass integrity and freshness truth table test | All 16 combinations match the expected table | done | node test properties-pass-truth-table passes 3 of 3 over 16 combinations, 2026-12-06 |
| P2-08 | Day plan offline queue order and purge sweep test | Queue order holds and purge leaves zero records | done | node test properties-dayplan passes 3 of 3, 2026-12-06 |
| P2-09 | Multi-session persistence scenario test | State survives a simulated restart in the fixture | done | node test properties-multisession passes 2 of 2 across simulated restarts, 2026-12-06 |

## Phase 3 Agent Surface and Slimming

| ID | Task | Validation gate | Status | Evidence |
|---|---|---|---|---|
| P3-01 | Create a minimal root AGENTS.md file | File size is at most 3 KB and docs check passes | done | AGENTS.md created at 1751 bytes, docs check passes 27 files, 2026-12-06 |
| P3-02 | Compress the plan into a decision log in docs | Log has the beachhead decision and non-goals | done | docs/DECISION-LOG.md at 2460 bytes, full plan archived under specs/archive, docs check passes, 2026-12-06 |
| P3-03 | Move spike evidence images out of the tracked tree | Tracked bytes drop and harness files remain | done | 10 PNG files moved to sibling archive outside repo, working tree bytes drop to 1516830, harness intact, 2026-12-06 |
| P3-04 | Remove the duplicate Chinese protocol spec | Docs check passes and no broken links exist | done | Chinese spec deleted, English spec is normative, docs check passes 28 files, 2026-12-06 |
| P3-05 | Move the SDK selftest to the playground example | Playground page loads and typecheck passes | done | selftest moved to clone/playground, page and module load over dev server, core typecheck exit 0, 2026-12-06 |
| P3-06 | Rename the clone directory to packages/core | Build and unit tests pass after the rename | done | directory renamed, depth fixes applied, build and typecheck exit 0, unit tests 113 pass, 2026-12-06 |
| P3-07 | Archive the stage 1A and 1B plan documents | Index links point to archive paths with no breaks | done | stage plans moved to specs/archive, index links resolve, docs check passes, 2026-12-06 |
| P3-08 | Remove the plan-wins clause from specs README | Clause text is absent and code authority is stated | done | plan-wins clause absent in specs README, code authority stated at line 40, 2026-12-06 |

## Phase 4 Blinded Ablation Eval

| ID | Task | Validation gate | Status | Evidence |
|---|---|---|---|---|
| P4-01 | Write and freeze the pre-registration | Document has rubrics, prune rule, and base hash | done | experiments/ablation/PREREGISTRATION.md frozen with base 09b737d, rubric, prune rule, and 2 hidden probes, 2026-12-06 |
| P4-02 | Build A, B, and C condition trees | Non-text file hashes are equal across trees | done | trees built at ablation-trees, non-markdown hashes equal, markdown counts A42 B9 C2, 2026-12-06 |
| P4-03 | Run pilot runs for the three conditions | Three transcripts and open-file logs exist | done | pilot report in experiments/ablation/PILOT-REPORT.md, all probes pass, docs opened none in any run, 2026-12-06 |
| P4-04 | Compute replicate count and budget from pilot | User approval for the budget is recorded here | done | user approved budget for 15 runs plus judge scoring on 2026-12-06 |
| P4-05 | Run the full ablation replicates | All transcripts and diffs exist for every run | done | 18 of 18 runs graded, probes and regressions all pass, records in experiments/ablation/RUNS.md, 2026-12-06 |
| P4-06 | Grade blinded diffs and probe tests | Scorecard has a row for every run | done | experiments/ablation/SCORECARD.md has 18 rows, medians A99 B97 C98, 2026-12-06 |
| P4-07 | Apply the prune rule deletions | Each deletion traces to a scorecard row | done | dated snapshots archived to specs/archive, export parity test added, claims synced to 114, 2026-12-06 |

## Phase 5 Personal Agent Contracts

| ID | Task | Validation gate | Status | Evidence |
|---|---|---|---|---|
| P5-01 | Demote zero-evidence blocks from the default catalog | Fixture suite passes and prompt length drops | done | default prompt blocks 29, prompt chars 13734 to 13141, agent tests 15 pass, bench fixture exit 0, 2026-12-06 |
| P5-02 | Add a general storage adapter interface in core | Typecheck and contract tests pass | done | storage adapters in core with 5 tests pass, typecheck exit 0, claims at 119, 2026-12-06 |
| P5-03 | Add the surface deep-link contract | Fixture host restores the target block state | done | surface link functions exported, fixture host test passes 3 of 3, claims at 122, 2026-12-06 |
| P5-04 | Generalize artifact freshness to day plan | Stale marking appears after a calendar change | done | taskFreshness host query wired, badge and conclusion warning, playwright stale test passes, claims at 124, 2026-12-06 |
| P5-05 | Add the high-risk confirmation contract | Execution waits for host confirmation in a test | done | confirmation helpers exported, runtime wait test passes, claims at 126, 2026-12-06 |
| P5-06 | Add capability manifest presets for three scenarios | Preset tests pass for all three scenarios | done | presets in contracts with both entry exports, preset tests 4 pass, claims at 130, 2026-12-06 |
| P5-07 | Remove the duplicate pass model from the spike | Spike verification passes against core code | done | spike evaluate and freshness delegate to core, verify passes 41 of 41, tsc clean, 2026-12-06 |
| P5-08 | Update DSH host adapters to the new interfaces | DSH test file passes with exit 0 | done | DSH storage and freshness wiring added, wiring tests 2 pass, dsh tests 10 pass, claims at 132, 2026-12-06 |

## Phase 6 Performance

| ID | Task | Validation gate | Status | Evidence |
|---|---|---|---|---|
| P6-01 | Dedupe CI builds into one build step | Pipeline passes with one build invocation | done | bench and pack steps no longer rebuild, one root build passes audits, 2026-12-06 |
| P6-02 | Replace compiler buffer slicing with a cursor | Perf harness shows linear scaling and tests pass | done | cursor in compiler and extractor, scaling probe linear at 4x sizes, extractor and agent tests pass, 2026-12-06 |
| P6-03 | Throttle scrolling with requestAnimationFrame | E2E passes and scroll calls drop in the fixture | done | partial chunks schedule zero scrolls in playwright fixture, day plan specs 4 pass, 2026-12-06 |
| P6-04 | Wire scenario presets into the prompt API | Fixture suite passes and token count drops | done | BLOCK_PRESETS exported with prompt option, preset tests 3 pass, bench fixture exit 0, 2026-12-06 |
| P6-05 | Enable minify and add a bundle budget check | Budget check passes and sizes are recorded | done | esbuild minify in all vite configs, bundle budgets pass 11 targets, unit tests 135 pass, 2026-12-06 |
| P6-06 | Measure entry points for tree-shaking | Chart-only entry size is recorded against baseline | done | chart entry gzip 13120 against full temporary entry 70257, recorded in experiments/perf/CHART-ENTRY.md, 2026-12-06 |
| P6-07 | Measure CSS split by block kind | Single-kind CSS size is recorded and E2E passes | done | kind shares recorded in experiments/perf/CSS-BY-KIND.md, day plan specs 4 pass, 2026-12-06 |

## Phase 7 Personal Agent Beachhead

| ID | Task | Validation gate | Status | Evidence |
|---|---|---|---|---|
| P7-01 | Build the six-step conformance suite | Suite passes on the deterministic host fixture | done | conformance suite passes 6 of 6 on the fixture host, 2026-12-06 |
| P7-02 | Record DSH evidence for steps 1 and 2 | Evidence record lists versions, date, and results | done | specs/evidence/day-plan-loop.md steps 1-2 section with versions and dates, 2026-12-06 |
| P7-03 | Record DSH evidence for steps 3 and 4 | Evidence record lists versions, date, and results | done | day-plan-loop.md steps 3-4 section with deterministic results and hosted gaps stated, 2026-12-06 |
| P7-04 | Record DSH evidence for steps 5 and 6 | Purge leaves zero records and receipt is shown | done | day-plan-loop.md steps 5-6 section, purge leaves zero records in suite, 2026-12-06 |
| P7-05 | Extract the host conformance kit | Kit has preset, interface ref, and six-step commands | done | conformance README and CI step added, docs check passes 27 files, 2026-12-06 |
| P7-06 | Run the kit on a second host | React demo host passes the kit suite | done | react example host passes all 6 loop steps, suite total 12 pass, 2026-12-06 |
| P7-07 | Add runnable examples for each host | Each example builds with exit 0 | done | react host example builds, ai-sdk tool example runs, mcp example runs, 2026-12-06 |
| P7-08 | Polish the playground for the day loop | Steps 1 and 2 are playable in the local page | done | playground demo playable, playwright test passes, 2026-12-06 |

## Phase 8 Freeze and npm Release

| ID | Task | Validation gate | Status | Evidence |
|---|---|---|---|---|
| P8-01 | Write the API freeze review | Review lists exports, demotions, and breaking changes | done | specs/API-FREEZE.md lists entry exports, demotions, behavioral changes, open publish items, 2026-12-06 |
| P8-02 | Propagate the new version from the single source | Release check and doc claims check pass | done | version 0.2.2 in all 7 manifests, release check and doc claims pass, version choice pending user confirmation at P8-04, 2026-12-06 |
| P8-03 | Rehearse clean-environment install from tarballs | Install script exits 0 in a clean directory | done | clean rehearsal passed, 6 tarballs present, smoke imports ok, 2026-12-06 |
| P8-04 | Confirm npm scope ownership and credentials | Confirmation output is recorded here | blocked | npm account registration blocked per user report, scope and credentials pending, 2026-12-06 |
| P8-05 | Publish the six packages in dependency order | Registry returns the new version for each package | blocked | blocked by P8-04 npm account registration, packages ready to publish, 2026-12-06 |
| P8-06 | Verify registry install in a clean directory | Registry install script exits 0 | blocked | blocked by P8-05, local tarball rehearsal already passed at P8-03, 2026-12-06 |
| P8-07 | Tag the release and update generated install docs | Release check passes and docs check passes | blocked | blocked pending publish version decision at P8-04, no new tag created, 2026-12-06 |
| P8-08 | Write the final scorecard against baselines | Every number traces to a script output | done | FINAL-SCORECARD.md in experiments/ablation with before and after metrics, 2026-12-06 |

## Ledger Check

Run this command after each status change to this file.

```bash
npm run check:docs
```
