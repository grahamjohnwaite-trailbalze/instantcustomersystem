# Patch v3 (13 Dec 2026): scope-aware local proof
Source now matches production deploy 6b1e9a14ad49fb5985ae8a6b (published 2026-12-13 13:32 UTC). Previous production: 6b1d47f14db254e4ba9ae239 (rollback target).
Only one function file changed: netlify/functions/_qa-contract-core.mjs (6acaa6c5ca5b -> dab5ea88d0cc). Diff: docs/sync/patch-v3-scope-aware-local-proof.diff.
A brief declares scope on the FIRST line of the existing 'Local Proof Needed' field: SCOPE: UNIVERSAL|NATIONAL|JURISDICTION|ADAPTABLE|LOCAL. The first three are not failed on the local-identity score; ADAPTABLE, LOCAL and undeclared briefs keep the existing threshold (8/10 where named local proof is required). A trigger phrase that is itself negated ("No named agents") no longer counts as a requirement. No other check changed.
Test: node dev/scope-gate-test.mjs netlify/functions (21 checks).
Not merged to main. netlify.toml still carries build.ignore = "exit 0" and the commit carries [skip netlify], so no automatic deploy.
