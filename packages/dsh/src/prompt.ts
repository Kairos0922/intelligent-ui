import { buildSurfacePrompt } from "@intelligent-ui/core";
import { DSH_ACTIONS, DSH_SANDBOX_PROFILES, DSH_TOOL_NAME } from "./manifest.js";

const DSH_HOST_RULES = `Host rules for DeepSeek Harness:
- Prefer a normal Markdown answer for explanations and simple static comparisons. Use ${DSH_TOOL_NAME} when editable inputs, repeated exploration, or a custom layout materially helps the user. Send the complete surface in one call; only retry when the tool reports diagnostics.
- Each call contains the complete surface source. Never send patches or deltas. The host may render valid partial source while the call is still streaming.
- Local state updates stay inside the surface. Declared actions are proposals; the host decides whether to execute them.
- Sandbox (L3) is not enabled in this host. Do not use <Sandbox>.
- Markdown links must use absolute https URLs; other link targets are rendered as plain text. Use inline data:image URLs only for Image; remote image URLs are blocked.`;

export const SURFACE_PROMPT = buildSurfacePrompt({
  actions: DSH_ACTIONS,
  sandboxProfiles: DSH_SANDBOX_PROFILES,
});

export const DSH_SYSTEM_PROMPT = `${SURFACE_PROMPT}\n\n${DSH_HOST_RULES}`;

export const DSH_TOOL_DESCRIPTION = `Render one complete IUI-2 interactive answer surface inline in the conversation. Pass the complete source string in \`source\`. The host can render valid partial source while arguments stream and replaces it with the complete surface. Follow the IUI-2 authoring instructions in the system prompt. The host renders the surface in a tool row and keeps action execution and permissions under host control.`;
