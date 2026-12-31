# Inbox Smart Sort

**Smart Sort** appears once in the Inbox header when at least one loop needs a kind. Tap it to classify all untyped Inbox loops. Each result is one of Do, Ask, Decide, Schedule or Let go. A weak or ambiguous result leaves the kind blank. Use **Undo** to reverse the batch, or **Shape it** to pick a different kind.

- Smart Sort sends only eligible titles after a click. It skips assigned kinds and other lists. Neither feature sends separate notes, updates, backups, loop IDs or history.
- Classification leaves every item in Inbox, even a Schedule or Let go. It does not set a reminder, change the order or close a loop. The app saves assignments with normal history and sync protection. Edits made while waiting take priority.
- Both features require a connection and a signed-in account. Offline requests are never queued. Manual capture works offline.

## Loop Dump

Open **Loop Dump** in the desktop sidebar or at the top of Capture. **Find my loops** (Ctrl/Command + Enter) sends the full draft for suggestions. **One per line** appears on multiline drafts and splits them locally without sending anything for classification. When offline or when suggestions fail, you can review a local split. A sign-in error leaves the draft open.

Review the checked items before adding anything. Uncertain thoughts, possible repeats, background and completed plans remain visible. Check any you want, change a kind or use **Edit or split** to insert line breaks or join the previous thought. **Original text** shows the full input. Only confirmed items enter Inbox, in reading order. Dates stay in the text. Schedule and Let go stay in Inbox. No reminder, priority or existing loop changes.

**Undo** is available for up to ten seconds. It protects subsequent changes and restores the original draft, or reopens the previous selection through **Last dump** for a follow-up batch. After saving, open Loop Dump with an empty draft and choose **Last dump** to add skipped items without duplicating those already added. **Original text → Clear this copy** removes this review and leaves Inbox alone. Drafts and the last review stay in memory only. Saving a new dump replaces the last review. Reloading, closing the tab, signing out or changing accounts clears it. Closing the sheet cancels pending suggestions, though it cannot retract an already sent request. Ordinary Capture may have sent its own draft before you switched modes.

The authenticated `intelligence` function accepts `{loopDump:true, text}`. It returns the existing `loops:[{rawText, kind}]` recommendations and a `review:[{start,end,kind,reason}]` array covering the original draft in order. Offsets are UTF-16 positions with an exclusive end. The client validates complete coverage and checks every recommended title against its source. For older responses it reconstructs the gaps around the returned excerpts. Invalid responses fall back to local review.

Explicit list boundaries and independent commands stay separate. Where the boundary is unclear, a join needs 0.65 probability. The next pass asks about openness, completion or correction, repetition and kind separately. A closed or repeated judgment at 0.85 takes precedence, as does an exact duplicate. Otherwise an open score of 0.85 selects a suggestion, 0.15 or lower signals possible background, and the middle range remains unchecked. Kinds below 0.85 stay blank. These are suggestions and can be wrong.

One draft may contain 6,000 UTF-16 units. The service accepts up to 64 fragments after short comma lists are compacted. Each submission reserves two of the shared 12 calls per account per minute per worker. More than 32 recommendations, an overlong recommendation or too many fragments returns HTTP 422 and opens local review. Add up to 32 loops of 500 units each per batch. Individual confirmed rows use the ordinary sync queue. Undo compares content locally and remotely and conditions each soft delete on the observed server revision.

Run `node tests/loop-dump-audit.mjs` to check which boundaries can reach review in English, Roman Urdu, Urdu and mixed drafts. Scripted grouping answers simulate ideal decisions at available boundaries, then reject every thought to test recovery. This does not measure live inference accuracy.

Deploy `supabase/functions/intelligence` with `loop-dump.ts` before clients. No database migration or new secret is needed.

### Loop Dump evaluation for 33.8

We ran the extractor with live Jev responses on synthetic English, Roman Urdu, Urdu and mixed-language drafts. The previous and revised extractors saw the same 78 drafts. Of the 62 containing three independent tasks, 33.7 separated and selected all three in 51 cases. The revised version did so in 62. This set includes examples used during development, so the results describe regression coverage.

We added 24 single-task examples to check for extra splits. Across the 102 drafts, all review spans reproduced the input in order. The revised extractor matched 139 of 141 expected internal boundaries with no extra boundaries, for an F1 of 99.3%. The two differences kept a changed cab booking time and a retracted phone call together with their original sentences. We compared boundaries after ignoring punctuation, whitespace and case.

The extractor selected 233 items. Of these, 232 matched expected open spans exactly. Seven of those 232 had no suggested kind. Both the web and Android preview clients saved all 233 selected items in order when we replayed the recorded responses with simulated authentication and storage. This test excludes real accounts and physical devices.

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
