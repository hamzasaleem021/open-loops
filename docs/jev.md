# Inbox Smart Sort

**Smart Sort** appears once in the Inbox header when at least one loop needs a kind. Tap it to classify all untyped Inbox loops. Each result is one of Do, Ask, Decide, Schedule or Let go. A weak or ambiguous result leaves the kind blank. Use **Undo** to reverse the batch, or **Shape it** to pick a different kind.

- Smart Sort sends only eligible titles after a click. It skips assigned kinds and other lists. Neither feature sends separate notes, updates, backups, loop IDs or history.
- Classification leaves every item in Inbox, even a Schedule or Let go. It does not set a reminder, change the order or close a loop. The app saves assignments with normal history and sync protection. Edits made while waiting take priority.
- Both features require a connection and a signed-in account. Offline requests are never queued. Manual capture works offline.

## Loop Dump

Open **Loop Dump** in the desktop sidebar or use the switch at the top of Capture. Write freely, then choose **Find my loops**. The app adds separate raw loops to the top of Inbox in reading order, with kinds where clear. It leaves dates in the text and keeps Schedule and Let go in Inbox. Existing loops are untouched. Undo lasts ten seconds and restores the original text for the next visit to Loop Dump.

The mode sends the entire draft only on submission. Switching back to Capture restores its own text. Words typed in ordinary Capture may already have been sent for a suggestion before the switch. Unsubmitted or failed dumps stay in memory in the current tab until reload, sign-out or account change. The app does not store a separate copy of the passage in the database. Closing the sheet cancels the pending result, though it cannot retract a request already sent.

The authenticated `intelligence` function accepts `{loopDump:true, text}` and returns `{loops:[{rawText, kind}]}`. It uses punctuation, list markers and language cues to propose boundaries. Jev evaluates adjacent fragments against the full passage, then evaluates which thoughts remain open and their kinds. Both passes use the existing server key. A join needs 0.65 probability. A retained thought needs 0.85, and a kind below 0.85 stays blank. The app checks that titles are non-overlapping excerpts in source order. Repetitions, corrections and ambiguous run-on text can still be misread.

One submission can contain up to 6,000 UTF-16 units, 64 candidate fragments and 32 results of up to 500 units each. A request reserves two of the shared 12 calls per account per minute per worker. An overly dense passage or long result returns HTTP 422. Invalid provider responses fail the whole request. No partial extraction is saved. Once accepted, individual rows use the ordinary sync queue. Undo compares content locally and remotely and conditions each soft delete on the observed server revision.

Deploy `supabase/functions/intelligence` with `loop-dump.ts` before clients. No database migration or new secret is needed.

## Smart Capture

Capture automatically sends the current nonempty draft text, including one-word and multiline drafts, to JEV after an 800 ms pause. This includes drafts later discarded. Each edit cancels pending work. Cancellation cannot retract text already sent.

The ✦ chip shows the kind that will be saved. Tap it to change or clear the kind. Either choice disables further suggestions for that draft. Saving never waits for a response. An uncertain or late result leaves the kind blank. Let go stays in Inbox. Time detection runs locally, parking requires a tap, and a Schedule suggestion cannot replace an accepted wake time.

JEV is the only automatic kind classifier. It evaluates the entire thought, including corrections, dependencies, code switching and the difference between deadlines and attendance. Exact results are reused only in the current modal. Both features share the server limit. Offline, uncertain and failed requests leave the kind blank.

## Server controls

- Deploy the updated `intelligence` function before enabling the new client. Smart Capture uses `{smartCapture:true, titles:[draft]}` with exactly one title. It never marks a draft as reviewed or retries it using the legacy endpoint. Older servers reject the request and capture continues manually.

- The authenticated **intelligence** function accepts `{reviewed:true, titles:[...]}` with one to eight titles per request. Each title is limited to 500 characters. The response is `{kinds:[...]}` in the same order, with null for uncertain items. Each group uses one provider request. The client can also use the previous function during rollout by sending a single title and an empty candidate list if the first batch is rejected with HTTP 400.
- Keep **TYPESAFE_API_KEY** in Edge Function secrets. The function verifies each signed-in account, rejects anonymous users, and has no access to loop storage. Each worker limits an account to 12 calls per minute. A Loop Dump reserves two calls. The budget applies separately on each worker.
- The adapter pins **jev-1.16.0**. Each title has its own standalone and kind questions. Both the standalone score and the probability for the chosen kind must reach 0.85. The adapter validates the complete answer set before returning results and hides provider errors.
- Check the organization's [retention setting](https://help.typesafe.ai/articles/5974925716-how-is-submitted-data-used-or-retained) before processing personal data.

- The database changes are recorded in Supabase migrations **20261229081807** and **20261229082336**. The schema snapshot in open-loops-supabase.sql includes both. The new column is public.loops.continuity, an initially empty JSON object. The seed routine uses an explicit search path with invoker permissions. Existing row policies still apply.

## Historical evaluation on 29 December 2026

These figures describe the retired review flow. They do not measure Smart Sort accuracy.

The production adapter ran 500 synthetic reviews against jev-1.16.0. The inputs cover 250 paired English and Roman Urdu examples, based on 20 delivery scenarios and 18 sets of new commitments. The adapter received the text and supplied candidate fields. Labels were kept separate. No account content went to the provider for this test.

| Language | Exact outcome | Missed suggestions or unclear status | Wrong loop | Incorrectly marked fulfilled |
| --- | ---: | ---: | ---: | ---: |
| English | 236 / 250 | 14 | 0 | 0 |
| Roman Urdu | 242 / 250 | 8 | 0 | 0 |
| Total | 478 / 500 | 22 | 0 | 0 |

An exact outcome requires the expected kind for a new item (179/180), the right loop and progress for an update (219/240), or silence for ambiguous or unrelated input (80/80). Jev held back 21 useful suggestions. One other response found the right loop but left its status unclear. Multiple similar requests accounted for many misses.

The examples reuse templates. These figures measure classification with supplied candidates, excluding local retrieval, ownership, free-form production input and signed-in network transport. The synthetic run used 547,672 input tokens, about $0.01150 at the [introductory rate](https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost). An earlier 10-call smoke test used another 10,480 tokens.

Run **node tests/jev-report.mjs** to score the recorded results without a network request. Each row in tests/jev-observations.json stores tokens, kind, candidate index, progress and owner in the order generated by tests/jev-cases.mjs.

## Local verification

Run the tests from the web repository with Node 24. The offline demo is generated one directory above the repository. Browser tests require Playwright and Chromium. Set CHROMIUM_PATH if using an existing Chromium executable.

```sh
node --experimental-strip-types --test tests/*.test.mjs
node tests/report-500.mjs
node tests/preview/build.mjs
node tests/preview/smoke.cjs
node tests/preview/build.mjs --capture
node tests/mobile-capture.cjs
node tests/loop-dump-ui.cjs
node tests/preview/build.mjs --dump
```

The default preview opens in Inbox. The `--capture` preview opens Capture. The `--dump` preview opens a sample passage in Loop Dump. These previews simulate classification locally and reset on reload. The separate tests/jev-live.mjs command uses paid credits and is excluded from the regression suite.

In the mobile workspace, the preview targets leave dist, www and signed releases intact.

```sh
node scripts/build.mjs web --preview
node scripts/build.mjs android --preview
node tests/mobile-capture.cjs --preview
```
