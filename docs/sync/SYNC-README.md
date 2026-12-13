# Source sync: production deploy 6b1d47f14db254e4ba9ae239 (13 Dec 2026)

This branch holds the verified local Factory source that matches the live site `newsletter-empire-cms` (instantcustomersystem.com).
`main` (17 Aug 2026) holds 25 functions; production serves 54.

- `netlify/functions/`: 54 files, names identical to the deploy's function list. Includes patch v2 (`research-section-background`, `sections`, `article-bank-reuse`; diff in `docs/sync/inherited-stall-and-asset-link.v2.diff`).
- `public/`: 12 files, SHA-1 identical to the live site files. (`netlify.toml` from the local CLI folder is excluded: it holds machine paths.)
- `package.json` and `package-lock.json`: from the Factory folder (`@netlify/blobs` is required by the functions).
- `dev/test-writeback.mjs`: local test script (no secrets).
- `docs/sync/MANIFEST.json`: SHA-256 of every file, function inventory, verification results, environment variable NAMES used (no values).
- Legacy files on `main` are left as they were (history kept); they are not part of production.

## No automatic deployment
Production is deployed with the Netlify CLI (`netlify deploy --dir public --functions netlify/functions`), not from Git. This branch's
`netlify.toml` sets `[build] ignore = "exit 0"` and the commit carries `[skip netlify]`, so Netlify skips builds from it. Remove the
`ignore` line only when you deliberately want Git builds to deploy this tree. Do not merge to `main` before that decision.

## Not included
Credentials and keys (none were found in the scan; secrets live in Netlify environment variables), `node_modules`, `.netlify/`, `*.bak` backups and the CLI build zips.
