---
name: verify
description: Run the full check before finishing a phase: lint, test, build, then regenerate docs/CODEMAP.md so the map never goes stale.
---
Run, redirecting output to a file and grepping it:
1. `npm run lint` (tests/e2e errors about `@playwright/test` are pre-existing when it is not installed; src must be clean)
2. `npm test`
3. `npm run build`
4. `npm run codemap` and commit the regenerated `docs/CODEMAP.md` with the change.
