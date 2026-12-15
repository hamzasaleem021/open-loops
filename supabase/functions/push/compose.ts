// What a nudge says. One voice: cheeky. Never streaks, never guilt.
//
// Three kinds of nudge:
//   • Wake-ups: the moment a parked loop's time comes. Loops that wake
//     together share one nudge.
//   • Schedule nudges: a Schedule loop's wake time is its time (details.at),
//     so this wake-up goes out right when it happens: "“Dentist” is now.",
//     on its own, never folded into a "3 loops woke up". (Version 27 set it
//     30 minutes early; those still say "in 30 min" until the SQL moves them.)
//   • The daily check-in, at the time the phone picked, and only when there
//     is something to say: the Sunday recap, or one loop that has gone stale
//     (at most weekly).

export type Loop = {
  id: string;
  raw_text: string;
  kind: string | null;
  status: string;
  prompt_answer?: string | null;
  updated_at: string;
  completed_at: string | null;
  wake_at: string | null;
  details?: Record<string, unknown> | null;
};

export type Sub = {
  stale: boolean;
  recap: boolean;
  last_stale_at: string | null;
  recent_lines: string[] | null;
  local_dow: number; // 0 = Sunday, in the phone's time zone
  hide_text?: boolean; // say nothing a loop says (a lock screen others see)
};

export type Nudge = {
  kind: 'wake' | 'schedule' | 'stale' | 'recap' | 'test';
  lineId: string;
  title: string;
  body: string;
  query: string; // where tapping it lands: sweep=1 · profile=1 · loop=<id>
  tag?: string;  // a fresh tag makes the phone ring again instead of quietly replacing
  loopId?: string;
  actions?: { action: string; title: string }[];
};

type Line = { id: string; title: string; body: string };

const LINES: Record<string, Line[]> = {
  wakeOne: [
    { id: 'w1a', title: '“{t}” is back.', body: 'You parked it until now. It’s in Up next.' },
    { id: 'w1b', title: 'Knock knock.', body: '“{t}” just woke up. Where does it go now?' },
    { id: 'w1c', title: 'Right on time.', body: '“{t}” is back in Up next. Thirty seconds to sort it?' },
  ],
  wakeAsk: [
    { id: 'wqa', title: 'Did {whoS} reply?', body: 'Time to check back on “{t}”.' },
    { id: 'wqb', title: 'Any word from {whoO}?', body: 'You said you’d check back on “{t}” about now.' },
  ],
  scheduleNow: [
    { id: 'n0a', title: '“{t}” is now.', body: 'You set it for {clock}. It’s in Up next.' },
    { id: 'n0b', title: 'It’s {clock}.', body: 'Time for “{t}”.' },
    { id: 'n0c', title: 'On the dot.', body: '“{t}” is happening now.' },
  ],
  // Version 27's early wake times, until the SQL moves them to the time itself.
  scheduleSoon: [
    { id: 'h1a', title: '“{t}” in {m}.', body: 'Starts at {clock}. It’s in Up next.' },
    { id: 'h1b', title: '{m} to “{t}”.', body: 'Heads up: it starts at {clock}.' },
  ],
  wakeMany: [
    { id: 'wNa', title: '{n} loops just woke up.', body: 'They’re in Up next. Thirty seconds to sort them?' },
    { id: 'wNb', title: 'Rise and sort.', body: '{n} loops are back. Pick a Now, send the rest where they belong.' },
    { id: 'wNc', title: '{n} loops, one sweep.', body: 'They’re awake. You decide where they go.' },
  ],
  stale: [
    { id: 'sa', title: 'Rent-free for {d} days.', body: '“{t}” has been living in your head. Evict it?' },
    { id: 'sb', title: 'This one’s drying out.', body: '“{t}” hasn’t been touched in {d} days. Still yours?' },
    { id: 'sc', title: '{d} days, no visitors.', body: '“{t}” is gathering dust. Keep it, park it, or let it go?' },
  ],
  recap: [
    { id: 'ra', title: '{n} thing{s} out of your head.', body: 'That’s this week. Come see your shelf.' },
    { id: 'rb', title: '{n} ring{s} on the shelf this week.', body: 'Not bad at all. Want a look?' },
  ],
};

