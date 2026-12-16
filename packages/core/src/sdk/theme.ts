/**
 * GDS v1 theme engine (P9-41). Hosts override five parameter groups —
 * colors, typography, shape, density, borders — without touching
 * component structure, selection logic, or minimum hit areas.
 * Resolution order: foundation < base theme < density preset < host
 * overrides < explicit runtime tokens. Invalid override values are
 * skipped (fallback to defaults) and reported by validateTheme.
 */
export type ThemeMode = "light" | "dark" | "auto";
export type ThemeDensity = "compact" | "comfortable" | "spacious";
export type GuiDensity = ThemeDensity;
export type GuiMode = ThemeMode;
export type ArtDirectionName = "quietSignal" | "gallery" | "technical";

export interface GUITheme {
  mode?: ThemeMode;
  density?: ThemeDensity;
  /** Host art direction preset, resolved before the explicit theme fields. */
  artDirection?: ArtDirectionName;
  layout?: {
    pagePaddingInline?: string;
    gridGap?: string;
    sectionGap?: string;
    headingGap?: string;
    contentGap?: string;
    timelineColumnWidth?: string;
  };
  colors?: {
    accent?: string;
    textPrimary?: string;
    textSecondary?: string;
    textTertiary?: string;
    surfacePage?: string;
    surfaceCard?: string;
    surfaceElevated?: string;
    surfaceSubtle?: string;
    surfaceSelected?: string;
    borderSubtle?: string;
    borderDefault?: string;
    borderStrong?: string;
    actionPrimary?: string;
    actionPrimaryText?: string;
    link?: string;
    success?: string;
    warning?: string;
    danger?: string;
    info?: string;
  };
  typography?: {
    fontFamily?: string;
    fontFamilyMono?: string;
    baseFontSize?: string;
    lineHeight?: number;
    fontWeightMedium?: number;
    fontWeightSemibold?: number;
    /** Figure caption size. The range is 11px to 15px. */
    captionSize?: string;
    /** Figure caption letter spacing, for example 0.08em. */
    captionTracking?: string;
    /** Figure caption case. */
    captionTransform?: "none" | "uppercase";
  };
  shape?: {
    radiusCard?: string;
    radiusControl?: string;
    radiusTag?: string;
    radiusPopover?: string;
  };
  borders?: {
    width?: string;
    subtle?: string;
    default?: string;
    strong?: string;
    focus?: string;
    card?: string;
    shadow?: "none" | "low" | "medium" | "high";
  };
}

export interface DensityPreset {
  pagePaddingInline: string;
  contentGap: string;
  cardPadding: string;
  optionMinHeight: string;
  optionGap: string;
  groupGap: string;
  sectionGap: string;
  buttonHeight: string;
}

/** GDS density presets. Compact keeps the 40px hit-area floor. */
export const DENSITY_PRESETS: Record<ThemeDensity, DensityPreset> = {
  compact: {
    pagePaddingInline: "16px",
    contentGap: "8px",
    cardPadding: "12px",
    optionMinHeight: "40px",
    optionGap: "2px",
    groupGap: "16px",
    sectionGap: "16px",
    buttonHeight: "40px",
  },
  comfortable: {
    pagePaddingInline: "20px",
    contentGap: "16px",
    cardPadding: "16px",
    optionMinHeight: "48px",
    optionGap: "4px",
    groupGap: "24px",
    sectionGap: "32px",
    buttonHeight: "44px",
  },
  spacious: {
    pagePaddingInline: "24px",
    contentGap: "24px",
    cardPadding: "24px",
    optionMinHeight: "56px",
    optionGap: "8px",
    groupGap: "32px",
    sectionGap: "40px",
    buttonHeight: "48px",
  },
};

export interface ArtDirectionPreset {
  title: string;
  description: string;
  light: GUITheme;
  dark: GUITheme;
}

/**
 * Host art direction presets. Each preset carries a light and a dark value
 * set. A preset does not change block structure or the 40px hit-area floor.
 */
