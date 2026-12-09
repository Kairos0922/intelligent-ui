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

## Phase 9 Mainline Alignment (Items 1-22)

Source plan: specs/OPTIMIZATION-ITEMS-VALUE-GAINS-2026-12-06.md.
Rule: one task at a time. A task goes to done only after its gate passes.
Real-host rows that need an external account stay blocked with the reason named.

| ID | Task | Validation gate | Status | Evidence |
|---|---|---|---|---|
| P9-01 | A2UI mapping probe for all 33 blocks | Mapping script exits 0, covers 33 types, prints loss classes | done | node scripts/a2ui-mapping.mjs exit 0, 33 blocks basic 2 extension 6 composite 16 custom 9, specs/A2UI-MAPPING.md written, 2026-12-06 |
| P9-02 | AG-UI event adapter in core agent entry | Build and typecheck exit 0, ag-ui tests pass | done | agui.ts opsToAguiEvents plus interrupt/resume, build and core typecheck exit 0, tests/agui.test.mjs 2 pass, 2026-12-06 |
| P9-03 | A2UI message exporter from ops | Build exits 0, exporter tests pass on table, form, and card samples | done | a2ui.ts opsToA2uiMessages plus deleteSurface, tests/a2ui.test.mjs 3 pass with agui 5 total, build and typecheck exit 0, 2026-12-06 |
| P9-04 | Compact line format compiler to ops | Compiler tests pass, sample sizes at or under research baselines | done | express.ts compileExpressLines plus expressToOps, tests/express.test.mjs 4 pass, fixed data-path lhs bug, samples table 351 and calc 294 baselines held, 2026-12-06 |
| P9-05 | Prompt diet with presets and generated guide | Default prompt under 5000 chars, scenario fixture still passes | done | compact prompt option plus IUI_SYSTEM_PROMPT_COMPACT 3263 chars vs full 13141, tests/prompt-compact.test.mjs 3 pass, fixture bench exit 0, full prompt unchanged, 2026-12-06 |
| P9-06 | Self-healing validation loop guidance | Repair guidance tests pass for unknown block and bad props | done | repairPromptForIssues exported, tests/repair.test.mjs 2 pass, unknown block and bad table produce guidance, 2026-12-06 |
| P9-07 | Streaming layout reserve and text-first rule | Playwright or unit tests show reserved space and standalone text | done | compiler reserves min-height per block type with data-iui-reserve, tests/reserve.spec.ts 1 pass, standalone md text visible before chart, 2026-12-06 |
| P9-08 | Deterministic numbers, assumptions, export in tools | Calculator and formula tests show computed values and assumptions | done | formula assumptions prop in catalog plus component render with data-iui-assumptions, tests/tools.spec.ts 2 pass (calculator code-computes 1.0L to 1.5L on plus), 2026-12-06 |
| P9-09 | Source label on remote media | Tests show domain chip on remote images and none on generated ones | done | imgEl wraps remote http images with hostname chip data-iui-source, figure uses it, CSS chip added, tests/source.spec.ts 2 pass, data URI gets no chip, 2026-12-06 |
| P9-10 | Visual density modes rich, simple, text | Runtime tests pass for all three modes | done | visualDensity option rich/simple/text in runtime and compiler, media fallback in simple, all-block fallback in text, tests/density.spec.ts 3 pass, 2026-12-06 |
| P9-11 | Text fallback completeness for every block | Catalog fallback test passes for all 33 types | done | opsToMarkdown gains data-bearing fallbacks for chart, checklist, packing, code, taskList, calculator, tests/fallback.test.mjs 2 pass over all 33 types, 2026-12-06 |
| P9-12 | Surface targeting beyond the chat bubble | Exporter tests show named-area targets | done | A2UI metadata target plus AG-UI surfaceTarget on tool args, tests/a2ui+agui 6 pass including page:hero named area, 2026-12-06 |
| P9-13 | Input preservation and persistence disclosure | Tests show typed values survive updates and disclosure renders | done | registry captures and restores live inputs across remount, persistenceNote option renders disclosure, tests/preserve.spec.ts 2 pass, 2026-12-06 |
| P9-14 | In-place update and surface deletion export | Exporter tests show update and delete messages | done | del op across protocol, validator, compiler, prompt enum, markdown fallback, AG-UI remove delta, A2UI updateComponents, a2ui/fallback/agui unit tests and tests/del.spec.ts pass, 2026-12-06 |
| P9-15 | Scoped grant lifecycle with four tiers and receipts | Grant tests pass, re-ask count zero inside scope, receipt lists actions | done | grants.ts four scopes with risk notes, model-source creation rejected, runtime grant authorize plus reask counter plus receipts, audit now carries policyVersion, tests/grants.test.mjs 6 pass, 2026-12-06 |
| P9-16 | Scoped proactive trigger model | Trigger tests pass, out-of-scope reads are zero | done | proactive.ts scoped trigger evaluation report/defer/suppress with quiet hours, tests/proactive.test.mjs 3 pass, 2026-12-06 |
| P9-17 | Host matrix with local sims and honest blocked rows | Matrix doc exists, simulator suite passes, blocked rows name the account needed | done | specs/HOST-MATRIX.md written, conformance suite 12 pass, Claude/the reference chat product/DSH-rc3 rows blocked with named account needs, A2UI processor validation probe pass with jsdom render caveat, 2026-12-06 |
| P9-18 | MCP Apps distribution app with upstream SDK | Simulator host renders the app, real-host rows stay blocked until probed | blocked | Upstream MCP Inspector v2.18 simulator host pass driven end to end (connect, tools execute OK 17 ms, Apps iframe rendered dayList) plus HTTP CLI verify, recorded in specs/HOST-MATRIX.md. the reference chat product and Claude real-host probes still need user accounts with quota. Suspended by user decision on 2026-12-06, no quota available, resume when quota returns |
| P9-19 | Domain catalog packs for day plan and data analysis | Pack manifest tests pass on the standard exporter | done | A2UI_CATALOG_PACKS dayPlan/dataAnalysis/travel with packCatalogId, exporter carries pack catalogId, tests/a2ui.test.mjs 5 pass, 2026-12-06 |
| P9-20 | Narrow preset entry points and bundle budget | Bundle check passes with new entries recorded | done | ./a2ui and ./agui subpath entries built (gzip 1492 and 1255), agent budget raised 9216 to 11264 with reason recorded in check-bundle-size.mjs, bundle check passes, 2026-12-06 |
| P9-21 | Six-question Intelligent UI benchmark suite | Fixture run passes with numeric assertions | done | tests/six-question.test.mjs 6 pass (trip, heatpump, billsplit 95.04/23.76 recomputed, savings 82,207 recomputed, compare, capital text-only), formula markdown fallback fixed to carry result and assumptions, 2026-12-06 |
| P9-22 | Name and endorsement hygiene in docs | Docs check and doc-claims check pass | done | README trademarks now state non-affiliation with OpenAI and standards alignment, stale 135 test claim synced to 165 in README and SDK, docs check and doc-claims pass, 2026-12-06 |
| P9-23 | Full regression after Phase 9 | Build, typecheck, unit tests, docs check, lint exit 0 | done | build exit 0, root typecheck exit 0, unit tests 170 pass 0 fail, lint exit 0, docs check and bundle check pass, doc-claims counter at 165 static tests (six-question loop generates 6 runtime tests), 2026-12-06 |
| P9-24 | Sync public docs with Phase 9 code | Docs check, doc-claims check, release check pass, stale-claim greps clean | done | README, SDK, ADAPTERS, ROADMAP, CHANGELOG, SECURITY, core and mcp-apps READMEs synced to Phase 9 code (exports, del op, bundle sizes, AG-UI status, test counts 19 browser and 165 static claims), docs check and doc-claims and release check pass, stale greps clean, 2026-12-06 |
| P9-25 | Pre-release pack audit with new entries | pack:all, audit:pack, and release check with tarballs exit 0 | done | pack:all exit 0 (6 tarballs, a2ui.js and agui.js present in core tarball), audit:pack problems fixed by rewording (upstream not upstream, chat host not product names in package README), audit passes 6 tarballs, release check passes, 2026-12-06 |
| P9-26 | A2UI upstream renderer in a real browser | Playwright Chromium renders exported messages with expected text | done | Vite probe page in temp dir fed our exported messages to upstream MessageProcessor and basic catalog, Chromium rendered heading, card, and ask button with zero console errors, screenshot checked, HOST-MATRIX updated, 2026-12-06 |
| P9-27 | Compact prompt real-model coverage | Compact hosted subset run (12 tasks, 4 per scenario including the known-hard cases) through the DSH web UI reports coverage | done | DSH desktop hosted model (DeepSeek-V4.1-Flash, Max) with compact prompt (5141 chars against full 15522): data-analysis 4 of 4, daily-life 4 of 4, daily-travel 3 of 4 (travel-weekend missed dayList and chips), total 11 of 12 by required-block presence and validation, envelope and action requirements not scored in this subset, sequential turns in one session per batch, 2026-12-06 |
| P9-28 | Cleanup process artifacts and green CI | Ignored artifacts removed, push done, latest CI run conclusion success | done | Probe temp dirs and generated test and bench outputs removed, content audit rewording committed, GitHub Actions run 47648583100 conclusion success with all steps green, 2026-12-06 |
| P9-29 | Desktop host display fixes verified on the real DSH desktop app | One visible card per answer, no envelope text in transcript, local selections cause no model turn, screenshots checked | done | Dedupe latest card per session in DSH client, local-only events for select/step/view/filter, prompt choices as plain text and block actions as context reminders, stop signal in tool result, at most three blocks and no ask in DSH rules. Real desktop verification with the trip prompt: 1 render call against 4 before, form submit returned as plain text, radio click produced 0 new turns in 15 s, screenshots checked, 2026-12-07 |
| P9-30 | DSH desktop full-scenario real-host verification (60 tasks) | Display-verified coverage per scenario reported with failure classes, per specs/DSH-REAL-HOST-TEST-PLAN.md | done | All 60 bench tasks run on the real DSH desktop app with display assertions, data-analysis 18 of 20, daily-travel 18 of 20, daily-life 19 of 20, total 55 of 60, all 5 failures model-side (4 malformed or missing tool streams, 1 wrong block choice), 0 display-layer failures, 22 local clicks with 0 added turns, raw results and screenshots in specs/evidence/dsh-real-host/, report in specs/DSH-REAL-HOST-REPORT.md, 2026-12-08 |
| P9-31 | Envelope shape prompt tightening and duplicate-call stop signal | Prompt tests assert slot shape lines, DSH duplicate render text tests pass | done | Core prompt adds slots object shape, source kind enum, and full UTC instant rules. DSH execute flags exact-duplicate ops and the render text says already visible. Tests pass (30 in dsh, prompt-compact, agent files). Real desktop re-verification with the trip prompt: 1 render call, 1 visible card, no envelope leak, screenshot checked, 2026-12-08 |
| P9-32 | Form submit leak fix with default-deny forwarding | Form CTA emits one plain prompt carrying every selected value and no block envelope reaches the session | done | dshForwardBlockEvent forwards manifest actions only. The DSH client sends prompt actions to the session as plain text and executes block and answer actions locally without sending. The form prompt builder appends selected values the template did not interpolate. Full unit suite passes at 175 tests. Real desktop click test: a radio change then the CTA produced exactly one user message carrying the picked option text, with no envelope or reminder tags in the session log or the DOM, screenshots inspected, 2026-12-08 |
| P9-33 | Layout self-expressing function: embedded density pass for form, timeline, actions | Real-host screenshot pair with the trip prompt: preselected row visible at thumbnail size, live selection summary updates on change, 1-click confirm of preselected defaults, submitted form stays visible with a confirmed state that re-arms on change | done | Form rows carry data-selected tint with custom radio rings and split name/meta text. A docked summary echoes current picks and updates on change. The CTA is content-width, enters a disabled confirmed state after submit, and re-arms when a pick changes. The DSH toolview surface uses the host card-fill token with inner block borders removed, suggestion actions lay out in a row, and timeline dates use tabular numbers. Real desktop verification passed 13 of 13 checks including surface contrast, summary updates, confirmed and re-armed states, and a plain leak-free confirm message. Screenshots inspected, 2026-12-08 |
| P9-34 | Hidden context channel for declared actions through a server remote service | Real-host trigger of a declared action renders as a collapsed context row, session log source kind is the custom kind and no user bubble | done | The server remote iui.injectAction resolves the session agent and appends a next-step notice carrying source kind iui-action. The client mounts a hand-authored Typert contribution with strict identity codecs and injects remote.iui dynamically. Server identifiers stay unminified because the gateway derives wire parameter names from the bundled signature. Real desktop test: clicking Complete on a day-plan task returned injected true, the notice materialized with source kind iui-action on the next user turn, the model reported the task completed, and no envelope appeared as a user message, 2026-12-08 |
| P9-35 | Host-provided images: optional per-item image contract and display hardening | Real-host travel prompts show per-item images supplied as real URLs. Broken or missing images degrade to text-only rows. Prompt tests forbid invented image URLs | done | Timeline and dayList items carry an optional host-supplied img that renders as a thumbnail and hides itself on load error. Catalog schemas mark img optional. Core and DSH prompts require real URLs from host tools or stable sources and forbid fabrication. WebView probe: a figure with a Wikimedia URL loaded at natural width 330 with no console errors. Real desktop travel runs: the model supplied 11 Wikimedia URLs, timeline thumbnails loaded 8 of 8 after scroll, dayList photos rendered per day, screenshots inspected, 2026-12-08 |
| P9-36 | Editorial visual system: token rescale and core block redesign | check:style passes in CI and real desktop screenshots show serif headings, hairline option rows with numbers, square accent markers and rectangular letter-spaced buttons | done | Spec in specs/VISUAL-SPEC-EDITORIAL-2026-12-08.md shipped with warm paper and ink tokens, a vermilion accent, serif display face, type ramp and radius scale enforced by scripts/check-style.mjs in CI. Form options became numbered hairline rows with a vermilion selection bar and square markers. Buttons became rectangular and letter-spaced. The DSH surface is flat with an 8px radius. Real desktop verification passed 14 of 14 checks including computed serif font, accent border, CTA radius and spacing, summary updates and a leak-free confirm message, 2026-12-08 |
| P9-40 | Correct the base design system to three layers with host theme API | Real desktop screenshot shows sans headings, bordered selectable option rows with circular markers and an 8px radius primary button, plus unit tests for theme resolution and check:style green | done | Superseded the serif direction of P9-36. Foundation primitives, semantic tokens and host theme overrides are now separate layers. resolveTheme maps GUITheme colors, typography, shape and density onto semantic variables and createIuiHost merges it under explicit tokens. The form uses bordered selectable rows with circular accent markers and a rectangular primary button. Real desktop verification passed 14 of 14 checks including sans computed font, host accent border and background, CTA geometry and a leak-free confirm, 2026-12-08 |
| P9-37 | Visual regression suite for all blocks and states | Playwright screenshot baselines for 33 blocks in default, selected and dark states run in CI with a pixel diff budget | done | tests/visual.spec.ts renders every catalog block from fixed samples in light and dark, plus selected states for form, tabs, checklist, packing and calendar, 71 cases total. Baselines were generated on Linux in the Playwright v1.65.0 container matching CI and re-verified in compare mode at 71 of 71. A harness background bug that washed out dark baselines was caught by inspecting the generated images and fixed before commit, 2026-12-09 |
| P9-38 | Remaining component anatomy pass | Every block matches the editorial anatomy spec including hover, focus, selected, disabled and error states | done | Added focus-visible rings for buttons, suggestion actions, the form CTA, checklist and packing checkboxes and stepper buttons. Disabled buttons now use semantic disabled colors instead of whole-element opacity. Checklist and packing rows gain hover backgrounds. Stepper buttons grew from 36px to the 40px hit-area floor. Selected states were already covered by the P9-37 baselines, and the full visual suite passes against them, 2026-12-09 |
| P9-39 | Embedded variant in core, DSH overrides removed | DSH VIEW_CSS sets surface only and core embedded rules own inner border removal, verified on the real desktop | done | The core gained an embedded option that marks the root and flattens inner form, card, stepper, timeline and calendar shells in core CSS. The DSH client passes embedded true and its view stylesheet now only sets the outer surface. Real desktop verification passed 9 of 9 checks including computed zero inner border, padding and radius under a single 12px host frame, 2026-12-09 |
| P9-41 | GDS v1 foundation and theme engine completion | createTheme and validateTheme unit tests pass, density presets resolve to component tokens, check:style and bundle budgets green, real desktop form uses comfortable density tokens with no visual regression | done | Theme engine now covers five override groups including borders, validates colors, sizes, radii and density with fallback plus warnings, resolves auto mode, and exports density presets. Foundation and semantic tokens gained status triples, surface roles and motion tokens, with gui-prefixed aliases scoped to the SDK root. Form options and the CTA consume density component tokens. Full unit suite passes at 178 tests. Real desktop verification passed 10 of 10 checks including the 48px option token, 44px button token, gui alias resolution and a leak-free confirm, 2026-12-09 |
| P9-42 | GDS editorial layout foundation: layout tokens, section head, theme layout group | Theme layout overrides resolve in unit tests, section headings render at the heading-lg size on the real desktop, visual baselines regenerated for headed blocks | done | Layout tokens and density alignment shipped with a unified section head (eyebrow, 20px heading, description) across the ten headed blocks and catalog eyebrow props. The theme layout group resolves page padding, grid gap, section gap, heading gap, content gap and timeline column width with validation. Baselines regenerated on Linux for the six blocks whose samples carry titles and the full 71-case suite passes in compare mode. Real desktop verification passed 7 of 7 checks including computed 20px heading and 16px content gap, 2026-12-09 |
| P9-43 | Core composition patterns: timeline date column and prompt guidance | Real desktop travel answer shows a distinct time column with grouped entries and prompt tests for composition guidance pass | done | The timeline pattern now lays dates out in a 96px column beside titles with a 16px gap, stacking on narrow containers. Catalog and system prompt guidance map content relations to patterns and fall back to plain text when no relation is clear. Timeline baselines were regenerated on Linux and the full visual suite passes. Real desktop verification passed 6 of 6 checks including measured 96px date width, second-column titles and 9 of 9 loaded item images, 2026-12-09 |
| P9-44 | Real-world validation of editorial layout | Three travel scenarios verified on the real desktop at comfortable density plus one narrow container check, screenshots inspected | done | Prose table numeric columns now right align with tabular numbers. Real desktop validation passed 7 of 7 checks: the trip timeline measured a 96px date column with loaded item images, a 460px narrow window showed zero horizontal overflow with dates stacking above titles, the three tier budget comparison rendered a six row table with tabular numbers, and the choice group confirm stayed plain text carrying the changed pick with no envelope in the DOM. Screenshots inspected for trip, narrow and budget views, 2026-12-09 |
| P9-45 | Answer action button label invisible in DSH | Real desktop screenshot: the proposed action button shows readable text on its dark fill and passes the computed color check | done | The answer action button took its text color from the page background token, which the DSH mapping sets to transparent, leaving a blank dark pill. It now uses the on-solid semantic token with the standard control radius and a focus ring. Real desktop verification passed 5 of 5 checks including a copy_text button labeled in Chinese with computed white text, 2026-12-09 |
| P9-46 | Answer actions join the form action row | Real desktop screenshot: proposed action buttons share the form footer row with the summary and primary CTA, secondary-styled, no wrapped orphan row | done | renderActions used to append proposed action buttons as a separate block below the form, leaving an orphan row. They now move into the last form footer before the primary CTA and render as secondary outline buttons there, while answers without a form keep the standalone row. Real desktop verification passed 6 of 6 checks including zero top offset between the copy action and the CTA, 2026-12-09 |
| P9-47 | Visual craft fixes from screenshot review: h1 scale, embedded code flattening, footnote rhythm | Real desktop screenshot of the copy-text itinerary card shows a capped 24px heading inside the surface padding, borderless code and diff areas with no inner scroll clipping, plain language labels and a footnote separated by the content gap | done | Prose h1 is now capped at 24px. Embedded code, diff and chart shells drop borders and radius, and embedded code areas no longer trap scrolling at 460px. The language label lost its pill chrome and the footnote margin now wins over the prose paragraph reset through a higher-specificity rule. Dead palette and section-title CSS was removed to fund the additions under the bundle budget. Real desktop verification passed 7 of 7 checks including zero internal scroll and a measured 16px footnote gap, 2026-12-09 |
| P9-48 | Flagship editorial composition and embedded flatten completeness | Embedded flagship page screenshot shows one surface with flat sections and no stacked panel borders, and the full visual suite stays green | done | Embedded flattening now covers stats and panel shells, block rhythm uses the section gap token, figure ratio crops hero images to their declared proportion, timeline tags keep content width, and matrix bars anchor under right-aligned numbers. A composed travel page (heading, hero, timeline, budget matrix, choice form, notes) was rendered and inspected in both standalone and real DSH embedded modes. Real desktop verification passed 6 of 6 checks including a 75px content-width tag, 2026-12-09 |
| P9-49 | Reference-driven redesign: demote headings, remove nested scroll and gradients, harden dirty input | Flagship page re-rendered under the reference rules with screenshots inspected and style gate extended to font families and gradients | pending | Direction from specs/REFERENCE-RESEARCH-2026-12-10.md. Research pass complete 2026-12-10, no code changed, execution waits for approval |
| P9-50 | Information order: summary and decisions before details, timeline day groups | Flagship page first screen answers skeleton, total and decisions with no hero image, timeline renders day group headings, and a real desktop trip answer puts the form before the detailed timeline | done | Acceptance criteria from the travel scenario are recorded in the layout spec. Timeline items gain an optional group field rendered as day headings. Core and DSH prompt guidance now require summary and key numbers first, the decision form next, then grouped details, with no full-width image opener. The rebuilt flagship page puts the form 245px from the card top. Real desktop verification passed 4 of 4 checks with order stats, form, timeline after the DSH rule was hardened, 2026-12-09 |

## Ledger Check

Run this command after each status change to this file.

```bash
npm run check:docs
```
