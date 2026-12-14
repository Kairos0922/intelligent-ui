# Visual quality report: measured before and after (2026-12-11)

Method: scripts/audit-visual.mjs counts defect classes in the
core stylesheets. The before column is measured on revision
85b6ab7 (before the redesign sequence) with the same script and
the same formulas. The composite defect index weights off-grid
spacing tokens and raw hex colors at 1 each, ramp excess sizes
and radii at 10 each, extra font stacks and gradients at 25
each, raw shadows at 10 each, and contrast failures at 10 each.

| Metric | Before (85b6ab7) | After (P9-55) |
| --- | ---: | ---: |
| Distinct font sizes | 21 | 8 |
| Distinct literal radii | 15 | 1 |
| Raw hex colors in components | 35 | 0 |
| Non-token font stacks | 2 (Arial, Georgia) | 0 |
| Spacing tokens off the 4px grid | 168 of 332 (49% on-grid) | 0 of 320 (100% on-grid) |
| Gradients | 2 | 0 |
| Raw (non-token) shadows | 5 | 0 |
| Contrast failures (WCAG AA, 7 pairs x 2 themes) | 2 | 0 |
| Composite defect index | 588 | 0 |

Every defect class the audit defines now measures zero. That is
the strongest honest form of the improvement claim: these
classes are eliminated, not reduced. Aesthetic quality beyond
these classes (proportion taste, content quality from the host
model) is not measured by this index and is not claimed here.

Behavioral measurements from the same period, for context:

- Form position in the travel answer flagship: about 1400px
  from the card top before the information-order work, 245px
  after (P9-50, measured in browser).
- Option and button hit areas: 48px and 44px at comfortable
  density, at or above the 40px floor everywhere audited.
- Horizontal overflow at a 460px container: 0px (P9-44).

Reproduce: node scripts/audit-visual.mjs prints the current
numbers as JSON. For the before column, extract the two CSS
files from revision 85b6ab7 into a directory and pass it as the
script argument.

## Rendered audit (P9-57)

The stylesheet audit cannot see what the browser paints, so a second
gate renders every catalog block in light and dark and measures the
DOM. Spec: `tests/rendered-audit.spec.ts`. It composites the real
foreground over the effective background (including translucent
layers and opacity), applies the WCAG AA threshold for the text size,
checks interactive hit areas against a 40px floor, and checks block
overflow. Results land in `test-results/rendered-audit.json`.

| Metric | Before P9-57 | After P9-57 |
| --- | ---: | ---: |
| Block/theme pairs audited | 66 | 66 |
| Visible text runs measured | 485 | 485 |
| Contrast failures (WCAG AA) | 19 | 0 |
| Hit areas below 40px | 24 | 0 |
| Interactive pairs, minimum target | 20px | 40px |
| Horizontal overflow | 0 | 0 |

Two defects were invisible to the count but visible in the recorded
screenshots: the steps bicycle rendered no strokes because its color
variable was scoped to the standalone bike block, and light-theme map
pins rendered transparent because their colors were only defined in
the dark block. Both are fixed and covered by the regenerated
baselines.

Reproduce: `npm run audit:rendered` (starts the dev server through the
Playwright config).

## Brand-reference pass (P9-58, 2026-12-13)

The reference analysis is in
`BRAND-REFERENCE-PRINCIPLES-2026-12-13.md`. This pass changed the design
language rather than adding block-level patches. The measured effect:

| Metric | Before 2224701 | After P9-58 |
| --- | ---: | ---: |
| Stylesheet defect index | 0 | 0 |
| Static contrast failures (14 checks) | 0 | 0 |
| Minimum contrast across both themes | 4.72:1 | 6.10:1 |
| Rendered contrast failures (66 pairs) | 0 | 0 |
| Rendered hit areas below 40px | 0 | 0 |
| Rendered horizontal overflow | 0 | 0 |
| Transition declarations | 5 | 7 |
| Active-state declarations | 1 | 2 |
| Focus-visible declarations | 19 | 4 declarations, global fallback plus specific overrides |
| Reduced-motion guard | absent | present |
| Primary action fill | neutral ink | accent |
| Selection fill | neutral ink | accent |
| Primary action radius | 8px | pill |

The rendered audit is `npm run audit:rendered`. The painted interaction
contract is `tests/design-rules.spec.ts`: it checks a pill primary action,
44px height, accent fill, 4.5:1 label contrast, non-zero transition, active
transform, focus ring and reduced-motion removal. The stylesheet counts come
from `npm run audit:visual`.

This pass does not measure taste, content quality or ten-second preference.
Those remain unproven until a human panel and real host pages are used.
