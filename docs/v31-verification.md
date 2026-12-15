# v31 Trust Update — verification pass 2

**Status: tested local preview; not approved for production.** 15 December 2026.

This pass builds on `v31-trust-preview.md`. It makes further source changes and replays every numbered case described in the November 13 report. Production GitHub Pages and Supabase have not been changed.

## Measured results

| Measure | Reported v30 | Replayed v30 ZIP | Replayed v31 preview 2 |
|---|---:|---:|---:|
| Total cases | 500 | 500 | 500 |
| Expected output matched | 372 | 371 | 437 |
| Nonmatching output | 84 | 84 | 15 |
| No suitable interpretation / fallback | 44 | 45 | 48 |

437/500 = 87.4% matched; 15/500 = 3.0% nonmatching output. Both the proposed 95% match and 2% mismatch targets remain unmet. These are comparisons with the report's original expectations, not a production error rate. The replay uses the actual app's inline functions in Node, not a parallel parser. 468 text inputs were transcribed from the PDF; the other 32 rows describe tests but do not specify every input value, so those use reconstructed representative fixtures. One blank-text check tests stored text only, not UI rejection. The baseline differs slightly because PDF layout introduces punctuation spacing in case 294, and the replay classifies case 304's undrafted note as a fallback. No mismatch has been changed to a pass to inflate the result. Some mismatches reflect deliberate safer behavior (ambiguous hours, possessives, alternate grammatical wording, and default time policy), rather than defects. The report's expected daily or weekly output for unsupported alternate-day or multi-week patterns would misrepresent recurrence frequency, so those deliberately stay unsupported.

| Area | Match | Nonmatching | Fallback |
|---|---:|---:|---:|
| Capture dates and times | 181/209 | 1 | 27 |
| Ask draft | 105/119 | 12 | 2 |
| Decide choices | 72/79 | 0 | 7 |
| Repeat recognition | 22/32 | 0 | 10 |
| Next occurrence | 11/11 | 0 | 0 |
| Long text and emoji | 7/7 | 0 | 0 |
| Calendar export | 5/5 | 0 | 0 |
| Stored data and safety | 6/6 | 0 | 0 |
| Date boundaries | 25/29 | 2 | 2 |
| DST recurrence | 3/3 | 0 | 0 |

The independent targeted regression suite now passes **180/180 tests**. The calendar folding test also checks 76 different Unicode offsets within one test. All inline scripts, the service worker and the three push TypeScript files pass Node syntax checks. TypeScript syntax checks are not Deno type checking or deployed function tests.

## Additional changes made

- Date parsing: explicit due-date ordinals (for example `due 1st`) and the next valid leap day are recognized. Ambiguous 12-hour clocks still fall back to manual selection; an explicit invalid leap date is rejected.
- Calendar export: byte-counted folding by Unicode code point preserves text and the 75-octet line budget, including continuation spaces. The former slice-based loop could split a surrogate pair at particular offsets even though the original report's example passed.
- Ask: recognize nested explicit addressees after a label; correct the payment question; handle the team greeting and known role notes; retain proper names in fallback wording; remove explicit parenthesized role labels; keep ambiguous pronouns rather than guessing ownership. Recipient detection on the push worker follows these changes.
- Decide: do not interpret `and/or` as a pair of choices; remove a trailing `or`. Repeating weekdays may use a plural spelling without treating `month` as Monday.
- Sync: suppress overlapping full pulls per account with a pull token, filter the empty-account count by owner, avoid replacing a pending local edit with an incoming non-deleted realtime row, and do not report successful manual Retry if a pull failed or writes remain pending. This is not a general cross-device conflict-resolution protocol; soft-deletion conflicts still need testing.
- Recovery: Settings → Your data → Download unsynced changes exports pending and rejected operations without clearing them. The file may contain sensitive loop text. No automatic repair/reimport is implemented.
- CI: replay all 500 cases and prevent regression relative to this preview's saved per-case results, alongside the targeted suite. The comparison gate is deliberately not represented as a fully passing 500-case suite.
- Version and service worker cache bumped together (`31`, preview 2). The landing page and core visual design are unchanged.

## Reproduction

```sh
node --experimental-strip-types --test tests/trust.test.mjs
REPORT_CHECK=1 node tests/report-500.mjs
node --check open-loops-sw.js
node --experimental-strip-types --check supabase/functions/push/index.ts
node --experimental-strip-types --check supabase/functions/push/compose.ts
node --experimental-strip-types --check supabase/functions/push/webpush.ts
```

`tests/report-500.json` preserves the case number, source input, expected result, original observed result and report label. `tests/report-500-results.json` records every replay result and whether the fixture is transcribed or representative. Run `REPORT_OUT=results.json node tests/report-500.mjs` to regenerate the output. A v30 HTML file can be passed as the first argument for comparison.

## Release blockers

- GitHub branch creation returned HTTP 403 (integration lacks write permission). No commit, merge or deployment occurred. Direct Git clone also failed because this runtime could not resolve GitHub.
- Chromium launched but navigation returned `ERR_BLOCKED_BY_ADMINISTRATOR` before the UI could be tested. `tests/browser-smoke.py` is a draft harness for a local mocked Supabase server; it is **not a passing integration test**. No production endpoints are used by that harness. Actual two-tab UI, offline reload, download, sign-in, and mobile tests remain outstanding.
- No isolated Supabase project or credentials were available and PostgreSQL/Deno were not installed here. The SQL migration, real RLS enforcement, push scheduler/delivery, auth, account deletion and browser/service-worker behavior remain unverified. Do not run the supplied config against production for staging.
- Recurrence close/create/link is still not an atomic client transaction; the governing series time zone and simultaneous cross-device closes remain unresolved. A server-side transaction and compatibility policy need staging verification. No speculative untested SQL change was added in this pass.
- Older clients can still overwrite `details` fields; general cross-device conflicts, durable delivery receipts, queue migration races, storage quota and complete recovery UI require additional work.

These are explicit release blockers rather than assertions that the app is production-ready. The deployment and rollback instructions in `v31-trust-preview.md` still apply.
