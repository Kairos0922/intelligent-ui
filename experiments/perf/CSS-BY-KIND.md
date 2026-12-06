# CSS by Kind Measurement (P6-07)

Date: 2026-12-06. Method: scripts/measure-css-kinds.mjs.
Source file: packages/core/src/styles/components.css.
Method: split top-level blocks, attribute each block to the
first catalog kind whose block type appears as a token in the
selector text. Unclassified means shared base, prose, or tokens.
First-match attribution is approximate. Treat shares as ranges.

| Kind | Chars | Share |
|---|---|---|
| content | 12383 | 21.9 percent |
| interactive | 11674 | 20.7 percent |
| domain | 9279 | 16.4 percent |
| media | 1211 | 2.1 percent |
| layout | 352 | 0.6 percent |
| unclassified | 21585 | 38.2 percent |
| Total | 56485 | 100 percent |

## Conclusion

- A single-kind host still needs the unclassified share.
- Content-only CSS need is about 62 percent of the file.
- Interactive-only CSS need is about 59 percent of the file.
- Splitting by kind saves at most about 40 percent of CSS.
- The shipped minified CSS is 49411 raw bytes, 9443 gzip bytes.
- A per-kind split is not worth the maintenance cost now.
- Revisit only if CSS grows past roughly double this size.
