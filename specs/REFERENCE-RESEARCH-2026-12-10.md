# Reference research: inline card rules from real platforms (2026-12-10)

Sources fetched and read this pass: the reference chat platform Apps SDK UI
guidelines, the Slack Block Kit card and section references, and
the json-render catalog page. Numbers below are quoted from those
pages, then measured against our flagship composition.

## Reference platform inline cards (published guidelines)

- Title only when the card is document-based or has a parent
  item. Most cards carry no heading at all.
- At most two actions per card, one primary CTA, placed at the
  bottom. Primary actions only.
- No deep navigation inside a card: no tabs, no drill-ins.
- No nested scrolling. Cards auto-fit their content height.
- Typography: inherit the system font stack, limit font size
  variation as much as possible, prefer body and body-small.
  Hierarchy comes from weight and spacing, not from many sizes.
- Color: system colors for text, icons and dividers. Brand
  color only on accents, badges and the primary button.
  No custom gradients. Never recolor text-area backgrounds.
- Imagery must follow enforced aspect ratios.
- Carousels: image always present, title present, metadata at
  most two to three lines, one CTA per item, three to eight
  items, consistent hierarchy across items.

## Slack Card block (published reference)

- Structure budget: hero image on top, icon plus title plus
  subtitle, body capped at 200 characters, subtext capped at
  200 characters, actions at the bottom.
- Actions: maximum three buttons, right aligned, primary style
  furthest right. Danger style goes furthest left.
- Section fields render as a compact two-column grid, maximum
  ten fields. Brevity is enforced by the platform, not by taste.

## json-render catalog lessons

- Card is for forms and content boxes, explicitly not for page
  headers. Sections and cards are different jobs.
- Heading is its own component with explicit levels h1 to h4.
  The model chooses a level; free markdown headings inside
  paragraphs are not part of the contract.
- Button variants are exactly three: primary solid, outline,
  secondary muted fill.
- Image degrades to a styled placeholder box with alt text, so
  a missing image never renders as a broken frame.

## Measured against our flagship page

| Rule | Reference | Ours today |
| --- | --- | --- |
| Heading usage | Rare, title only for documents | 20px panel title on nearly every block |
| Font sizes per card | Body and body-small preferred | 20 / 15 / 14 / 13 / 12 in one answer |
| Actions per card | Max two, one primary | Form CTA plus footer actions (now capped) |
| Nested scrolling | Forbidden | Fixed for embedded code; standalone still traps at 460px |
| Gradients | Forbidden | Travel pass header uses a gradient |
| Image ratios | Enforced | Fixed for figure via ratio prop; timeline thumbs 4:3 |
| Body length | Slack caps card body at 200 chars | No cap; walls of text stay walls |
| Markdown headings | Heading is a typed component | Model-written hashes render as literal text |

## Legacy violations found by grep, not by taste

- Formula typography still uses a Georgia serif stack.
- Map surfaces still specify Arial.
- Pass buttons still use a 999px pill radius.
- The style gate checks sizes, radii, hex and shadows, but not
  font families or gradient use, which is how the above stayed
  green.

## Redesign direction proposed from this evidence

1. Demote headings: panel titles drop from 20px to the heading
   scale used sparingly (17px), and body text carries the page.
   Eyebrow plus title only where a section truly starts.
2. Remove nested scrolling everywhere, including standalone
   code and diff blocks. Chat scrolls; cards do not.
3. Remove gradients and pill chrome; one button radius.
4. Harden dirty input: promote leading markdown hashes in
   prose to real headings, cap long bodies with a quiet
   continuation treatment, and never render broken image
   frames (placeholder box instead).
5. Extend the style gate to font families and gradients so the
   rules above cannot regress silently.
6. Rebuild the flagship composition under these rules and
   re-baseline. No new blocks in this pass.

Status: research only. No code changed in this pass. Execution
is ledgered as P9-49 and waits for approval.