export const ART_DIRECTION_PRESETS: Record<ArtDirectionName, ArtDirectionPreset> = {
  quietSignal: {
    title: "Quiet Signal",
    description: "Warm paper neutrals, warm white surfaces, warm ink and a cobalt action signal.",
    light: {},
    dark: {},
  },
  gallery: {
    title: "Gallery",
    description: "Warm gallery neutrals, umber actions, tight corners and tracked captions.",
    light: {
      colors: {
        accent: "#6f5636",
        textPrimary: "#221f1a",
        textSecondary: "#655e54",
        textTertiary: "#6f675b",
        surfacePage: "#f4f0e7",
        surfaceCard: "#fffdf8",
        surfaceElevated: "#ffffff",
        surfaceSubtle: "#ece6da",
        surfaceSelected: "#ede4d5",
        borderSubtle: "#e9e2d5",
        borderDefault: "#d9cfbf",
        borderStrong: "#bdb09a",
        actionPrimary: "#6f5636",
        actionPrimaryText: "#fffdf8",
        link: "#6f5636",
        success: "#2e6b3d",
        warning: "#7d5200",
        danger: "#a32c21",
      },
      typography: {
        captionSize: "12px",
        captionTracking: "0.08em",
        captionTransform: "uppercase",
      },
      shape: {
        radiusCard: "4px",
        radiusControl: "4px",
        radiusTag: "2px",
        radiusPopover: "8px",
      },
    },
    dark: {
      colors: {
        accent: "#d2b48c",
        textPrimary: "#f4efe6",
        textSecondary: "#c9c0b3",
        textTertiary: "#b3a999",
        surfacePage: "#171513",
        surfaceCard: "#211e1a",
        surfaceElevated: "#2a2621",
        surfaceSubtle: "#2e2923",
        surfaceSelected: "#332a20",
        borderSubtle: "#302b24",
        borderDefault: "#463f35",
        borderStrong: "#685d4e",
        actionPrimary: "#d2b48c",
        actionPrimaryText: "#1b1814",
        link: "#d2b48c",
        success: "#7fc48f",
        warning: "#e0b25c",
        danger: "#f19a8e",
      },
      typography: {
        captionSize: "12px",
        captionTracking: "0.08em",
        captionTransform: "uppercase",
      },
      shape: {
        radiusCard: "4px",
        radiusControl: "4px",
        radiusTag: "2px",
        radiusPopover: "8px",
      },
    },
  },
  technical: {
    title: "Technical",
    description: "Cool document neutrals, crisp corners and tracked captions.",
    light: {
      colors: {
        accent: "#1d4ed8",
        textPrimary: "#17191c",
        textSecondary: "#5c626b",
        textTertiary: "#69707a",
        surfacePage: "#f5f6f7",
        surfaceCard: "#ffffff",
        surfaceElevated: "#ffffff",
        surfaceSubtle: "#eef0f2",
        surfaceSelected: "#e8efff",
        borderSubtle: "#e7e9ec",
        borderDefault: "#d5d9df",
        borderStrong: "#b8bec7",
        actionPrimary: "#1d4ed8",
        actionPrimaryText: "#ffffff",
        link: "#1d4ed8",
        success: "#1f6f43",
        warning: "#805600",
        danger: "#b42318",
      },
      typography: {
        captionSize: "12px",
        captionTracking: "0.04em",
        captionTransform: "uppercase",
      },
      shape: {
        radiusCard: "8px",
        radiusControl: "6px",
        radiusTag: "2px",
        radiusPopover: "12px",
      },
    },
    dark: {
      colors: {
        accent: "#9db9ff",
        textPrimary: "#f3f5f8",
        textSecondary: "#b8c0cc",
        textTertiary: "#98a2b0",
        surfacePage: "#101216",
        surfaceCard: "#181b21",
        surfaceElevated: "#222630",
        surfaceSubtle: "#242933",
        surfaceSelected: "#1b2946",
        borderSubtle: "#272c36",
        borderDefault: "#3a414d",
        borderStrong: "#586273",
        actionPrimary: "#9db9ff",
        actionPrimaryText: "#0f172a",
        link: "#9db9ff",
        success: "#6cc48c",
        warning: "#e5b45d",
        danger: "#ff9e92",
      },
      typography: {
        captionSize: "12px",
        captionTracking: "0.04em",
        captionTransform: "uppercase",
      },
      shape: {
        radiusCard: "8px",
        radiusControl: "6px",
        radiusTag: "2px",
        radiusPopover: "12px",
      },
    },
  },
};

const DENSITY_SCALE: Record<ThemeDensity, string> = {
  compact: "0.92",
  comfortable: "1",
  spacious: "1.12",
};

const SHADOWS: Record<string, string> = {
  none: "none",
  low: "var(--iui-shadow-1)",
  medium: "var(--iui-shadow-2)",
  high: "var(--iui-shadow-2)",
};

const COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\)|var\(--[\w-]+\)|[a-z]+)$/i;
const LENGTH_RE = /^\d+(\.\d+)?(px|rem|em)$/;
const TRACKING_RE = /^(0|\d+(\.\d+)?(px|rem|em))$/;

function isColor(value: unknown): value is string {
  return typeof value === "string" && COLOR_RE.test(value.trim());
}
function isLength(value: unknown): value is string {
  return typeof value === "string" && LENGTH_RE.test(value.trim());
}
function isTracking(value: unknown): value is string {
  return typeof value === "string" && TRACKING_RE.test(value.trim());
}
function isArtDirection(value: unknown): value is ArtDirectionName {
  return typeof value === "string" && value in ART_DIRECTION_PRESETS;
}

/** Validate a host theme. Returns human-readable problems; empty is valid. */
export function validateTheme(theme: GUITheme = {}): string[] {
  const problems: string[] = [];
  if (theme.mode !== undefined && !["light", "dark", "auto"].includes(theme.mode)) {
    problems.push(`mode "${String(theme.mode)}" must be light, dark or auto`);
  }
  if (theme.density !== undefined && !(theme.density in DENSITY_PRESETS)) {
    problems.push(`density "${String(theme.density)}" must be compact, comfortable or spacious`);
  }
  for (const [key, value] of Object.entries(theme.colors ?? {})) {
    if (value !== undefined && !isColor(value)) problems.push(`colors.${key} "${String(value)}" is not a valid color`);
  }
  const size = theme.typography?.baseFontSize;
  if (size !== undefined) {
    const px = Number.parseFloat(size);
    if (!isLength(size) || px < 11 || px > 24) {
      problems.push(`typography.baseFontSize "${size}" must be a length between 11px and 24px`);
    }
  }
  const lineHeight = theme.typography?.lineHeight;
  if (lineHeight !== undefined && (!Number.isFinite(lineHeight) || lineHeight < 1 || lineHeight > 2.2)) {
    problems.push(`typography.lineHeight ${String(lineHeight)} must be between 1 and 2.2`);
  }
  for (const [key, value] of Object.entries(theme.shape ?? {})) {
    if (value !== undefined && !isLength(value)) problems.push(`shape.${key} "${String(value)}" is not a valid length`);
  }
  for (const [key, value] of Object.entries(theme.layout ?? {})) {
    if (value !== undefined && !isLength(value)) problems.push(`layout.${key} "${String(value)}" is not a valid length`);
  }
  const borders = theme.borders ?? {};
  for (const key of ["subtle", "default", "strong", "focus", "card"] as const) {
    const value = borders[key];
    if (value !== undefined && !isColor(value)) problems.push(`borders.${key} "${String(value)}" is not a valid color`);
  }
  if (borders.width !== undefined && !isLength(borders.width)) {
    problems.push(`borders.width "${borders.width}" is not a valid length`);
  }
  if (borders.shadow !== undefined && !(borders.shadow in SHADOWS)) {
    problems.push(`borders.shadow "${borders.shadow}" must be none, low, medium or high`);
  }
  const captionSize = theme.typography?.captionSize;
  if (captionSize !== undefined) {
    const px = Number.parseFloat(captionSize);
    if (!isLength(captionSize) || px < 11 || px > 15) {
      problems.push(`typography.captionSize "${captionSize}" must be a length between 11px and 15px`);
    }
  }
  const captionTracking = theme.typography?.captionTracking;
  if (captionTracking !== undefined && !isTracking(captionTracking)) {
    problems.push(`typography.captionTracking "${captionTracking}" must be 0 or a positive length`);
  }
  const captionTransform = theme.typography?.captionTransform;
  if (captionTransform !== undefined && !["none", "uppercase"].includes(captionTransform)) {
    problems.push(`typography.captionTransform "${captionTransform}" must be none or uppercase`);
  }
  if (theme.artDirection !== undefined && !isArtDirection(theme.artDirection)) {
    problems.push(`artDirection "${String(theme.artDirection)}" must be quietSignal, gallery or technical`);
  }
  return problems;
}

function mergeTheme(base: GUITheme, override: GUITheme): GUITheme {
  return {
    ...base,
    ...override,
    colors: { ...(base.colors ?? {}), ...(override.colors ?? {}) },
    typography: { ...(base.typography ?? {}), ...(override.typography ?? {}) },
    shape: { ...(base.shape ?? {}), ...(override.shape ?? {}) },
    borders: { ...(base.borders ?? {}), ...(override.borders ?? {}) },
    layout: { ...(base.layout ?? {}), ...(override.layout ?? {}) },
  };
}

