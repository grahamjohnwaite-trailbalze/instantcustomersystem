# Promotion verified; HS30 and HS41 recovered; template and review status (CC2, 13 Dec 2026)

## 1. Production promotion: done and verified
- Guard checked: production was `6b182cad20073e4319ea4e3f`. Promoted preview `6b1d47f14db254e4ba9ae239` (restoreSiteDeploy). Production is now `6b1d47f14db254e4ba9ae239`; **rollback target `6b182cad20073e4319ea4e3f`** (same call, `deploy-factory.ps1 rollback -DeployId 6b182cad20073e4319ea4e3f`). I did not need it.
- Post-promotion checks: factory.html and engine.html hashes unchanged; TT07 and TT11 still refused (409); reuse refuses bad ids (404), a section already holding copy (409) and a cross-publication asset (no reuse); section reads for HS30 and HS41 unchanged; `deploy-factory.ps1 check` confirms the live id.
- Local Factory source updated to the deployed patched files (originals kept in `factory-patches/orig/`). The regression suite (10 of 10) now checks that source equals the patched files.
- STOP-PRODUCTION: no flag exists and none was written; cost-guard status is clean. There was nothing to resolve by procedure.

## 2. Test records reconciled
Two issues (99995, 99996) set ARCHIVED and tagged "TEST RECORD, EXCLUDE FROM INVENTORY AND STATISTICS"; the two test sections have no copy, no asset link, tagged the same way. One section still shows Evidence Status Verified, 11 Dec (the endpoint cannot clear it). Listed in `airtable-reconciliation-pending.json` with the old stalled HS30 and HS41 sections and the HS33 archive-similarity side effect. Records cannot be deleted without an Airtable key.

## 3. HS41 and HS30 corrected and recovered (independent editorial review READY, grade B, QA Pass)
- Root causes found from the REWORK messages and checked against GOV.UK and the council page: (1) our own Liverpool, Cambridge and Norwich research lines said the page "does not state how long any exemption lasts after a death", contradicting the same page's 12 months from the grant of probate (re-read 13 Dec); (2) the writer put the Capital Gains Tax deadline "before completion", while GOV.UK says within 60 days of completing the sale; (3) the probate definition lacked a citable source.
- Fix: removed the contradictory pack line (backup kept), added verified GOV.UK statements as brief guards (probate page, CGT 60-day page), reissued as issues 99983 (HS30) and 99982 (HS41). The new drafts say the deadline comes after completion, quote the 12-month limit, and cite the probate page.
- **HS41 Sheffield: Ready, Pass, 913 words. HS30 Liverpool: Ready, Pass, 868 words.** Two articles regenerated: HS41 once, HS30 twice (the first rerun got REWORK for a read-date the evidence did not record; the second states the 13 Dec reading date). Cost about $0.105 (estimated), plus about $0.0075 earlier review calls. Today $0.14.
- A7 (post-recovery): normalise and `qa_hsi` PASS (one rule refined: the GOV.UK 60-day CGT deadline is a sourced figure, no longer flagged as a conveyancing timescale; 10 of 10 regression), topic check clear for both, package export written, independent review READY. **Not yet drafted into Letterman** (a draft batch needs your naming it).
- **Exception for approval:** the live HS26 (Cambridge inherited) draft carries the same contradiction ("the exception lasts for 12 months" then "the council page does not say how long"). Correcting it means regenerating HS26 and replacing the draft through the gated update. I did not do this because it changes an existing Letterman draft.

## 4. Templates: controlled validation not started
Blocked on inputs, not on approval: EIR's completed acceptance specifications are not in any shared folder (latest EIR file is the 10 Dec return); CC1's refreshed evidence packs are there (12 Dec). For professional selection I fetched the official accountant sources (GOV.UK Making Tax Digital guide, GOV.UK landlord tax page, ICAEW and ACCA finders; the AAT page returned unreadable content) but they need a proper dated read before a research block exists. No template registered.

## 5. First review batch (A01): see `review-batch-A01/BATCH-A01-RESULTS-2026-12-13.md`
Of 50 drafts the 5 Dec triage called A, I read 29 as A, 17 as B, 4 as C. Keyword checkers catch 81% (union of two: 95%) of the non-A pieces at the cost of 34 to 45% unnecessary escalations. Zero model spend. Next: A02 on 50 fresh drafts to validate the sampling rule.
