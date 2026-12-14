# Brand reference principles and the Quiet Signal direction

Status: implemented slice P9-58. This document supersedes the palette,
primary-action, radius and motion rules in
`VISUAL-SPEC-EDITORIAL-2026-12-08.md`.

The goal is not to paste eleven brand skins onto the SDK. The goal is to
extract one reusable principle from each reference and turn it into a rule
that the default blocks can follow without host-specific art direction.

## Method

- Public pages were measured on 2026-12-13 with Playwright 1.65 in Chrome at
  1440x900, `en-US`, `domcontentloaded` plus 3.5 seconds.
- Values are computed styles from the first visible element that matched the
  role. Consent layers are noted where they obscured a page.
- Aesop blocked automated access with a security challenge. Its evidence is
  the public brand record (minimal Optima wordmark, understatement, local
  store materials, no discount advertising), not computed site styles.
- Measurements are a sample, not a complete design-system audit. They are
  used to derive rules, not to clone a page.

## Evidence to principle

| Reference | Measured sample | Principle we keep | What we reject |
| --- | --- | --- | --- |
| Spotify | Premium page: 128px/900 display type, 16px body, 48px pill action, black field, `#1ed760` signal, outline secondary action | One saturated signal on a quiet field, reserved for the action that matters | The exact green and the music-brand mood |
| Apple | 17px/25 body, 56px/60 heading, 44px pill buttons, 160-320ms transitions | Motion explains a state change, hit areas stay generous, type gets optical tracking | Product photography and launch-page theatre |
| Duolingo | 32px/700 heading, 50px rounded action, 12px radius, 0.2-0.4s motion. Their design writing asks for fewer styles and whitespace instead of extra containers | One next action, visible progress, friendly feedback, space before boxes | Character illustration, gamified badges, celebratory noise |
| Linear | 16px/24 body, 44px/44 heading, 40px pill action, 0.15s transitions | Dense information, fast response, low chrome, crisp hierarchy | Dark product-app styling as a universal default |
| Pentagram | 19px/25 body and heading, one type size, precise grid and captions | Type is the layout. Few sizes, strong scale contrast, exact captions | The all-one-size editorial page for dense data |
| Muji | 16px/25.6 body, white field, thin rules, large product images, little decoration | Emptiness and material honesty. Remove decoration that carries no meaning | Retail catalogue density and lifestyle photography |
| Airbnb | 14px/20 body, 28px/40 heading, 100px pill search and filter controls | Search and filter state stay visible, with a clear reset | Coral brand colour and marketplace chrome |
| Aesop | Minimal Optima wordmark, understated stores, brass and ceramic, local relevance, no discount advertising | Warm neutral material, art direction through restraint, host adaptation | Apothecary nostalgia and luxury exclusivity |
| Notion | 16px/24 body, 80px/80 display, 44px black pill action, 0.15-0.2s transitions | Calm modular blocks, tabular data, actions that read as one system | The blank-canvas dashboard as a metaphor for every task |
| Stripe | 48px/55 heading at 300 weight, -0.96px tracking, 48px action, 0.3s transitions, precise diagrams | Claim, proof and action before detail. Diagrams carry information | Gradient mesh decoration and financial-industry styling |
| Framer | 54px/54 heading, -2.16px tracking, 30px controls, spring-like response | Interaction is responsiveness. Press and hover feedback are part of the design | Constant ambient motion and demo-reel effects |

## Synthesis: Quiet Signal

1. **A quiet field.** Warm paper, ink text, one signal colour. Most surfaces
   are neutral. Colour is not decoration.
2. **One signal.** The primary action and the current selection share one
   saturated fill. Nothing else uses it. Secondary actions use a hairline or a
   quiet surface.
3. **Type does the work.** A small type ramp, tight display tracking, tabular
   numerals. Hierarchy comes from size, weight and space, not from boxes.
4. **Space before boxes.** Gaps, alignment and hairlines group content first.
   A container must carry meaning before it gets a border.
5. **Motion confirms.** A press is 90ms. A state change is 140-200ms. A panel
   enters in 240ms. Movement uses transform and opacity only. Reduced motion
   removes it.
6. **State is visible.** Hover, focus, active, selected and disabled states
   exist for every control, and focus is never invisible.
7. **Content first.** A first screen answers the question, shows the key
   numbers and offers the next action before it shows detail.
8. **Adapt, do not clone.** Host tokens win. No brand asset, wordmark or
   trademark colour is used.

The SDK signal is cobalt, not Spotify green. Green is already the success
semantic in agent interfaces. Copying the hue would collapse "action" and
"success" into one signal. The portable principle is a single high-chroma
signal against a neutral field, not a specific brand colour.