function applyArtDirection(theme: GUITheme, mode: "light" | "dark"): GUITheme {
  if (!theme.artDirection || !isArtDirection(theme.artDirection)) return theme;
  const preset = ART_DIRECTION_PRESETS[theme.artDirection];
  return { ...mergeTheme(mode === "dark" ? preset.dark : preset.light, theme), artDirection: undefined };
}

/** Resolve a host theme into semantic CSS variable assignments. Invalid values are skipped. */
export function resolveTheme(theme: GUITheme = {}): Record<string, string> {
  const mode = theme.mode === "dark" ? "dark" : "light";
  return resolveThemeValues(applyArtDirection(theme, mode));
}

function resolveThemeValues(theme: GUITheme): Record<string, string> {
  const out: Record<string, string> = {};
  const colors = theme.colors ?? {};
  const color = (value: string | undefined) => (isColor(value) ? value : undefined);
  const accent = color(colors.accent);
  if (accent) {
    out["--iui-accent"] = accent;
    out["--iui-focus"] = accent;
  }
  const textPrimary = color(colors.textPrimary);
  if (textPrimary) out["--iui-text"] = textPrimary;
  const textSecondary = color(colors.textSecondary);
  if (textSecondary) out["--iui-muted"] = textSecondary;
  const textTertiary = color(colors.textTertiary);
  if (textTertiary) out["--iui-subtle"] = textTertiary;
  const surfacePage = color(colors.surfacePage);
  if (surfacePage) out["--iui-bg"] = surfacePage;
  const surfaceCard = color(colors.surfaceCard);
  if (surfaceCard) out["--iui-surface"] = surfaceCard;
  const surfaceElevated = color(colors.surfaceElevated);
  if (surfaceElevated) out["--iui-elevated"] = surfaceElevated;
  const surfaceSubtle = color(colors.surfaceSubtle);
  if (surfaceSubtle) out["--iui-hover"] = surfaceSubtle;
  const surfaceSelected = color(colors.surfaceSelected);
  if (surfaceSelected) out["--iui-option-selected-bg"] = surfaceSelected;
  const borderSubtle = color(colors.borderSubtle);
  if (borderSubtle) out["--iui-border"] = borderSubtle;
  const borderDefault = color(colors.borderDefault);
  if (borderDefault) out["--iui-border-strong"] = borderDefault;
  const borderStrong = color(colors.borderStrong);
  if (borderStrong) out["--iui-control-border"] = borderStrong;
  const actionPrimary = color(colors.actionPrimary);
  if (actionPrimary) {
    out["--iui-button-primary-bg"] = actionPrimary;
    out["--iui-solid"] = actionPrimary;
  }
  const actionPrimaryText = color(colors.actionPrimaryText);
  if (actionPrimaryText) {
    out["--iui-button-primary-text"] = actionPrimaryText;
    out["--iui-on-solid"] = actionPrimaryText;
  }
  const link = color(colors.link);
  if (link) out["--iui-link"] = link;
  const success = color(colors.success);
  if (success) out["--iui-success"] = success;
  const warning = color(colors.warning);
  if (warning) out["--iui-warning"] = warning;
  const danger = color(colors.danger);
  if (danger) out["--iui-danger"] = danger;
  const info = color(colors.info);
  if (info) out["--iui-series-1"] = info;
  const typography = theme.typography ?? {};
  if (typeof typography.fontFamily === "string" && typography.fontFamily.trim()) {
    out["--iui-font"] = typography.fontFamily;
  }
  if (typeof typography.fontFamilyMono === "string" && typography.fontFamilyMono.trim()) {
    out["--iui-font-mono"] = typography.fontFamilyMono;
  }
  const sizePx = typography.baseFontSize ? Number.parseFloat(typography.baseFontSize) : NaN;
  if (isLength(typography.baseFontSize) && sizePx >= 11 && sizePx <= 24) {
    out["--iui-font-size"] = typography.baseFontSize;
  }
  if (
    typeof typography.lineHeight === "number" &&
    Number.isFinite(typography.lineHeight) &&
    typography.lineHeight >= 1 &&
    typography.lineHeight <= 2.2
  ) {
    out["--iui-line-height"] = String(typography.lineHeight);
  }
  const captionPx = typography.captionSize ? Number.parseFloat(typography.captionSize) : NaN;
  if (isLength(typography.captionSize) && captionPx >= 11 && captionPx <= 15) {
    out["--iui-caption-size"] = typography.captionSize;
  }
  if (isTracking(typography.captionTracking)) {
    out["--iui-caption-tracking"] = typography.captionTracking;
  }
  if (typography.captionTransform && ["none", "uppercase"].includes(typography.captionTransform)) {
    out["--iui-caption-transform"] = typography.captionTransform;
  }
  const shape = theme.shape ?? {};
  if (isLength(shape.radiusCard)) out["--iui-radius-lg"] = shape.radiusCard;
  if (isLength(shape.radiusControl)) out["--iui-radius-md"] = shape.radiusControl;
  if (isLength(shape.radiusTag)) out["--iui-radius-sm"] = shape.radiusTag;
  if (isLength(shape.radiusPopover)) out["--iui-radius-xl"] = shape.radiusPopover;
  const borders = theme.borders ?? {};
  if (isColor(borders.subtle)) out["--iui-border-soft"] = borders.subtle;
  if (isColor(borders.default)) out["--iui-border"] = borders.default;
  if (isColor(borders.strong)) out["--iui-border-strong"] = borders.strong;
  if (isColor(borders.focus)) out["--iui-focus"] = borders.focus;
  if (isColor(borders.card)) out["--iui-surface"] = borders.card;
  const shadowValue = borders.shadow ? SHADOWS[borders.shadow] : undefined;
  if (shadowValue) out["--iui-shadow-2"] = shadowValue;
  const layout = theme.layout ?? {};
  if (isLength(layout.pagePaddingInline)) out["--iui-page-padding-inline"] = layout.pagePaddingInline;
  if (isLength(layout.gridGap)) out["--iui-grid-gap"] = layout.gridGap;
  if (isLength(layout.sectionGap)) out["--iui-section-gap"] = layout.sectionGap;
  if (isLength(layout.headingGap)) out["--iui-heading-gap"] = layout.headingGap;
  if (isLength(layout.contentGap)) out["--iui-content-gap"] = layout.contentGap;
  if (isLength(layout.timelineColumnWidth)) out["--iui-timeline-column-width"] = layout.timelineColumnWidth;
  const density = theme.density && theme.density in DENSITY_PRESETS ? theme.density : "comfortable";
  const preset = DENSITY_PRESETS[density];
  out["--iui-density-scale"] = DENSITY_SCALE[density];
  out["--iui-card-padding"] = preset.cardPadding;
  out["--iui-option-min-height"] = preset.optionMinHeight;
  out["--iui-option-gap"] = preset.optionGap;
  out["--iui-group-gap"] = preset.groupGap;
  out["--iui-section-gap"] = preset.sectionGap;
  out["--iui-button-height"] = preset.buttonHeight;
  if (!("--iui-page-padding-inline" in out)) out["--iui-page-padding-inline"] = preset.pagePaddingInline;
  if (!("--iui-content-gap" in out)) out["--iui-content-gap"] = preset.contentGap;
  return out;
}

