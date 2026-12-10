# Deep visual research: what reference cards actually look like

Evidence basis: the reference platform inline-card layout diagram
and phone examples, plus the Slack section example. Diagram
pixels are read at roughly 2x; CSS values below are the rendered
equivalents, stated as ranges where the diagram is ambiguous.

## Reference platform inline cards, measured from the layout diagram

- Card surface: white on a grey chat background, large radius
  (about 16-20px at CSS scale), no visible border. Separation
  comes from surface contrast alone.
- Media bleeds edge to edge. Map and photo cards touch the card
  edges; only the radius clips them. Nothing is inset.
- List rows: square-ish thumbnails about 40px with roughly 10px
  radius, name in semibold, one grey metadata line underneath,
  and a right-aligned grey trailing value. Rows are separated
  by full-width hairlines that run edge to edge.
- Body copy stops at three lines with an ellipsis. Metadata is
  capped at two to three lines in carousels by the guidelines.
- The place card packs title, rating badge, address, three-line
  body, then one full-width pill primary action with margins on
  both sides. The badge is a soft-tinted circle, the only color
  besides the button.
- Type hierarchy is compressed: card title about 17px semibold,
  row names about 15px semibold, metadata 13px grey, body 15px
  regular. Two weights and roughly three sizes carry the page.
- Expansion is explicit: a plus affordance in the title row and
  a show-more footer row, instead of dumping every item.

## Slack section example, measured

- No boxes at all. Text, then a two-column field grid with bold
  labels over regular values, generous line spacing, whitespace
  doing all the grouping.
- Platform caps do the editorial work: section text 3000 chars,
  card body 200 chars, subtext 200 chars, actions max three
  right-aligned with primary furthest right.

## json-render web catalog, from fetched text

- Card is explicitly not for page headers; sections and cards
  are different jobs.
- Buttons have exactly three variants: solid primary, outline,
  muted secondary.
- Heading is a typed component with explicit levels, never
  markdown text parsed at render time.
- Missing images render a styled placeholder with alt text.

## Generalized rules that survive host differences

1. Media bleeds to the surface edge; content insets, imagery
   does not.
2. List separation is one hairline per row, full width, no
   per-row boxes.
3. Type hierarchy compresses to two weights and about three
   sizes; size is not the hierarchy tool, weight and color are.
4. One accent moment per card: the primary action or one badge.
5. Length is capped somewhere: by the platform, the component,
   or the prompt contract. Unbounded text breaks every layout.
6. Radius and button shape follow the host (reference-platform pills,
   Slack small radii, DSH medium radii). Structure does not.

## Our deviations, measured on the flagship page

- Figure images sit inset inside padding like framed pictures;
  references bleed them. (Fixed in P9-54 for embedded surfaces.)
- Panel titles at 16px after P9-53 are close, but prose h2 at
  20px plus card titles plus option names still stacks four
  sizes in one answer where references use three.
- Timeline thumbnails are 76x57 rectangles; reference list
  thumbs are near-square 40px. Our row rhythm is heavier.
- No length caps anywhere: a 30-item packing list and a full
  scroll of timeline items are both legal output today.
- Heading-as-markdown is now neutralized (P9-49), but the
  typed-component contract (explicit heading levels in the
  payload) is still only approximated by p ops.

## Adopted for P9-54

- Embedded figures bleed to the surface edges with the surface
  radius clipping the top corners, caption padded back in.
- Timeline thumbnails move to 64px wide with a 4:3 ratio kept
  by the date column (reference list density, still above the
  legibility floor for place recognition).
- Everything else from the deviation list waits for the
  length-cap and heading-contract design, which changes the
  model contract and is ledgered separately.