## What changed in this slice

### Warm paper and cobalt signal

- Cool neutral scale replaced with a warm paper scale:
  page `#f7f4ed`, surface `#fffdf8`, text `#1b1916`, muted `#625b50`,
  border `#e4ded1`.
- Accent moved from muted blue `#2f66b8` to cobalt `#1d4ed8`.
- Dark theme uses warm black `#11100e` and a light cobalt `#94b4ff`.
- Muted text contrast on the page rose from 4.72:1 to 6.10:1.
- Dark muted contrast rose to 11.44:1.
- The chart signal now follows the accent scale instead of a separate blue.

### Action hierarchy

- `--iui-button-primary-bg` now resolves to `--iui-accent`, not neutral ink.
- `--iui-solid` now resolves to the same signal, so selected tabs, checked
  boxes and selected calendar days use the action language instead of a
  separate ink fill.
- Primary form actions are pills (`--iui-radius-pill`), 44px high, matching
  the measured Apple, Spotify, Linear, Notion and Airbnb control language.
- Solid, answer and outline buttons share the pill language. The travel pass
  keeps compact ticket controls at the 40px hit-area floor.
- The pass accent now follows the theme signal instead of a hard-coded blue.
- Hover darkens through `color-mix` rather than mixing the fill with itself.

### Motion and state

- Duration steps: 90ms press, 140ms fast, 200ms normal. The block entry uses
  240ms.
- Easings: standard `cubic-bezier(0.2, 0, 0, 1)`, emphasized
  `cubic-bezier(0.16, 1, 0.3, 1)`, spring `cubic-bezier(0.34, 1.4, 0.64, 1)`.
- Every button now gets background, border, colour and scale transitions.
- Active press scales buttons to 0.98 through the independent `scale` property,
  so translated map markers keep their position.
- A global focus-visible rule covers links, buttons, inputs, selects,
  textareas, summaries and explicit tab stops.
- A reduced-motion media query removes animation and transition.
- Block entry motion changed from 260ms `translateY(6px)` to 240ms
  `translateY(4px)` with the emphasized curve.

### Type detail

- Prose h1 tracking is -0.02em and h2 tracking is -0.012em.
- Card titles carry -0.01em tracking.
- Stat values use tabular numerals and -0.035em tracking.

## Measured effect

Before means the tree at `2224701`. After means this slice.

| Check | Before | After |
| --- | --- | --- |
| Stylesheet defect index | 0 | 0 |
| Static contrast checks (light/dark) | 0 failures, light minimum 4.72:1 | 0 failures, light minimum 6.10:1 |
| Rendered audit | 66 block/theme pairs, 0 contrast, 0 target, 0 overflow | 66 block/theme pairs, 0 contrast, 0 target, 0 overflow |
| Transition declarations | 5 | 7 declarations, one universal button rule |
| Active-state declarations | 1 | 2 declarations, one universal press rule |
| Focus-visible declarations | 19 | 4 declarations, global fallback plus specific overrides |
| Reduced-motion guard | none | present |
| Primary action fill | neutral ink | accent |
| Selection fill | neutral ink | accent |
| Primary action radius | 8px | pill |
| Primary action contrast | 15.5:1 | 6.7:1 |

The interaction contract in `tests/design-rules.spec.ts` checks the painted
default, not the stylesheet text: pill radius, 44px height, accent fill,
4.5:1 label contrast, non-zero transition, a forced active transform, a
forced focus ring and a reduced-motion transition near zero.

## Deferred, with reasons

- **Filter bar.** Airbnb's search and filter language is still missing as a
  first-class block. The map select and chips are not a replacement. This
  needs a schema, action contract and renderer, not only CSS.
- **Empty-state action.** Duolingo's one-next-action principle is not yet
  applied to empty blocks. Those blocks need a host action, so this is a
  contract change.
- **Property rows.** Notion's inline property model would improve dashboards,
  but the current table block is already close and a new block would expand
  the catalog.
- **Art-direction presets.** Aesop and Pentagram suggest warm image presets
  and caption hierarchy. These belong in a host theme preset, not in block
  defaults, because the host owns media and brand.
- **Landing composition.** Stripe's claim-proof-action sequence is already
  reflected in the travel information order. A reusable landing block is a
  larger product decision.

## What this does not prove

The numbers prove defect reduction and state coverage. They do not prove
taste, content quality, brand recall or a ten-second preference. Those need
a human panel and real host pages. The pass is a base direction, not a claim
that every block is now art-directed.
