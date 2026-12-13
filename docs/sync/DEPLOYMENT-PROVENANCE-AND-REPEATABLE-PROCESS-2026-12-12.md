# Deployment provenance and a repeatable process (CC2, 12 Dec 2026)
Read-only checks only. Nothing deployed, no settings or authentication changed, no spend. Netlify reads used the existing CLI login (account and site details only; no secrets read or copied).

## 1. Does our local source match the 8 December production deployment? Yes, with one stated limit
- Deploy `6b182cad20073e4319ea4e3f` was created 8 Dec 16:13:33 UTC by the Netlify CLI and published at 16:14:55. Our folder `factory-v1.19.36-dev/.netlify/` was written at 16:13 the same minute: it holds the CLI's own build of every function (`.netlify/functions/*.zip`) and the deploy config.
- I rebuilt all the function source with the same bundler the CLI uses (esbuild from the installed Netlify CLI) and compared function by function, including every shared module inside each bundle. **30 of 30 comparable functions are identical**, including `research-section-background`, `sections`, `article-bank-reuse` and `finalize-writer-checkpoint`. The earlier 09:54 build is not identical (its `_openai` and research file are older), which is exactly the cached-token patch made later that day: another sign that the 16:13 build is the production one.
- **Frontend:** `public/factory.html` and `public/engine.html` fetched live from instantcustomersystem.com have the same SHA-256 as our local files. So the publish folder was `public/`.
- **Stated limit:** Netlify exposes no function source download, so I compared source to what the CLI built for that deploy, and the timestamps tie that build to the deploy. I did not compare to bytes held by Netlify. Three small functions (`list-drafts`, `save-draft`, `submit-lead`) are bundled from `.js` files and were not compared; the patch does not touch them. Repeat the whole check any time: `python factory-patches/deploy/verify_bundles.py factory-v1.19.36-dev`.
- Since 16:13 nothing in `netlify/functions` has been edited: verified (`orig/` copies equal the source; `verify_base.py` passes).

## 2. How was it originally deployed?
- By the **Netlify CLI from this machine** (`deploy_source: cli` on all six 8 Dec deploys, 11:39 to 16:13; the 12 Nov deploys came in through the API). Not Git: the site has a repository linked, but these deploys did not come from it.
- Pattern each time: a draft deploy (`context: deploy-preview`) from the folder, then **published** (promoted). Deploy 6b182cad was published 82 seconds after it was created. An 11:39 deploy failed with an error and was followed by a corrected one.
- Rollback chain recorded: 6b1807e4a9c59e102876bb53 (13:36), 6b17ed6124f7e6af7d82faaa (11:43), then 6af430d818f6d492a8cff00a.
- The exact command line was not recorded anywhere I could find. The saved `.netlify/netlify.toml` shows the dashboard-origin build settings (functions folder `netlify/functions`); the live files show `public/` as the publish folder.
- Not a git repository locally; no `netlify.toml` in the project folder.

## 3. Is there an authenticated Netlify CLI connection? Yes
- Netlify CLI 27.1.1 is installed and logged in (a stored token, not shown or copied). `netlify status` reports the account owner, the team **Trail Blaze Local** and project **newsletter-empire-cms** (instantcustomersystem.com, id ca7085ac-ee7d-46eb-9bc5-e928228d4f12). The site is linked via the home-folder state file.
- Read-only API calls worked: deploy list and site record. Production is `6b182cad20073e4319ea4e3f`, matching Bob. The plan shows as Personal.

## 4. Can I prepare and deploy a controlled preview with the v2 patch using existing infrastructure? Prepare: yes, done. Deploy: technically yes, held for your decision
- **Prepared (offline):** `factory-patches/deploy/deploy-factory.ps1` with modes `check`, `stage`, `preview`, `promote`, `rollback`. `check` and `stage` were run: source equals the last CLI build, the three originals equal the patch base, the live production id is confirmed, and `factory-patches/stage/20261212-0802/` is a staged copy of the verified source with only the three patched files (hashes match the manifest). The Factory source folder is untouched.
- **Preview** is a draft deploy (`netlify deploy` without `--prod`): production does not change. **Promote** refuses unless production is still the deploy you named, and rollback is the same API call with the previous id. No flag combination publishes in one step.
- **Two cautions before anyone runs preview:**
  1. A draft deploy's functions use the **same environment variables as production**, so a test call on the preview reaches the real Airtable base and OpenAI. Only the approved recoveries or read-only checks should run against it.
  2. I cannot confirm whether a draft deploy uses Netlify credits on the Personal plan (production deploys may). That is the one possible cost and I have not incurred it.
- **Untested live:** the `preview`, `promote` and `rollback` modes have not been executed. The first draft deploy is their test, and a draft cannot affect production.

## 5. Repeatable process (proposed standing runbook)
1. `deploy-factory.ps1 check` (free, minutes): proves source equals what is deployed, and the patch base is exact.
2. `stage`: builds the deployable folder from verified source plus only the approved patch files and prints the hashes.
3. `preview` (needs approval each time): draft deploy, test the draft's function URL with the approved checks only.
4. `promote` after approval, with the previous deploy id as a guard. Then `check` again: after a CLI deploy the new `.netlify` build is what `verify_bundles.py` compares to, so the proof refreshes itself.
5. `rollback` with the recorded id.
This removes the manual bottleneck of asking Bob for source and the rollback id: both are produced and verified by the script. Approval stays with you for the draft deploy and the promotion.

## 6. Decision needed
Whether I may run one draft deploy of the staged v2 patch (production unchanged; possible credit use unconfirmed), and, separately, the HS41 and HS30 recoveries against that draft (about $0.004). I have not run either.