// The same moments for a phone that hides what loops say: nothing from a
// loop's text or note, not even who an Ask is for.
const PRIVATE_LINES: Record<string, Line[]> = {
  wakeOne: [
    { id: 'pw1', title: 'A loop is back.', body: 'You parked it until now. It’s in Up next.' },
    { id: 'pw2', title: 'Right on time.', body: 'A loop just woke up. Thirty seconds to sort it?' },
  ],
  wakeAsk: [
    { id: 'pq1', title: 'Time to check back.', body: 'An Ask you sent is back in Up next.' },
  ],
  scheduleNow: [
    { id: 'pn1', title: 'It’s {clock}.', body: 'Something you scheduled is now.' },
  ],
  scheduleSoon: [
    { id: 'ph1', title: 'In {m}.', body: 'Something you scheduled starts at {clock}.' },
  ],
  stale: [
    { id: 'ps1', title: 'A loop has gone quiet.', body: 'Untouched for {d} days. Still yours?' },
  ],
};
function lines(kind: string, hide: boolean | undefined): Line[] {
  return (hide && PRIVATE_LINES[kind]) || LINES[kind];
}

const DAY = 86400000;
const STALE_DAYS = 21;

export function short(text: string, max = 48): string {
  const s = String(text || '').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  let out = '';
  const segments = typeof Intl.Segmenter === 'function' ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), x => x.segment) : Array.from(s);
  for (const segment of segments) { if (out.length + segment.length > max - 1) break; out += segment; }
  return out.trimEnd() + '…';
}

function fill(line: Line, vars: Record<string, string | number>): Line {
  const f = (s: string) => s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : ''));
  return { id: line.id, title: f(line.title), body: f(line.body) };
}

// Fresh copy every time: skip lines this phone saw recently, and vary the
// choice so it doesn't settle into one favourite.
export function pickLine(lines: Line[], recent: string[], seed: number): Line {
  const unseen = lines.filter(l => !recent.includes(l.id));
  const pool = unseen.length ? unseen : lines;
  return pool[Math.abs(seed) % pool.length];
}

// Who an Ask is for, by the same rules as the app's parseAsk()/askOf():
// "Bilal: can he…", "Bilal - can he…", "Priya, can she…", "Ask Sam if…",
// "Ask Sam to…/for…/about…", or a note that is just the name. The note
// first, then the loop's own text ("Ask Bilal for the contract").
const ASK_OPENERS = /^(can|could|would|will|should|might|did|does|do|is|are|was|were|has|have|had|please|when|what|where|who|how|any|just|quick)\b/i;
function validAskName(name: string): boolean {
  return !!name && !/\d/.test(name) && !/^(?:re|note|urgent|todo|fyi|important)$/i.test(name.trim());
}
function whoIn(text: string | null | undefined, nameAlone: boolean): string {
  const s = String(text || '').trim();
  const label = /^(?:re|note|urgent|todo|fyi|important):\s+(.+)$/i.exec(s);
  if (label) { const nested = whoIn(label[1], false); if (nested) return nested; }
  let m = /^([^:\n]{1,40}?)\s*(?::|\s[—–-]\s)\s*([\s\S]+)$/.exec(s);
  if (m && m[2].trim() && m[1].trim().split(/\s+/).length <= 4 && validAskName(m[1].trim())) return m[1].trim();
  m = /^([^\s,:\d][^,:\n\d]{0,30}?),\s+([\s\S]+)$/.exec(s);
  if (m && m[1].trim().split(/\s+/).length <= 3 && validAskName(m[1].trim()) && ASK_OPENERS.test(m[2])) return m[1].trim();
  m = /^(?:ask|check with|ping|text|email|message)\s+(.{1,40}?)\s+(?:if|whether|to|for|about)\s+/i.exec(s);
  if (m) { const name = m[1].replace(/\s+\([^()]{1,20}\)$/, '').replace(/[,.]$/, ''); return validAskName(name) && name.split(/\s+/).length <= 4 ? name : ''; }
  const words = s.split(/\s+/);
  if (nameAlone && s && validAskName(s) && /^(?:the|my|our)\s+(?:agent|manager|landlord|team|bank|doctor|lawyer|accountant)$/i.test(s)) return s;
  if (nameAlone && s && validAskName(s) && !/^(?:the|my|our)\s/i.test(s) && /^[\p{L}'’.-]+(?:\s+[\p{L}'’.-]+){0,2}$/u.test(s) &&
      (words.length === 1 || words.every(w => /^\p{Lu}/u.test(w)))) return s;
  return '';
}
export function askWho(note: string | null | undefined, rawText?: string | null): string {
  return whoIn(note, true) || whoIn(rawText, false);
}

