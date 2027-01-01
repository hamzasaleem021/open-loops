# Open Loops

**A calm place for unfinished things.**

Capture a thought, decide what it needs, and keep just a few commitments in focus. Sign in with the same email to sync your loops across devices.

[Open the web app](https://openloops.auxila.cc/open-loops.html) · [Download Android 33.12](https://openloops.auxila.cc/downloads/Open-Loops-33.12.apk) · [Visit the website](https://openloops.auxila.cc/)

![Open Loops](open-loops-icon-192-v4.png)

## Get started

| Device | How to install |
| --- | --- |
| Android | Download the signed APK from the website and open it to install. The web app also works in your browser. |
| iPhone or iPad | Open the [web app](https://openloops.auxila.cc/open-loops.html) in Safari and choose **Share → Add to Home Screen**. |
| Desktop | Use the web app in a browser or choose the browser’s install option where available. |

In **Inbox**, tap [Smart Sort](docs/jev.md) once to assign kinds to loops that have none. Only those titles go to the AI service. Existing kinds stay as you set them, and every loop stays in Inbox. Use **Undo** to reverse the batch or **Shape it** to change an individual kind.

**Open Loops 33.12** keeps **+** for quick capture. For several thoughts, tap or pull the peach thread to open **Untangle**, then choose **Add to Inbox**. You can undo the batch on the results screen. Signed update 15 covers Android builds 1–11. Install the latest APK if you have a build earlier than 8 and want microphone access.

Tap the microphone to speak and the square to stop. **Cancel** restores the text you started with. Open Loops stores no audio files. The app prefers on-device recognition and asks before using a speech service that may process audio online. After dictation, Capture can send the draft text to AI for a kind suggestion. Untangle sends the note to AI only when you choose **Add to Inbox**. Your browser may send audio to its speech service when you use voice input.

On Android, request a sign-in link from the app and open the email on that phone. If the link stays in the browser, enable **Open supported links** for Open Loops in Android settings and request a fresh link. When switching from the PWA, let pending edits sync first. Turn off reminders in the old installation if you receive duplicates.

<details>
<summary>Verify the Android 33.12 download</summary>

APK SHA-256

```text
9f11de573c659b2dcba5723944515ee8a4558c13491b15f2296609bfc94d28b2
```

</details>

---

## What It Does

Open Loops is built around one personal workflow:

1. Capture a loop into **Inbox**.
2. Shape it into **Active**, **Parked**, or **Closed**.
3. Keep Active small with a configurable focus cap.
4. Sync the same account across devices with Supabase.

**Five loop kinds:**

| Kind | Meaning |
| --- | --- |
| **Do** | A concrete action you can start now |
| **Decide** | A decision that needs to be named and made |
| **Ask** | Something you need from a specific person |
| **Schedule** | Something that needs time on a calendar |
| **Let go** | Something you are choosing to release |

---

## Features

- **Capture** saves a thought to Inbox. Find it in the desktop sidebar or the **+** button at the bottom right on mobile. Enter starts a new line. Select **Save** or press Ctrl/Command + Enter to save, then **Add another** to keep writing.
- Open **[Untangle](docs/jev.md#untangle)**. Type or dictate up to 6,000 characters and tap **Add to Inbox**. AI organizes your text and saves new loops automatically. **Undo** is available on the results screen. **Last entry** restores the original text during this session.
- **[Kind suggestions](docs/jev.md)** appear in Capture. When you pause typing, Open Loops sends the draft text to AI, even if you later discard it. The suggested kind saves with the thought. Tap the icon to change or clear it. Saving never waits for a reply.
- **Shape it** - Three short steps: pick a kind, answer that kind's next-step question (or skip), then choose Up next, Park, or Close. Schedule asks **When is it?** with a day and a time (read from your note when it says one, or Not sure yet). Let go skips straight to Close.
- **Focus slots** determine how many loops appear in Active. Select the meter to choose 3, 5 or 7. Use Show more and Show fewer to expand or collapse the list.
- **In focus** highlights the first Active loop. Each card shows its kind with a name, symbol and color.
- **Up next** holds other active loops. Reopening a loop or bringing one back from Parked keeps your current focus in place.
- **Motion and sound** help you follow a loop as it moves between lists. Turn sounds and haptics off in Settings.
- **Closed** lists the latest completions first and loads 40 at a time. Open the weekly summary to see your progress.
- **Why Open Loops** - Tap the logo (or Settings → Why Open Loops) for a five-scene animated story: why unfinished things nag, the research behind next steps, how the app works, and who it's for. The landing page plays the same story. Music follows the Sounds setting; the voice-over is opt-in (Voice button in the sheet). On the landing page both start muted behind a Sound button.
- **Quiet feedback** - Moves that animate don't also show a toast. Screen readers still hear each change. Toasts remain for Undo, errors and sync.
- **Search** looks through titles, notes and decisions across all four lists. Use Ctrl+K or Command+K, then press Enter to open the first result.
- **Dates where they matter** - Loops on the Closed shelf show when they were captured and closed. Elsewhere a card's age shows only once it matters ("Untouched 12 days").
- **Inline editing** works in all four lists. Select the title or choose Edit text from the menu, then press Enter to save or Escape to cancel.
- **Buttons that do what they say** - Each kind's main button does its job instead of only asking "did you?":
  - **Do → Done**: "All done, close it", or "Did the step, set the next one". A Do holds your next step, and finishing the step isn't always finishing the loop.
  - **Decide → Decide**: name the decision in a line (options like "Air 15 or X1" become one-tap choices), then optionally turn it into the next Do, which lands in Up next.
  - **Ask → Draft message**: the ask is drafted from your note and sent through your phone's share sheet (or copied). Sending doesn't close it; it parks until it's time to check back, then asks "Did Bilal reply?" with Got it / Nudge / Wait longer.
  - **Schedule → Add to calendar**: uses the time you gave it when shaping (or reads one from your note, "Saturday 10am"), then opens a ready-made Google Calendar event or downloads an `.ics` file for Apple, Outlook and others. No sign-in. The loop remembers it was sent: its card asks **On your calendar?**, and when you come back to the app it asks right away. Yes closes it, because the calendar holds it now. **It's already on my calendar** closes it without sending anything.
  - **Let go → Let go**: its own ending. Finished loops sit on the Closed shelf as rings; loops you let go of sit there as pebbles.
- **Done, close it** - Any Active or Parked loop can be closed from its ⋯ menu, whatever its kind.
- **Not yet asks "when?"** - Every "not yet" and every Park asks when the loop should come back: tonight, tomorrow morning, Saturday, Monday, a day you pick, or no date. Each choice names its real day and shows its date and time, so "Saturday" never means the one after next by surprise, and nothing lands in the middle of the night.
- **Loops that repeat** - A Schedule loop's "When is it?" has **Repeats**: doesn't repeat, every day, week or month (a note like "every tuesday 3pm" or "weekly" picks it for you). A Do loop repeats from ⋯ → Repeat. Closing it sets up the next one, parked until its time; letting it go ends the series. Changing one meeting's time asks **Just this one** or **This one and the ones after**, like a calendar. A series on the 31st lands on the last day of short months, and a 3 PM meeting stays at 3 PM across a clock change.
- **Wake-ups** - A parked loop with a wake time comes back to Up next on its own (not straight to Now) when the app opens, returns to the foreground, or is already open. Parked shows the soonest wake time first.
- **Reasons on cards** - A small label says why a card is where it is: "Woke today", "Waiting on Bilal · back Thu 9:00 AM", "Checking back", "From your decision".
- **The sweep** offers a quick review of returning and older loops. Choose Move to focus, Up next, Park again or Let go.
- **Drying out** - Cards dry out when nobody touches them. A loop untouched for 10 days goes matte; after 21 days it cracks and asks **Still yours?** (Yes, keep it / Park it until… / Let it go). Keeping it makes it fresh again. Parked loops with a wake time are asleep on purpose and never dry.
- **Music that builds** - Each loop you close in one sitting adds a note on top of the landing chord. Clearing Active after two or more closes plays the whole chord and shows the mascot closed into a ring.
- **The mascot** - The open C from the logo, with a face. It is the logo in the header (it blinks, closes into a ring when you close a loop, goes calm when you let one go, and looks up when you capture), the home-screen icon, the picture on notifications, and the face on every empty screen (calm on a clear Active, asleep in an empty Parked, winking at Inbox zero, curious before your first close). It's still asleep when a nudge opens the sweep, and wakes up as you arrive.
- **Schedule loops: one question, when is it?** - A day and a time, both required, never pre-filled with a guess (a time in the note, like "Saturday 10am", is read in). The nudge comes at exactly that time, never before: the loop waits in Parked until then, and comes back to Up next with the nudge, however close the time is. "Not yet" means it moved, so it opens the same picker, never quick presets. Once its time has passed, the card asks **Did it happen?**. A calendar is optional: *Put it on my calendar too*.
- **Opens honestly** - The app never shows an empty list it hasn't confirmed. Your saved loops appear instantly, a logo covers only the moment before it knows who you are, loop bars show while a new phone loads, and offline with nothing saved it says it can't reach your loops. A fresh open always starts on Active. See [docs/loop-behavior.md](docs/loop-behavior.md).
- **A date in a new loop becomes an offer** - Type "call the bank friday" and Capture offers "Park until Fri 9:00 AM?". Accept it and the loop goes to Parked until then instead of Inbox. Nothing changes unless you tap it. (A Schedule loop doesn't get the offer: its time is when it happens, which sorting asks for.) Ordinary words aren't dates: "2 decks" isn't December 2, "sun cream" isn't Sunday, "$15.00" isn't 3 PM. "thurs", "tues" and "weds" are read.
- **Account and progress** opens from your initial, the weekly summary in Closed, or Settings. See sync status, sign out, review decisions and see how long different kinds of loops took.
- **Share card** - "Share your October" draws a 1080×1350 card of your month: counts and colors only. What your loops say stays with you. Share it through the phone's share sheet or save the image.
- **Tell a friend** - Asked once, at a high point: after ten closes, clearing Active shows "Know someone with a crowded head?" with **Send them Open Loops** and **Not now**. Either answer retires it for good. Settings → Tell a friend shares the link any time, and Settings mentions Morning Brief, the other Auxila app. The share card carries `openloops.auxila.cc` small in a corner.
- **Nudges** are optional reminders delivered through Firebase Cloud Messaging on Android or Web Push in the PWA. Tapping an Android reminder opens the relevant view. The notification action buttons below are available on the web.
  - **When a loop wakes up**, right on time (within a minute): "Knock knock. “Call the bank” just woke up." with **Done** and **Tomorrow** buttons, or "Did Bilal reply?" for an Ask you're waiting on. Loops that wake together share one nudge.
  - **When a Schedule loop's time comes**, at exactly the time you picked: "“Dentist” is now.", on its own, with **Done**. If the phone was offline it can still arrive up to 15 minutes late; after that the card asks "Did it happen?" instead.
  - **A check-in** at a time you pick (any minute of the day, kept exactly), only when there's something to say: the Sunday recap or a weekly "Still yours?". At most one a day; a time that has already passed today starts tomorrow, and Settings says when the next one comes.
  - If the app is open on screen, the nudge shows inside the app instead of buzzing the phone (on iPhone and Safari it also shows briefly, because those browsers drop nudges that never show). Settings → Nudges has Send a test. On iPhone, nudges need Open Loops on the Home Screen.
  - **One switch.** Settings → Nudges → On this device. Every way it can fail says what happened and what to do, right under the switch: offline, still loading, the prompt dismissed, the server unreachable, a browser with push turned off (Brave says which setting). If the browser has blocked notifications, the page can't ask again, so the switch shows how to allow them in this browser (iPhone, Android app, Android Chrome, Chrome/Edge, Firefox, Safari) with Check again, and nudges turn on by themselves the moment notifications are allowed.
  - **Hide what loops say.** Settings → Nudges, per device: nudges say "A loop is back." or "It's 3:00 PM." with nothing from a loop's text or note, for a lock screen others can see.
  - **Tapping a nudge** opens the installed app, wherever it's served from.
  - **Self-healing.** If the server drops this device (its push address expired), Send a test renews it and tries again, and an open app checks about once a day that the server still has it. Turning off while offline finishes on the server later. A notification permission taken away in the browser switches nudges off and says so once.
- **Reordering** works by dragging on desktop or using Move to focus, Move up and Move down in the card menu. The order syncs across devices.
- **Email sign-in link** - Sign in with email; no password required.
- **Offline queue** - Signed-in edits made during connection drops are queued locally and retried until they land. A flaky connection or a server outage never drops them.
- **Your data** - Settings → Your data: download every loop as a JSON file, or delete your account (every loop, every phone's nudges and the sign-in itself).
- **Asks in your own words** - "Bilal: can he…", "Priya, can she…", "Ask Sam if he can…", or just the name. The draft speaks to them ("can you intro us to your fund?"), and a follow-up refers back to the message you actually sent.
- **Accessible** - Keyboard focus stays inside whatever sheet is open, and secondary text meets 4.5:1 contrast.
- **Realtime sync** - Changes on one device update the other signed-in devices.
- **Light appearance** - The cream background stays the same on every device.
- **Installable PWA** - Works as an installed desktop/mobile app.

---

## Run Locally

Serve the folder over HTTP:

```bash
python -m http.server 8000
```

Then open:

```text
http://localhost:8000/open-loops.html
```

Do not use `file://` for real sign-in testing. Supabase magic-link redirects need an HTTP/HTTPS URL.

---

## Website and Android releases

GitHub Pages serves the root of `main` at [openloops.auxila.cc](https://openloops.auxila.cc/). This repository contains the web app, deployed Android artifacts and Supabase sender. The Android build project and signing tools are maintained separately.

| Change | How users receive it |
| --- | --- |
| Website or PWA | Publish the web files to Pages. Follow the PWA cache checklist below. |
| Compatible Android HTML, CSS or JavaScript | Publish a signed over-the-air (OTA) bundle and manifest. The app downloads it on launch and activates it on a later cold start when safe. |
| Native code, plugins or permissions | Sign a new APK with the same identity and a higher Android version code. Users install it over the existing app. |

**A GitHub push alone does not update installed APKs.** Android 32.3 uses package `cc.auxila.openloops`, version code `1` and [OTA channel website-v1](https://openloops.auxila.cc/ota/website-v1/latest.json). Sequence 1 is bundled with the original APK. Android 33.1 uses the same application ID and signer with version code 2 and [a separate manifest](https://openloops.auxila.cc/ota/website-v1/build-2/latest.json). Its built-in sequence is 3. Android 33.4 uses version code 3 and bundles sequence 7 with [its own manifest](https://openloops.auxila.cc/ota/website-v1/build-3/latest.json). Android 33.5 uses version code 4 and bundles sequence 8 with [its own manifest](https://openloops.auxila.cc/ota/website-v1/build-4/latest.json). Android 33.6 uses version code 5 and bundles sequence 9 with [its own manifest](https://openloops.auxila.cc/ota/website-v1/build-5/latest.json). Android 33.7 uses version code 6 and bundles sequence 10 with [its own manifest](https://openloops.auxila.cc/ota/website-v1/build-6/latest.json). Android 33.8 uses version code 7 and bundles sequence 11 with [its own manifest](https://openloops.auxila.cc/ota/website-v1/build-7/latest.json). Android 33.9 uses version code 8 and bundles sequence 12 with [its own manifest](https://openloops.auxila.cc/ota/website-v1/build-8/latest.json). Android 33.10 uses version code 9 and bundles sequence 13 with [its own manifest](https://openloops.auxila.cc/ota/website-v1/build-9/latest.json). Android 33.11 uses version code 10 and bundles sequence 14 with [its own manifest](https://openloops.auxila.cc/ota/website-v1/build-10/latest.json). Android 33.12 uses version code 11 and bundles sequence 15 with [its own manifest](https://openloops.auxila.cc/ota/website-v1/build-11/latest.json). Keep all eleven feeds current.

For an OTA release, publish the signed `latest.json` and its numbered ZIP together under `ota/website-v1/`. Use an increasing sequence and match the installed Android build, storage schema and messaging configuration. The app checks the signature and ZIP checksum before activation. A failed startup triggers rollback. To republish a known-good build, sign it with a higher sequence.

Preserve `CNAME`, `.nojekyll`, `.well-known/assetlinks.json`, `auth/android.html`, `downloads/` and `ota/` during deployments. Keep signing keys and server credentials out of this public repository.

---

## Supabase Setup

Open Loops uses Supabase for authentication, data storage, and realtime updates.

### 1. Create A Supabase Project

Create a project at [supabase.com](https://supabase.com).

### 2. Run The SQL

In the Supabase SQL editor, run:

```text
open-loops-supabase.sql
```

This creates:

- `public.loops`
- Row-level security policies
- `completed_at`, `deleted_at`, `position`, and timestamp fields
- `wake_at` (when a parked loop comes back) and `details` (how a loop is moving or how it ended)
- `batch_upsert_loops`
- Realtime publication setup
- `public.push_subscriptions` (one row per phone that allowed nudges) and the helpers the push sender uses: `push_due_wakeups`, `push_due_subscriptions`, `push_apply_action`, `push_config` (service role only)
- The nudge schedule (`pg_cron` + `pg_net`, both on the free plan)

The SQL is written to be safe to re-run.

### 2b. Nudges (optional)

Web Push uses the `push` Edge Function and five values in Supabase Vault. The scheduler checks for due reminders every minute and calls the function only when work is due.

1. Make a key pair for signing nudges: `npx web-push generate-vapid-keys`. Put the public key in `open-loops-config.js` as `VAPID_PUBLIC_KEY`.
2. Store the secrets in Vault (SQL editor), with your own values:

```sql
select vault.create_secret('https://YOUR_PROJECT.supabase.co/functions/v1/push', 'open_loops_push_url');
select vault.create_secret('<public key>',  'open_loops_vapid_public');
select vault.create_secret('<private key>', 'open_loops_vapid_private');
select vault.create_secret('<random string>', 'open_loops_cron_secret');
select vault.create_secret('<another random string>', 'open_loops_action_secret');
```

3. Deploy the function with JWT checks off (it checks every request itself: the scheduler's secret, a signed token for Done / Tomorrow, or the signed-in user for Send a test): `supabase functions deploy push --no-verify-jwt`.

Set `VAPID_PUBLIC_KEY` to `null` to hide Web Push in the PWA.

### Android reminders

The same sender handles Firebase Cloud Messaging (FCM) v1. When upgrading an existing web-only database, apply the [Android push migration](supabase/migrations/202612230001_android_push.sql) and deploy the [updated sender](supabase/functions/push/) together. The production project already has both.

The sender reads `open_loops_fcm` from Supabase Vault through the service-role-only `push_config()` function. Its Google service account has only `cloudmessaging.messages.create`. The scheduler-authenticated `validate-fcm` job checks the connection without delivering a notification. Use **Settings → Nudges → Send a test** on an opted-in phone to verify actual delivery.

### 3. Configure The App

Edit `open-loops-config.js`:

```js
window.OL_CONFIG = Object.freeze({
  APP_NAME: 'Open Loops',
  SUPABASE_URL: 'https://YOUR_PROJECT.supabase.co',
  SUPABASE_KEY: 'YOUR_PUBLISHABLE_KEY',
  EMAIL_REDIRECT_TO: null,
  VAPID_PUBLIC_KEY: null,   // see "2b. Nudges" above
  STORAGE_KEY: 'open_loops_data'
});
```

`EMAIL_REDIRECT_TO: null` auto-detects the current HTTP/HTTPS page URL. If you need to force a specific redirect, set it explicitly.

### 4. Add Redirect URLs

In Supabase, go to **Authentication -> URL Configuration** and add:

```text
http://localhost:8000/open-loops.html
https://openloops.auxila.cc/open-loops.html
https://openloops.auxila.cc/auth/android.html
https://YOUR_USERNAME.github.io/REPO_NAME/open-loops.html
```

Keep the existing browser redirects. The Android callback uses [verified App Links](https://openloops.auxila.cc/.well-known/assetlinks.json). The Resend email template should use `{{ .ConfirmationURL }}` to preserve the requested redirect.

---

## PWA upgrade checklist

For an existing deployment, review database migrations separately from web changes. Keep the Android release files listed above when updating the following PWA assets.

```text
open-loops.html
open-loops-config.js
open-loops-manifest.json
open-loops-sw.js
open-loops-icon-192-v4.png
open-loops-icon-512-v4.png
open-loops-nudge-192.png
open-loops-badge-96.png
open-loops-supabase.sql
supabase/functions/push/
docs/loop-behavior.md
index.html
README.md
```

Keep the older icon files too if existing installed PWAs may still request them:

```text
open-loops-icon-192.png
open-loops-icon-512.png
open-loops-icon-192-v2.png
open-loops-icon-512-v2.png
open-loops-icon-192-v3.png
open-loops-icon-512-v3.png
```

**On every PWA release, bump both** `CACHE` in `open-loops-sw.js` and `APP_VERSION` in `open-loops.html` (number and date). The new cache name is what tells installed apps there's a new version; `APP_VERSION` is what Settings → App version shows, so you can see which version a phone is running.

How installed PWAs pick up a release:

- The app checks for a new version whenever it's opened or brought back from the background, and once a minute while it stays open.
- The new version installs in the background, takes over, and the page reloads itself. It waits until no sheet is open and nothing is being typed, so a half-written loop is never lost.
- The page and config are always re-checked with the server, so GitHub Pages' 10-minute browser cache can't keep showing the old page after a release.
- Settings → App version shows the version number and has a **Check for update** button.

The icon filenames are versioned (`-v4`, the mascot) so browsers and installed PWAs have a clean cache break. Android refreshes an installed app's icon on its own within a day or so; if it still shows the old one, uninstall and reinstall the PWA (your loops stay in Supabase).

---

## How Sync Works

Every loop is one row in Supabase. The client keeps a signed-in local cache for speed and queues writes when the network is unreliable.

Key pieces:

- **One row per loop** - Different loops can sync independently.
- **Local queue** - Creates, updates, deletes, and restores are queued in `localStorage`.
- **Backoff retries** - Failed writes retry with backoff (4 s up to 60 s) instead of hammering Supabase. A write that never got an answer (offline, server down, paused project, Wi-Fi login page, expired sign-in) keeps retrying until it lands.
- **Dead queue** - Only a write the server understood and refused, five times, is moved aside so it doesn't block later edits. It stays on screen, keeps the status at "Still saving", and Retry sends it again.
- **Current sync vs history** - Dead-queue entries from before version 29 are history only and don't force the main UI into an error state.
- **Storage full** - If the browser has no room left, the queue lives in memory so changes still go out while the app is open, and the app says so once.
- **Pending local protection** - A server pull does not erase local changes that are still queued.
- **Realtime health tracking** - The app tracks whether the realtime channel is connected, connecting, or stale.
- **Auth lock safety** - Supabase auth callbacks stay synchronous and defer heavier async work.
- **Account-safe local storage** - Local data, queue, onboarding, focus cap, and diagnostics are scoped to the signed-in user.
- **Completed dates** - Closing a loop writes `completed_at`; reopening clears it.
- **Wake times** - Parking writes `wake_at`. Whichever signed-in device is open when it passes moves the loop back to Up next; doing it twice is harmless.
- **Newer columns, older database** - If `wake_at`/`details` don't exist yet, writes retry without them instead of filling the dead queue, and pulls keep this device's copy of those two fields.

If something looks wrong, open DevTools and use:

```js
openLoopsDebug.queue()     // pending writes
openLoopsDebug.dead()      // writes that failed repeatedly
openLoopsDebug.legacy()    // old unscoped local data kept aside
openLoopsDebug.clearDead() // clear old failed-write diagnostics
openLoopsDebug.retry()     // force queue drain and pull
```

---

## Smoke Test Before Release

After deploying, test on the real URL:

1. Open the app on desktop and phone with the same account.
2. Capture a loop on phone.
3. Confirm it appears on desktop without clicking tabs.
4. Shape it on desktop.
5. Confirm phone updates.
6. Close it.
7. Open Closed and confirm the Closed date appears.
8. Reopen it and confirm the Closed date disappears.
9. Confirm no stale "Still saving" banner remains when sync is healthy.
10. Park a loop with "Pick a day and time" set a minute or two ahead. Confirm it comes back to Up next (not Now) on both devices.
11. Ask: Reach out → Send… → In 3 days. Confirm it shows "Waiting on …" in Parked, and `wake_at` / `details.sentAt` are set in Supabase.
12. Schedule: shaping asks "When is it?" with empty Day and Time (no default). Pick a time 3 minutes ahead: the note under it says it nudges right then, Park is suggested, and the loop lands in Parked with "Nudge today …". Lock the phone: "“…” is now." arrives within a minute of that time, and the loop is in Up next. Not yet on a Schedule loop shows only a day-and-time picker. From the card, Put it on my calendar too → Google Calendar opens with that day and time; the .ics file opens in Apple Calendar; back in the app it asks "On your calendar?" and Yes closes it.
13. Let go of a loop and confirm a pebble (not a ring) appears on the Closed shelf.
14. On the installed PWA, open Settings → App version and confirm it shows the version you just released (tap Check for update if not).
15. Park two loops for a minute ahead, wait, and open Active: the sweep banner appears. Sweep them; each card's choice lands where it says.
16. Capture "call the bank friday", accept "Park until Fri 9:00 AM?" and confirm it lands in Parked with that wake time.
17. Tap your initial in the header: Your head opens with your email, a green Synced dot and Sign out at the top. Tap Share your month and save the image. It shows counts and colors only.
18. Settings → Nudges → flip **On this device**, allow the prompt, then Send a test. The test notification arrives on the phone within seconds.
18a. On a second browser, flip the switch and choose **Block** in the prompt: the switch stays off and shows the unblock steps for that browser. Allow notifications in its site settings and come back: nudges turn on by themselves.
19. Park a loop with "Pick a day and time" two minutes ahead and lock the phone. A wake-up nudge arrives within a minute of that time; Done closes the loop without opening the app.
20. Set the check-in time to a minute that has already passed: Settings says the next check-in is tomorrow, and nothing arrives today.
21. Opening: close the installed app completely and reopen it on a slow connection. Your loops appear at once, never "Your head is clear" first, and it opens on Active even if you last left it on Parked. On a browser where you've never signed in, signing in shows loop bars until your loops arrive.
22. Repeat: shape "1:1 every tuesday 3pm" as Schedule; When is it? fills in Tuesday, 3:00 PM and Every week. Change one meeting's time with Just this one: the next one is back on Tuesday. On a Do loop, ⋯ → Repeat → Every week. Close it: a toast says when the next one comes back, and it's in Parked with "Repeats every week". With nudges on, close a repeating loop from its nudge's Done instead: the next one is in Parked when you open the app.
23. Settings → Nudges → Hide what loops say, then Send a test and park a loop a minute ahead: the wake-up nudge says "A loop is back." with nothing from the loop.
24. With the app closed, tap a nudge: the installed app opens (not a browser tab), signed in.
25. Settings → Your data → Download your loops: a JSON file with every loop. On a test account, Delete account… → Delete everything: you're signed out, and in Supabase that user's loops, push rows and auth user are gone.
26. Flaky server: in the browser's dev tools, block requests to the Supabase host, capture two loops, wait two minutes, unblock and reload. Both loops are still there and reach Supabase.
27. With the device in dark mode, open Capture, focus its input and check that the app stays light. Settings should have no theme switch.

---

## File Structure

downloads/                   Signed Android APK
ota/website-v1/              Signed update manifest and numbered bundles
.well-known/assetlinks.json  Android signing certificate association
auth/android.html            Android sign-in fallback
supabase/migrations/         Database upgrades
```text
open-loops.html              Main app: HTML, CSS, and JS
open-loops-config.js         Supabase credentials and app config
open-loops-supabase.sql      Database schema, RLS policies, RPC, realtime, nudge table and schedule
open-loops-sw.js             Service worker: offline cache, updates, nudges (push + buttons)
open-loops-manifest.json     PWA manifest
open-loops-icon-192-v4.png   Current PWA icon (the mascot)
open-loops-icon-512-v4.png   Current large PWA icon (the mascot)
open-loops-nudge-192.png     The mascot (winking) shown on notifications
open-loops-badge-96.png      Small one-colour icon Android shows in the status bar for nudges
supabase/functions/push/     Scheduled reminders, Web Push and Android FCM
docs/loop-behavior.md        How loops behave: lifecycle, kinds, times, nudges, opening the app
open-loops-icon-192-v3.png   Previous icon (Clay C) kept for cache compatibility
open-loops-icon-512-v3.png   Previous large icon kept for cache compatibility
open-loops-icon-192-v2.png   Older icon kept for cache compatibility
open-loops-icon-512-v2.png   Previous large icon kept for cache compatibility
open-loops-icon-192.png      Legacy icon kept for cache compatibility
open-loops-icon-512.png      Legacy large icon kept for cache compatibility
index.html                   Landing page
why-voice-1.mp3 … -5.mp3     Voice-over for the Why story (Kokoro "Heart" voice, ~190KB total)
README.md                    This file
```

---

## Design Principles

- **Local save is sacred.** The UI updates immediately and the cloud catches up.
- **Sync should be quiet when healthy.** Errors should be visible only when they matter now.
- **Four lists** keep active work, parked items, incoming thoughts and completed loops separate.
- **Constraints are features.** The focus cap is there to reduce noise.
- **Static web deployment.** The PWA runs directly from the repository. Android releases have a separate build and signing process.

---

## Visual Design: Clay

The app and landing page use a Clay-inspired system.

- The app uses a warm cream canvas and dark green primary buttons.
- Headings use Inter with tight letter spacing.
- Each loop kind has a symbol and a color. Do uses a teal checkmark, Decide an ochre fork, Ask a pink speech bubble, Schedule a lavender calendar and Let go a peach breeze.
- A deep green card highlights the current focus. A sleepy mascot marks Parked, a curious one marks Inbox and a closed ring marks Closed.
- **Clay illustrations:** the soft 3D shapes are plain SVG with a lighting filter. The mascot (`mascotSvg()`, moods sleepy · awake · curious · cheeky · proud · calm) draws the header logo, empty screens and sheets; `mascotSvg(mood, { mark: true })` is the square crop used at logo size. The PNG icons are renders of the same SVG.
- Rounded buttons, sheets and cards keep the controls visually consistent.
- **Motion:** `Motion` and `Sound` modules in `open-loops.html`. `renderMain()` snapshots card positions before each render and plays the change after, so every action animates without touching its handler. On phones a sheet is a bottom sheet: it rises out of the screen's bottom edge, takes focus once it has landed, and slides back down when dismissed. Another tab opens at its top. Flights and sounds run only for this device's own taps, never for realtime updates from another device. "Reduce motion" turns flights into fades.
- **Sound:** synthesized with Web Audio (no audio files). One soft pluck, notes from D major pentatonic. An open loop is an unresolved interval; closing resolves it.
- Tokens live at the top of the `<style>` block in `open-loops.html`. Component treatments sit in the `CLAY COMPONENT LAYER` at the end of it.

---

## License

MIT. Use it, fork it, make it yours.
