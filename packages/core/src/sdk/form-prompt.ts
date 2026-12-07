/**
 * Prompt text sent when a form CTA is clicked (P9-32). The plain prompt is
 * the only message that reaches the model, so every selected value must be
 * present in it: values the authored template did not interpolate are
 * appended rather than silently dropped.
 */
export function formCtaPrompt(
  cta: string,
  ctaPrompt: string | undefined,
  values: string[],
): string {
  const base = ctaPrompt
    ? ctaPrompt.replace(/\{(\d+)\}/g, (_, k) => values[Number(k)] ?? "")
    : `${cta}: ${values.join(" · ")}`;
  const missing = values.filter((value) => value && !base.includes(value));
  return missing.length > 0 ? `${base}（已选：${missing.join(" · ")}）` : base;
}
