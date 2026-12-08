/**
 * Host theme API (P9-40). Hosts override five parameter groups — colors,
 * typography, shape, density, mode — without touching component structure.
 * resolveTheme turns a GUITheme into CSS variable assignments for the
 * semantic layer; explicit per-variable tokens passed by the caller win.
 */
export type GuiDensity = "compact" | "comfortable" | "spacious";

export interface GUITheme {
  mode?: "light" | "dark" | "auto";
  colors?: {
    accent?: string;
    textPrimary?: string;
    textSecondary?: string;
    textTertiary?: string;
    surfacePage?: string;
    surfaceCard?: string;
    surfaceSubtle?: string;
    borderSubtle?: string;
    borderDefault?: string;
    actionPrimary?: string;
    actionPrimaryText?: string;
  };
  typography?: {
    fontFamily?: string;
    baseFontSize?: string;
    lineHeight?: number;
  };
  shape?: {
    radiusCard?: string;
    radiusControl?: string;
    radiusTag?: string;
  };
  density?: GuiDensity;
}

const DENSITY_SCALE: Record<GuiDensity, string> = {
  compact: "0.92",
  comfortable: "1",
  spacious: "1.12",
};

/** Resolve a host theme into semantic CSS variable assignments. */
export function resolveTheme(theme: GUITheme = {}): Record<string, string> {
  const out: Record<string, string> = {};
  const colors = theme.colors ?? {};
  if (colors.accent) {
    out["--iui-accent"] = colors.accent;
    out["--iui-focus"] = colors.accent;
  }
  if (colors.textPrimary) out["--iui-text"] = colors.textPrimary;
  if (colors.textSecondary) out["--iui-muted"] = colors.textSecondary;
  if (colors.textTertiary) out["--iui-subtle"] = colors.textTertiary;
  if (colors.surfacePage) out["--iui-bg"] = colors.surfacePage;
  if (colors.surfaceCard) out["--iui-surface"] = colors.surfaceCard;
  if (colors.surfaceSubtle) out["--iui-hover"] = colors.surfaceSubtle;
  if (colors.borderSubtle) out["--iui-border"] = colors.borderSubtle;
  if (colors.borderDefault) out["--iui-border-strong"] = colors.borderDefault;
  if (colors.actionPrimary) {
    out["--iui-button-primary-bg"] = colors.actionPrimary;
    out["--iui-solid"] = colors.actionPrimary;
  }
  if (colors.actionPrimaryText) {
    out["--iui-button-primary-text"] = colors.actionPrimaryText;
    out["--iui-on-solid"] = colors.actionPrimaryText;
  }
  const typography = theme.typography ?? {};
  if (typography.fontFamily) out["--iui-font"] = typography.fontFamily;
  if (typography.baseFontSize) out["--iui-font-size"] = typography.baseFontSize;
  if (typeof typography.lineHeight === "number") {
    out["--iui-line-height"] = String(typography.lineHeight);
  }
  const shape = theme.shape ?? {};
  if (shape.radiusCard) out["--iui-radius-lg"] = shape.radiusCard;
  if (shape.radiusControl) out["--iui-radius-md"] = shape.radiusControl;
  if (shape.radiusTag) out["--iui-radius-sm"] = shape.radiusTag;
  const density = theme.density ?? "comfortable";
  out["--iui-density-scale"] = DENSITY_SCALE[density] ?? DENSITY_SCALE.comfortable;
  return out;
}
