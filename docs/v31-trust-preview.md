# v31 — Trust Update (staging preview 1)

**Superseded test status:** See [preview 2 verification](v31-verification.md) for the latest 500-case replay, 180-test suite, changes and outstanding gates. The staging/rollback guidance below still applies.

**Status:** Implemented preview, not a production release candidate. Based on the uploaded v30 ZIP and the 13 November 2026 500-case report. No live Supabase project, deployment, account or GitHub branch has been changed.

## Changes delivered

| Area | Implementation | Evidence |
|---|---|---|
| Text safety | Shared well-formed Unicode and grapheme-aware truncation; UTF-16 input budgets remain 500 for loops and 1,000 for sent messages. NUL and isolated surrogate repair; queued text sanitized at the network boundary. | Local regression tests |
| Queue | Independent operation keys, stable operation IDs, v30 array migration, Web Locks drain serialization where supported, account-switch guard, no silent eviction of dead letters, targeted malformed-payload classification. | Mock storage tests, retry classifier tests |
| Privacy | Only explicit public assets cached; API/auth requests network-only, private GETs bypass HTTP cache, v30 Open Loops caches removed on activation, no remembered-account paint before local auth identity. | Mock service worker tests; browser/account verification pending |
| Archive | ID-keyset pagination for client and push worker, 200-row requests, complete pull before replacing cache. | Mock retrieval of 2,305 rows with 100-row server cap; mid-pull failure and account-switch checks |
| Interpretation | Explicit year/ISO dates, relative intervals, night/midnight, day-after-tomorrow, next week/weekend/EOD; false-positive guards, conservative fallback for ambiguous hours and ranges; whole weekday matching for repeats; clearer common Ask drafts and Decide options. | Representative local cases from report + new cases |
| Notifications | Transient failure keeps wake/check-in retry window open; per-device network exceptions isolated; known provider endpoint allowlist, no redirects, request timeout; signed revision and allowed action binding with row-locked database guard. | Local endpoint/format tests and syntax checks; live delivery/SQL pending |
| Regression | Node test suite and GitHub Actions workflow. | 170 passing local tests at packaging |

## Deliberate product decisions

- A bare ambiguous clock such as `call at 4:30` produces no offer instead of assuming AM or PM. `tonight 7`, `3pm` and `06:05` have explicit context. Time ranges and rescheduling/negation phrases fall back to manual selection. This trades coverage for trust and intentionally differs from the report's proposed default-PM policy.
- `in 2 days` uses the same local clock time two days later. `tomorrow midnight` means the end of tomorrow (00:00 the following day). Explicit years are respected. Unsupported forms remain editable.
- Keep ambiguous direct possessives (`send her CV`) as entered rather than assuming ownership. Ask drafts remain user-reviewed, never auto-sent. Full linguistic coverage and Urdu/Roman Urdu interpretation are not delivered.
- Text budgets remain compatible with HTML maxlength, measured in UTF-16 units, but truncation avoids cutting a grapheme where Intl.Segmenter is supported. Older malformed text is repaired, not silently thrown away.
- Revision-bound notification actions reject old/stale tokens; the service worker then opens the app. An otherwise valid reminder can be rejected if a loop was automatically woken or reordered after the message was sent. Safe fallback is preferable to closing a changed commitment.

## Run regression checks

Node.js 22 (tested with 22.16.0), no dependency install required:

```sh
node --experimental-strip-types --test tests/trust.test.mjs
node --check open-loops-sw.js
node --experimental-strip-types --check supabase/functions/push/index.ts
```

The tests execute actual inline functions in VM contexts, use mock storage/network, and import the pure push modules. The 170 tests are a targeted suite, NOT a rerun of the complete 500-case report or a measured real-world pass rate. GitHub Actions has been added, but no remote workflow run has been observed.

## Remaining release gates — do not merge/deploy until validated

- Port the entire 500-case corpus into executable fixtures and adjudicate ambiguous expectations before reporting the ≥95% pass / ≤2% wrong-result targets.
- Exercise real browser tabs and devices, Web Locks unsupported browsers, interrupted v30 queue migration, offline reload, storage quota, dead-letter recovery and actual auth account switching. Cross-device edit conflicts and legacy v30 clients writing full `details` objects are not fully resolved. Do not run v30 and v31 simultaneously against the same active browser storage.
- Make client recurrence close/create/link atomic and store the recurrence's governing time zone; ensure JavaScript and SQL agree across travel, DST and competing closes. Existing recurrence engine is retained apart from recognition changes.
- Add a durable per-delivery receipt/claim mechanism. Retrying a window can repeat successful sibling notifications; exactly-once delivery is not guaranteed. Verify push provider host allowlist against supported Chrome, Firefox, Safari, Edge and mobile installations; unsupported providers are refused, not fetched. Exercise transient errors and expiry windows with a staging worker.
- Run SQL migration on an isolated staging project and validate row-level security, stale token RPC, transaction behavior, account deletion and scheduler behavior. TypeScript syntax was checked; deployed Deno/Supabase runtime and SQL execution are not verified here.
- Test complete user journeys, including the 2,000+ archive export, calendar actions, focus/shape flows, mobile Safari, accessibility, and signed-in offline boot. Keyset pagination is not a single consistent database snapshot under concurrent writes.
- Validate queue failure UX and a user-visible repair/export flow for individual permanently rejected operations. Debug queue helpers remain available, but a full repair interface is not included.

## Staging deployment and rollback

1. Create a new branch from v30, copy these changed files (including hidden `.github`), and review the diff. **Do not replace production `main` yet.**
2. Configure a separate Supabase project, test users, Vault push keys and scheduler. The supplied `open-loops-config.js` is unchanged from v30 and points to the original project; **replace its URL, publishable key, VAPID public key and redirect settings with staging values before running the preview with an account.** Use a distinct staging origin/storage to avoid mixing accounts or service-worker caches.
3. Back up staging data and exercise a v30-to-v31 upgrade with queued edits. Apply the SQL first (adds `push_apply_action_if_current`), deploy the `push` Edge Function second, then serve the new frontend/service worker. Check auth, push, recurrence and RLS before any production migration.
4. Verify all release gates above. Bump preview branding to stable only after acceptance. Re-run the suite and manual/browser checks after each change.
5. For rollback, drain/verify all v31 pending operations before returning to v30: v30 does not read the new per-operation queue keys. If pending operations cannot drain, retain the v31 copy and export/repair them; do not clear storage. Keep the additive SQL wrapper; restore the earlier worker and app together, then update the service-worker cache version to force a clean release. Do not restore a database backup over newer user edits without a reconciliation plan.

## Reference files

- `open-loops.html`, `open-loops-sw.js`, `open-loops-supabase.sql`
- `supabase/functions/push/{index,compose,webpush}.ts`
- `tests/trust.test.mjs`, `.github/workflows/trust-tests.yml`
