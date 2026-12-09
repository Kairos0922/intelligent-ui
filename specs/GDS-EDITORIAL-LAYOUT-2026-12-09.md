# GDS Editorial Layout and Composition (2026-12-09)

Adopted baseline. Layout is meaning: content relations decide the
composition pattern, the SDK decides the layout, and the model
supplies content and semantic structure only. Visual quality and
communication quality are verified separately on real content in
the real host container.

## Layers

1. Semantic structure: time order, hierarchy, comparison, choice,
   process, grouping. Decided by the model payload.
2. Editorial composition: header, story, timeline, comparison,
   choice group, data display, process flow, notes.
3. Visual craft: typography, spacing rhythm, grid proportion,
   color, image direction, surfaces.
4. Interaction: selection, confirmation, focus, disabled states.
   Interaction never breaks the reading structure.
5. Rendering and theme: light and dark, density, responsive
   composition, host overrides.

## Layout tokens

Page padding inline 20px at comfortable density (16 compact,
24 spacious). Grid gap 16px on a logical 12 column grid. Section
gap 28px comfortable. Content gap 16px. Heading gap 8px.
Timeline date column 96px, stacking above content on narrow
containers. The host may override layout through the theme layout
group. Density changes spacing only, never type hierarchy or the
40px hit-area floor.

## Section

A section is eyebrow, heading, description, content, footer.
It is flat by default: no border, no background. Headed blocks
(chart, stats, timeline, calendar, matrix, code, diff, fileTree,
formula, flashcards) share one section head: an 11px letterspaced
eyebrow, a 20px semibold heading, a 13px muted description, then
the content gap.

## Composition map

Time order uses the timeline pattern. Horizontal comparison uses
matrix or table with right aligned tabular numbers. Choice uses
the form choice group with name, price and note columns. Trends
use charts. Summaries use big number data display. Steps use
process flow with visible connectors. Notes stay quieter than
the body and never become standalone cards. When the relation is
unclear, the SDK falls back to a plain stack.

## Roadmap

Phase 1 layout foundation (P9-42). Phase 2 core patterns with
the timeline date column (P9-43). Phase 5 real world validation
on travel content (P9-44). Visual craft rules from the layout
spec (image ratios, rhythm variation) apply inside those phases
through the existing token gate and screenshot baselines.
