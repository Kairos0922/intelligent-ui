# Chart-Only Entry Measurement (P6-06)

Date: 2026-12-06. Method: scripts/measure-chart-entry.mjs.
Both entries bundle with Vite Node API, esbuild minify, ES format.
The full entry re-exports packages/core/src/sdk/index.ts.
The chart entry imports only the compiler and the insights
components (chart, stats, timeline, calendar registrations).

| Entry | Raw bytes | Gzip bytes |
|---|---|---|
| Full index (temporary entry) | 259723 | 70257 |
| Chart only | 41453 | 13120 |
| Chart share of full | 16 percent | 19 percent |

Shipped reference from the P6-05 budget run:

| Artifact | Raw bytes | Gzip bytes |
|---|---|---|
| dist-lib/index.js | 101565 | 28310 |
| dist-lib/i18n chunk | 121117 | 31942 |
| dist-lib/agent.js | 20484 | 7272 |

The shipped build splits entries and locale chunks. The
temporary full entry does not split. Compare like with like:
the chart entry is about one fifth of the full temporary entry.

## Conclusion

- A chart-only host can save roughly 80 percent of JS gzip
  against the full entry by importing a narrow entry point.
- The shipped index entry alone is larger than the chart entry
  by about 2.5x raw, before counting its i18n chunk.
- Realizing the saving needs published narrow entry points
  (for example a chart entry export) plus registration guards
  so unused blocks never mount. That refactor is not in P6-06.
- CSS is not counted here. See the CSS-by-kind measurement.
