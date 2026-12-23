import { compileSurface, validateSurfaceIR } from "@intelligent-ui/core";

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[index] : (sorted[index - 1] + sorted[index]) / 2;
}

/** Check externally generated answers without making model calls. */
export function evaluateGenerations(jsonl, taskIds) {
  const rows = [];
  const seen = new Set();
  for (const [index, line] of jsonl.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      throw new Error(`Invalid generation JSON on line ${index + 1}`);
    }
    if (
      !row ||
      !taskIds.has(row.caseId) ||
      typeof row.model !== "string" ||
      !row.model ||
      typeof row.runId !== "string" ||
      !row.runId ||
      !["markdown", "core"].includes(row.variant) ||
      typeof row.text !== "string" ||
      ["inputTokens", "outputTokens", "elapsedMs"].some(
        (key) =>
          row[key] !== undefined &&
          (typeof row[key] !== "number" || !Number.isFinite(row[key]) || row[key] < 0),
      )
    ) {
      throw new Error(`Invalid generation on line ${index + 1}`);
    }
    const key = JSON.stringify([row.model, row.caseId, row.runId, row.variant]);
    if (seen.has(key)) throw new Error(`Duplicate generation on line ${index + 1}`);
    seen.add(key);
    let valid = row.text.trim().length > 0;
    let diagnostics = 0;
    if (row.variant === "core" && valid) {
      const compiled = compileSurface(row.text, { final: true });
      diagnostics = compiled.diagnostics.length;
      valid =
        compiled.ir.nodes.some((node) => node.kind !== "markdown") &&
        !compiled.diagnostics.some((item) => !item.severity || item.severity === "error") &&
        validateSurfaceIR(compiled.ir).ok;
    }
    rows.push({ ...row, valid, diagnostics });
  }
  const keys = new Set(rows.map((row) => JSON.stringify([row.model, row.variant])));
  return [...keys].map((key) => {
    const [model, variant] = JSON.parse(key);
    const group = rows.filter((row) => row.model === model && row.variant === variant);
    const metric = (name) =>
      median(group.flatMap((row) => (row[name] === undefined ? [] : [row[name]])));
    return {
      model,
      variant,
      count: group.length,
      validRate: group.filter((row) => row.valid).length / group.length,
      diagnosticCount: group.reduce((sum, row) => sum + row.diagnostics, 0),
      inputTokensMedian: metric("inputTokens"),
      outputTokensMedian: metric("outputTokens"),
      elapsedMsMedian: metric("elapsedMs"),
    };
  });
}
