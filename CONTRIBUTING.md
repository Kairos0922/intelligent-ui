# Contributing

Use Node.js 22 or later. Install dependencies with `npm ci` from the repository root.

Before submitting a change, run

```sh
npm run check
npm run typecheck
npm test
npm run test:package
npm run test:browser
```

Use `npm run format` to apply the repository formatter. The package check installs the packed core into a temporary consumer and checks strict NodeNext and Bundler types. It also verifies required DSH package files.

The browser check requires Chrome or Chromium. Set `CHROME_BIN` when the executable is outside the standard paths. If a browser is unavailable, state that limitation in the change description.

For behavior changes, update the relevant sections and revision history in `specs/specification.md`. Add a deterministic test that demonstrates the behavior. Keep generated package output out of commits. For host integrations, describe the host lifecycle, supported capabilities, and fallback behavior.

Use the issue tracker for reproducible bugs and feature proposals. Include the package version, expected behavior, and a minimal example where possible. Follow the [code of conduct](CODE_OF_CONDUCT.md) in project discussions.
