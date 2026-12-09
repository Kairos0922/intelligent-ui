# Competitive landscape (verified 2026-12-09)

Sources checked directly: npm registry pages and the AI SDK
documentation site. Claims without a fetched source are marked
unverified.

## Vercel json-render chat

- Package @json-render/chat 0.24.0, Apache-2.0, published within
  hours of the check, 624,696 weekly downloads (npm page).
- Model picks components from a Zod-backed catalog; one spec
  renders natively on every Chat SDK adapter: Slack Block Kit,
  Teams Adaptive Cards, Discord and others.
- Component set is deliberately small: Card, Section, Text,
  Fields, Table, Chart, Divider, Image, Actions.
- Streaming edits the posted card in place; platform caps are
  enforced with validation errors the model can repair.
- Distribution is the moat: Vercel's Chat SDK installed base,
  not rendering quality. Native cards cannot host interactive
  inputs, so forms and local state are out of scope there.

## Vercel AI SDK generative UI

- Documented pattern: tool call results mapped by hand-written
  React components in useChat message parts.
- Strength is ecosystem: every AI SDK app can do generative UI
  today with typed tools. Weakness by design: every tool needs
  a hand-built component, and there is no cross-host spec.
- We already ship an ai-sdk adapter package, so this is a
  channel rather than a pure competitor.

## OpenUI (Thesys)

- User-reported today: React components with Zod props, a tiny
  composition DSL, streamed patches, roughly half the output
  tokens of A2UI and JSON-render in their benchmark.
- Not independently verified in this pass (registry page fetch
  failed). Treat token-efficiency claims as vendor numbers
  until reproduced on our own bench tasks.

## Where intelligent-ui stands

- Unique: host-embedded interactive surfaces with local state,
  confirmation flows, hidden action channel and trust envelope,
  verified on a real desktop host. Neither competitor above
  ships interactive in-chat forms with local state.
- Weak: distribution. One verified host (DSH desktop), no
  Slack or Teams adapter, no npm publish yet, and visual
  quality that only recently became systematic.
- Token efficiency: our compact line format measured against
  hosted models in P9-27; a head-to-head against OpenUI style
  DSL on the same bench is the honest next measurement.

## Strategy from this

1. Win on interactive depth inside real hosts, not on card
   rendering breadth.
2. Ship distribution: npm publish and an MCP Apps or Chat SDK
   style adapter beat more components.
3. Keep visual quality gated by baselines; competitors win
   screenshots on day one because their surfaces are native.