export interface ResolvedTheme {
  /** Concrete mode after resolving auto against the supplied environment. */
  mode: "light" | "dark";
  density: ThemeDensity;
  /** Selected art direction preset, when the host set one. */
  artDirection?: ArtDirectionName;
  /** Validated host theme input (invalid fields removed by resolveTheme). */
  theme: GUITheme;
  cssVariables: Record<string, string>;
  warnings: string[];
}

/**
 * Create a validated theme. Auto mode resolves against env.dark when the
 * caller supplies the host state; otherwise it resolves to light and the
 * runtime keeps following the host through its own dark detection.
 */
export function createTheme(theme: GUITheme = {}, env: { dark?: boolean } = {}): ResolvedTheme {
  const warnings = validateTheme(theme);
  const mode = theme.mode === "dark" || (theme.mode === "auto" && env.dark) ? "dark" : "light";
  const density = theme.density && theme.density in DENSITY_PRESETS ? theme.density : "comfortable";
  const artDirection = isArtDirection(theme.artDirection) ? theme.artDirection : undefined;
  const effective = { ...theme, mode: theme.mode ?? "auto", density };
  return {
    mode,
    density,
    ...(artDirection ? { artDirection } : {}),
    theme,
    cssVariables: resolveThemeValues(applyArtDirection(effective, mode)),
    warnings,
  };
}

/** True when a resolved theme is usable directly as host tokens. */
export function isResolvedTheme(value: unknown): value is ResolvedTheme {
  return (
    typeof value === "object" &&
    value !== null &&
    "cssVariables" in value &&
    typeof (value as { cssVariables?: unknown }).cssVariables === "object"
  );
}
