function nonnegative(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function parseObservations(text, taskIds) {
  const rows = [];
  const seen = new Set();
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      throw new Error(`Invalid JSON on line ${index + 1}`);
    }
    if (
      !row ||
      !taskIds.has(row.caseId) ||
      typeof row.runId !== "string" ||
      !row.runId ||
      typeof row.model !== "string" ||
      !row.model ||
      !["markdown", "core"].includes(row.variant) ||
      typeof row.success !== "boolean" ||
      !nonnegative(row.completionMs) ||
      ["inputTokens", "outputTokens", "firstInteractiveMs"].some(
        (key) => row[key] !== undefined && !nonnegative(row[key]),
      )
    ) {
      throw new Error(`Invalid observation on line ${index + 1}`);
    }
    const key = JSON.stringify([row.model, row.caseId, row.runId, row.variant]);
    if (seen.has(key)) throw new Error(`Duplicate observation on line ${index + 1}`);
    seen.add(key);
    rows.push(row);
  }
  return rows;
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function parseRates(text) {
  const rates = JSON.parse(text);
  if (
    !rates ||
    typeof rates.currency !== "string" ||
    !/^[A-Z]{3}$/.test(rates.currency) ||
    !rates.models ||
    typeof rates.models !== "object" ||
    Array.isArray(rates.models) ||
    Object.values(rates.models).some(
      (rate) => !rate || !nonnegative(rate.inputPerMillion) || !nonnegative(rate.outputPerMillion),
    )
  ) {
    throw new Error("Invalid rates. Supply a currency and nonnegative per-million model rates.");
  }
  return rates;
}

function costPerSuccessfulTask(rows, rate) {
  const successes = rows.filter((row) => row.success).length;
  if (
    !successes ||
    !rate ||
    rows.some((row) => row.inputTokens === undefined || row.outputTokens === undefined)
  ) {
    return null;
  }
  return (
    rows.reduce(
      (total, row) =>
        total +
        (row.inputTokens * rate.inputPerMillion + row.outputTokens * rate.outputPerMillion) / 1e6,
      0,
    ) / successes
  );
}

export function summarizeObservations(rows, rates) {
  const models = [...new Set(rows.map((row) => row.model))];
  return models.map((model) => {
    const observations = rows.filter((row) => row.model === model);
    const variants = Object.fromEntries(
      ["markdown", "core"].map((variant) => {
        const selected = observations.filter((row) => row.variant === variant);
        return [
          variant,
          {
            count: selected.length,
            successRate: selected.length
              ? selected.filter((row) => row.success).length / selected.length
              : null,
            successfulCompletionMedianMs: median(
              selected.filter((row) => row.success).map((row) => row.completionMs),
            ),
            inputTokensMedian: median(
              selected.flatMap((row) => (row.inputTokens === undefined ? [] : [row.inputTokens])),
            ),
            outputTokensMedian: median(
              selected.flatMap((row) => (row.outputTokens === undefined ? [] : [row.outputTokens])),
            ),
            firstInteractiveMedianMs: median(
              selected.flatMap((row) =>
                row.firstInteractiveMs === undefined ? [] : [row.firstInteractiveMs],
              ),
            ),
            ...(rates
              ? {
                  costPerSuccessfulTask: costPerSuccessfulTask(
                    selected,
                    Object.hasOwn(rates.models, model) ? rates.models[model] : undefined,
                  ),
                }
              : {}),
          },
        ];
      }),
    );
    const pairs = new Map();
    for (const row of observations) {
      const key = JSON.stringify([row.caseId, row.runId]);
      const pair = pairs.get(key) ?? {};
      pair[row.variant] = row;
      pairs.set(key, pair);
    }
    const complete = [...pairs.values()].filter((pair) => pair.markdown && pair.core);
    const successful = complete.filter((pair) => pair.markdown.success && pair.core.success);
    const baselineTime = successful.reduce((sum, pair) => sum + pair.markdown.completionMs, 0);
    const coreTime = successful.reduce((sum, pair) => sum + pair.core.completionMs, 0);
    return {
      model,
      ...(rates ? { costCurrency: rates.currency } : {}),
      variants,
      pairedCount: complete.length,
      bothSuccessfulCount: successful.length,
      pairedSuccessfulTimeReduction: baselineTime ? (baselineTime - coreTime) / baselineTime : null,
    };
  });
}