// The app sets a Schedule loop's wake time to its time (details.at). Only that
// wake-up is a Schedule nudge (version 27's 30-minutes-early one too): an
// older app may have parked a Schedule loop until some other time, and
// "is now" four days early would be nonsense, so that one stays an ordinary
// wake-up.
export const LEGACY_EARLY_MIN = 30;
// How late a "now" nudge may still arrive (a phone that was offline, a slow
// run). Later than this, the app's "Did it happen?" is the better question.
export const NOW_GRACE_MIN = 15;
export function eventAt(l: Loop): number | null {
  const at = l.kind === 'schedule' && l.details && typeof l.details === 'object' ? (l.details as Record<string, unknown>).at : null;
  const t = typeof at === 'string' ? Date.parse(at) : NaN;
  return Number.isFinite(t) ? t : null;
}
export function isScheduleNudge(l: Loop): boolean {
  const at = eventAt(l);
  const wake = l.wake_at ? Date.parse(l.wake_at) : NaN;
  return at !== null && Number.isFinite(wake) &&
    (Math.abs(wake - at) < 60000 || Math.abs(wake - (at - LEGACY_EARLY_MIN * 60000)) < 60000);
}
// How long a Schedule nudge may wait on the way to the phone, in seconds.
// An early ("in 30 min") one must land before the start; a "now" one may be
// up to NOW_GRACE_MIN late. 0 or less: too late, don't send.
export function scheduleNudgeTtl(l: Loop, now: Date): number {
  const at = eventAt(l);
  if (at === null) return 0;
  const untilStart = Math.floor((at - now.getTime()) / 1000);
  return untilStart >= 60 ? untilStart : Math.floor((at + NOW_GRACE_MIN * 60000 - now.getTime()) / 1000);
}

function clockIn(ms: number, tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz || 'UTC' }).format(new Date(ms));
  } catch {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(ms));
  }
}
function minutesText(m: number): string {
  return m === 1 ? '1 min' : `${m} min`;
}

// One Schedule loop's nudge, said from the real time left: "is now" at its
// time (and up to NOW_GRACE_MIN late), "in 12 min" for a version-27 early
// one. Null when it's too late to be useful: the app asks "Did it happen?".
export function composeScheduleNudge(sub: { recent_lines: string[] | null; tz: string; hide_text?: boolean }, l: Loop, now: Date): Nudge | null {
  const at = eventAt(l);
  if (at === null) return null;
  const m = Math.round((at - now.getTime()) / 60000);
  if (m < 1 && now.getTime() - at > NOW_GRACE_MIN * 60000) return null;
  const vars = { t: short(l.raw_text), m: minutesText(m), clock: clockIn(at, sub.tz) };
  const line = fill(pickLine(lines(m >= 1 ? 'scheduleSoon' : 'scheduleNow', sub.hide_text), sub.recent_lines || [], Math.floor(now.getTime() / 60000)), vars);
  return {
    kind: 'schedule', lineId: line.id, title: line.title, body: line.body,
    query: `loop=${encodeURIComponent(l.id)}`, tag: `open-loops-time-${l.id}`, loopId: l.id,
    // Done only: "Tomorrow at 9" makes no sense for something happening now.
    actions: [{ action: 'done', title: 'Done' }],
  };
}

