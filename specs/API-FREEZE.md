# API Freeze Review (2026-12-06)

Version under review: 0.2.2 (all six workspace packages).
Reviewer: optimization ledger tasks P0 to P8.
After this review, API changes need a new review entry.

## Entry Points

Two core entries stay separate by design:

- `packages/core/dist-lib/index.js` (57 runtime exports)
- `packages/core/dist-lib/agent.js` (76 agent exports)

Prompt helpers live only in the agent entry. Runtime mounting
helpers live only in the index entry. Shared helpers live in both.

## New API Since the Source 0.2.2 Release

- `DEMOTED_BLOCK_TYPES` (catalog, agent, index entries)
- `BLOCK_PRESETS`, `presetPromptBlocks` (agent entry)
- `createDayPlanTaskStorage`, `createJsonStorageAdapter`,
  `createMemoryStorageAdapter` (agent and index entries)
- `surfaceLinkFor`, `parseSurfaceLink`, `isSurfaceId`,
  type `SurfaceRef` (agent and index entries)
- `dayPlanTaskFreshnessBadge`, type `DayPlanTaskFreshness`
  (agent and index entries)
- `confirmationRequirement`, `findConfirmationRequirement`
  (agent and index entries)
- `personalAgentManifest`, `dataAnalysisManifest`,
  `travelManifest` (agent and index entries)
- `taskFreshness` option on `IntelligentUIOptions` (index entry)
- Optional `taskFreshness` on the day plan host interface
- `createBackendDayPlanStorage` in the DSH package

## Behavioral Changes Since the Source Release

- Default prompt blocks drop from 33 to 29 types.
- Demoted types: collage, rtHero, mediaRow, bike.
- Prompt heading counts follow the selected block count.
- `selectPromptBlocks()` default length is now 29.
- Explicit include still selects demoted blocks.
- Catalog length stays 33. Registry entries stay intact.
- Compiler feed and extractor use cursor buffering.
- Partial chunks no longer schedule scroll work.
- Validator behavior is unchanged by the lint fixes.
- Spike evaluation delegates to core presentability logic.

## Breaking Change Assessment

- No export was removed from either core entry.
- No export was renamed. No signature was narrowed.
- The prompt block count change is behavioral, not structural.
  Hosts that hardcode 29 or 33 in their own text must update.
- Blocked irreversible actions remain blocked as before.
- Storage envelope version starts at "1" for new adapters.

## Open Items Before Publish

- User confirms the npm scope `@intelligent-ui` ownership.
- User confirms publish credentials for the release machine.
- User confirms version 0.2.2 or requests a bump.
- Registry install rehearsal must pass (task P8-03).
- No API change lands after this freeze without a new entry.

## Freeze Statement

The API surface above is frozen for the first npm publish.
Bug fixes that keep every signature and default above are
allowed. Anything else reopens this review before publish.
