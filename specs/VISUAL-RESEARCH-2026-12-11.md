# Visual research: sizing and rhythm from public design systems

Sources read this pass: the GOV.UK Design System type scale and
spacing pages, Material Design 3 type scale tokens, and the
reference chat platform UI guidelines already recorded in
REFERENCE-RESEARCH-2026-12-10.md.

## GOV.UK numbers (large screens)

- Type scale points pair size with line height: 48/50, 36/40,
  27/30, 24/30, body 19/25, small body 16/20.
- Every line height is a multiple of 5px. The page states this
  outright: a multiple-of-5 line-height grid creates consistent
  vertical rhythm and makes pages easier to scan.
- Body text is 19px, not 14px. Small body is 16px.
- Spacing scale: 5, 10, 15, 20, 25, 30, 40, 50, 60. Section-level
  gaps are 30 to 40px, not a uniform small step.

## Material Design 3 numbers

- Body large 16/24, body medium 14/20, body small 12/16.
- Title large 22/28, title medium 16/20 at weight 500, title
  small 14/20 at weight 500.
- Headline small 24/32, medium 28/36, large 32/40.
- Label large 14/20 at weight 500. Line heights are absolute
  and land on whole pixels (20, 24, 28, 32).

## What this means for us, measured

- Our prose body is 14px at line-height 1.6: 22.4px, a
  fractional rhythm that drifts against every 4px spacing step
  below it. Reference systems either use 16px+ body text or
  absolute line heights that land on the spacing grid.
- Our panel headings are 17px at 1.35: 22.95px, off-grid in
  the same way. Material title medium is 16/20.
- Our section gap is a flat 28px everywhere. Reference spacing
  scales jump (20, 30, 40), which is what creates rhythm
  contrast between groups and sections.

## Changes adopted (P9-53)

1. Base body size 16px with line-height 1.5 (24px exactly).
   Hosts that mandate 14px (DSH) override the size token and
   get 21px lines automatically.
2. Panel titles move to 16px/20px at weight 600.
3. Prose headings get absolute line heights on the 4px grid:
   h1 24/32, h2 20/28, h3 17/24, h4 15/20.
4. Section gap becomes 32px comfortable (40 spacious scale in
   density presets), matching the coarser reference steps.
5. All baselines regenerate on Linux because the standalone
   base size changed; DSH is re-verified on the real desktop.