// Loops that woke since this phone's last check (already picked by the
// caller), oldest wake first.
export function composeWake(sub: { recent_lines: string[] | null; hide_text?: boolean }, woke: Loop[], now: Date): Nudge | null {
  if (!woke.length) return null;
  const recent = sub.recent_lines || [];
  const seed = Math.floor(now.getTime() / 60000);
  if (woke.length === 1) {
    const l = woke[0];
    const d = l.details && typeof l.details === 'object' ? l.details : {};
    const t = short(l.raw_text);
    const waitingOnSomeone = l.kind === 'ask' && !!d.sentAt;
    const who = waitingOnSomeone ? askWho(l.prompt_answer, l.raw_text) : '';
    const line = waitingOnSomeone
      ? fill(pickLine(lines('wakeAsk', sub.hide_text), recent, seed), { t, whoS: who || 'they', whoO: who || 'them' })
      : fill(pickLine(lines('wakeOne', sub.hide_text), recent, seed), { t });
    return {
      kind: 'wake', lineId: line.id, title: line.title, body: line.body, query: 'sweep=1',
      tag: `open-loops-wake-${l.id}`, loopId: l.id, actions: doneTomorrow(),
    };
  }
  const line = fill(pickLine(LINES.wakeMany, recent, seed), { n: woke.length });
  return { kind: 'wake', lineId: line.id, title: line.title, body: line.body, query: 'sweep=1', tag: 'open-loops-wake' };
}

// The daily check-in: Sunday recap first, then a weekly "Still yours?".
export function composeNudge(sub: Sub, loops: Loop[], now: Date): Nudge | null {
  const t = now.getTime();
  const recent = sub.recent_lines || [];
  const dayNumber = Math.floor(t / DAY);
  const time = (v: string | null) => (v ? new Date(v).getTime() : NaN);

  if (sub.recap && sub.local_dow === 0) {
    const week = loops.filter(l => l.status === 'released' && time(l.completed_at) > t - 7 * DAY);
    if (week.length) {
      const n = week.length;
      const line = fill(pickLine(LINES.recap, recent, dayNumber), { n, s: n === 1 ? '' : 's' });
      return { kind: 'recap', lineId: line.id, title: line.title, body: line.body, query: 'profile=1' };
    }
  }

  if (sub.stale && !(time(sub.last_stale_at) > t - 6.5 * DAY)) {
    // A Schedule loop waiting for its date isn't stale, however long ago it was touched.
    const stale = loops
      .filter(l => (l.status === 'active' || (l.status === 'waiting' && !l.wake_at)) && !((eventAt(l) ?? 0) > t) && time(l.updated_at) <= t - STALE_DAYS * DAY)
      .sort((a, b) => time(a.updated_at) - time(b.updated_at));
    if (stale.length) {
      const l = stale[0];
      const d = Math.floor((t - time(l.updated_at)) / DAY);
      const line = fill(pickLine(lines('stale', sub.hide_text), recent, dayNumber), { t: short(l.raw_text), d });
      return { kind: 'stale', lineId: line.id, title: line.title, body: line.body, query: `loop=${encodeURIComponent(l.id)}`, loopId: l.id, actions: doneTomorrow() };
    }
  }

  return null;
}

export function composeTest(sub: { nudge_time?: string | null }): Nudge {
  const at = String(sub.nudge_time || '09:00').slice(0, 5);
  return {
    kind: 'test', lineId: 'test', title: 'Hello from your loops.',
    body: `This is what a nudge looks like. Wake-ups come right on time; check-ins around ${at}.`,
    query: 'sweep=1', tag: 'open-loops-test',
  };
}

function doneTomorrow() {
  return [{ action: 'done', title: 'Done' }, { action: 'tomorrow', title: 'Tomorrow' }];
}
