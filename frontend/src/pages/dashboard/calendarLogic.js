/* ---------------------------------------------------------
   Calendar logic — plain functions, no React.
   Run the tests with:  npm test

   The calendar shows three kinds of items:
     license  — the expiry date of a license, READ from the license
                record every time (never copied), so a date updated in
                "Licenses & Renewals" moves here automatically
     deadline — a government deadline from `deadlines` (read-only)
     event    — the user's own event (title, date, optional note)

   Dates are 'YYYY-MM-DD' strings and all maths is done in UTC, so a
   device's time zone can never move an item to another day.
   Weeks start on Sunday (Gregorian calendar).
   --------------------------------------------------------- */
import { daysUntil, isIsoDate } from './dashboardLogic.js';

export const TITLE_MAX = 60;
export const NOTE_MAX = 140;

/* ---------- dates ---------- */

const pad = (n) => String(n).padStart(2, '0');
const toIso = (date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
const fromIso = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/** '2026-11-08' → { year: 2026, month: 10 }  (month is 0–11, like Date) */
export function monthOf(iso) {
  const date = fromIso(iso);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

/** { year, month } moved by `n` months (n can be negative). */
export function addMonths({ year, month }, n) {
  const total = year * 12 + month + n;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

export function sameMonth(a, b) {
  return a.year === b.year && a.month === b.month;
}

/** iso moved by `n` days. */
export function addDaysIso(iso, n) {
  const date = fromIso(iso);
  date.setUTCDate(date.getUTCDate() + n);
  return toIso(date);
}

/** Same day number in another month, clamped (31 Jan + 1 month → 28/29 Feb). */
export function shiftMonthIso(iso, n) {
  const day = fromIso(iso).getUTCDate();
  const target = addMonths(monthOf(iso), n);
  const lastDay = new Date(Date.UTC(target.year, target.month + 1, 0)).getUTCDate();
  return toIso(new Date(Date.UTC(target.year, target.month, Math.min(day, lastDay))));
}

/** First (Sunday) and last (Saturday) day of the week that contains `iso`. */
export function weekStartIso(iso) {
  return addDaysIso(iso, -fromIso(iso).getUTCDay());
}
export function weekEndIso(iso) {
  return addDaysIso(iso, 6 - fromIso(iso).getUTCDay());
}

/**
 * The month as weeks of 7 days, Sunday first. Only the weeks the month
 * needs (4–6). Days from the neighbouring months fill the first and last week.
 * → [[{ iso, day, inMonth }, × 7], …]
 */
export function buildMonthGrid({ year, month }) {
  const first = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const lead = first.getUTCDay();
  const total = Math.ceil((lead + daysInMonth) / 7) * 7;
  const weeks = [];
  for (let i = 0; i < total; i += 1) {
    const date = new Date(Date.UTC(year, month, 1 + i - lead));
    if (i % 7 === 0) weeks.push([]);
    weeks.at(-1).push({ iso: toIso(date), day: date.getUTCDate(), inMonth: date.getUTCMonth() === month });
  }
  return weeks;
}

/* ---------- items ---------- */

/** expired (<0) · urgent (≤7 days) · soon (≤30) · later */
export function urgencyOf(days) {
  if (days < 0) return 'expired';
  if (days <= 7) return 'urgent';
  if (days <= 30) return 'soon';
  return 'later';
}

const KIND_ORDER = { license: 0, deadline: 1, event: 2 };
const URGENCY_ORDER = { expired: 0, urgent: 1, soon: 2, later: 3, none: 4 };

/**
 * All calendar items for one business. License dates are taken from the
 * license records as they are NOW — this is what keeps the calendar in
 * step with expiry updates, with no duplicate events.
 */
export function buildCalendarItems({ licenses = [], deadlines = [], events = [], today }) {
  const official = (kind, record, date) => {
    const days = daysUntil(date, today);
    return { key: `${kind}-${record.id}`, kind, date, days, urgency: urgencyOf(days), official: true, record };
  };
  return [
    ...licenses
      .filter((license) => license.expiryDate)
      .map((license) => official('license', license, license.expiryDate)),
    ...deadlines.map((deadline) => official('deadline', deadline, deadline.date)),
    ...events.map((event) => ({
      key: `event-${event.id}`,
      kind: 'event',
      date: event.date,
      days: daysUntil(event.date, today),
      urgency: 'none',
      official: false,
      record: event,
    })),
  ];
}

/** 'all' · 'official' (licenses + deadlines) · 'mine' (user events) */
export function filterItems(items, filter = 'all') {
  if (filter === 'official') return items.filter((item) => item.official);
  if (filter === 'mine') return items.filter((item) => !item.official);
  return items;
}

/** Order within one day: licenses, then deadlines, then events; most urgent first. */
export function compareItems(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (KIND_ORDER[a.kind] !== KIND_ORDER[b.kind]) return KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
  return URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency];
}

/** { '2026-11-15': [items…], … } each day already in display order. */
export function groupByDate(items) {
  const groups = {};
  items.forEach((item) => {
    (groups[item.date] ??= []).push(item);
  });
  Object.values(groups).forEach((list) => list.sort(compareItems));
  return groups;
}

/** The next `limit` items from today on (today included). */
export function upcomingItems(items, today, limit = 4) {
  return items.filter((item) => item.date >= today).sort(compareItems).slice(0, limit);
}

/** The most urgent OFFICIAL item of a day decides the day's colour (or null). */
export function dayTone(dayItems = []) {
  const official = dayItems.filter((item) => item.official);
  if (!official.length) return null;
  return official.reduce((best, item) => (URGENCY_ORDER[item.urgency] < URGENCY_ORDER[best.urgency] ? item : best)).urgency;
}

/* ---------- user events ---------- */

/**
 * Checks an event before saving.
 * → {} when valid, otherwise { title?, date?, note? } with
 *   'required' | 'tooLong' | 'invalid'.  Past dates are allowed.
 */
export function checkEvent({ title = '', date = '', note = '' } = {}) {
  const errors = {};
  const cleanTitle = String(title).trim();
  if (!cleanTitle) errors.title = 'required';
  else if (cleanTitle.length > TITLE_MAX) errors.title = 'tooLong';
  if (!date) errors.date = 'required';
  else if (!isIsoDate(date)) errors.date = 'invalid';
  if (String(note).trim().length > NOTE_MAX) errors.note = 'tooLong';
  return errors;
}

/** Trimmed copy of the fields that are saved. */
export function cleanEvent({ title = '', date = '', note = '' }) {
  return { title: String(title).trim(), date, note: String(note).trim() };
}
