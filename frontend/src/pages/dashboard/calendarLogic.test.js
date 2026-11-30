/* Run with: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  monthOf,
  addMonths,
  addDaysIso,
  shiftMonthIso,
  weekStartIso,
  weekEndIso,
  buildMonthGrid,
  urgencyOf,
  buildCalendarItems,
  filterItems,
  groupByDate,
  upcomingItems,
  dayTone,
  checkEvent,
  cleanEvent,
} from './calendarLogic.js';

const TODAY = '2026-11-08';

/* ---------- monthly grid and navigation ---------- */

test('November 2026 starts on Sunday and needs 5 weeks', () => {
  const weeks = buildMonthGrid({ year: 2026, month: 10 });
  assert.equal(weeks.length, 5);
  assert.deepEqual(weeks[0][0], { iso: '2026-11-01', day: 1, inMonth: true });
  assert.equal(weeks[4][1].iso, '2026-11-30');
  assert.deepEqual(weeks[4][6], { iso: '2026-12-05', day: 5, inMonth: false });
});

test('weeks always run Sunday → Saturday, with neighbouring days dimmed', () => {
  const weeks = buildMonthGrid({ year: 2027, month: 0 }); // 1 Jan 2027 is a Friday
  assert.equal(weeks[0][0].iso, '2026-12-27');
  assert.equal(weeks[0][0].inMonth, false);
  assert.equal(weeks[0][5].iso, '2027-01-01');
  weeks.forEach((week) => assert.equal(week.length, 7));
});

test('February 2026 fits exactly in 4 weeks; months that need 6 get 6', () => {
  assert.equal(buildMonthGrid({ year: 2026, month: 1 }).length, 4); // 1 Feb 2026 = Sunday, 28 days
  assert.equal(buildMonthGrid({ year: 2026, month: 7 }).length, 6); // August 2026
});

test('month navigation crosses years both ways', () => {
  assert.deepEqual(addMonths({ year: 2026, month: 11 }, 1), { year: 2027, month: 0 });
  assert.deepEqual(addMonths({ year: 2027, month: 0 }, -1), { year: 2026, month: 11 });
  assert.deepEqual(addMonths({ year: 2026, month: 10 }, -23), { year: 2024, month: 11 });
  assert.deepEqual(monthOf(TODAY), { year: 2026, month: 10 });
});

test('keyboard steps: days, weeks, month with clamping', () => {
  assert.equal(addDaysIso('2026-11-30', 1), '2026-12-01');
  assert.equal(addDaysIso('2026-11-01', -1), '2026-10-31');
  assert.equal(weekStartIso('2026-11-11'), '2026-11-08'); // Wednesday → Sunday
  assert.equal(weekEndIso('2026-11-11'), '2026-11-14'); // → Saturday
  assert.equal(shiftMonthIso('2027-01-31', 1), '2027-02-28');
  assert.equal(shiftMonthIso('2028-03-31', -1), '2028-02-29');
});

/* ---------- items, grouping, license synchronisation ---------- */

const licenses = [
  { id: 'chamber', expiryDate: '2026-10-28' },
  { id: 'civil', expiryDate: '2026-11-15' },
  { id: 'license', expiryDate: '2027-01-02' },
];
const deadlines = [{ id: 'vat', date: '2026-11-30' }];
const events = [
  { id: 'e1', date: '2026-11-15', title: 'Prepare documents', note: '' },
  { id: 'e2', date: '2026-11-24', title: 'Stock count', note: '' },
];

test('urgency: expired, ≤7 days, ≤30 days, later', () => {
  assert.deepEqual([-1, 0, 7, 8, 30, 31].map(urgencyOf), ['expired', 'urgent', 'urgent', 'soon', 'soon', 'later']);
});

test('items are built from licenses, deadlines and events — one per record', () => {
  const items = buildCalendarItems({ licenses, deadlines, events, today: TODAY });
  assert.equal(items.length, 6);
  const civil = items.find((i) => i.key === 'license-civil');
  assert.deepEqual([civil.date, civil.days, civil.urgency, civil.official], ['2026-11-15', 7, 'urgent', true]);
  assert.equal(items.find((i) => i.key === 'deadline-vat').urgency, 'soon');
  assert.equal(items.find((i) => i.key === 'event-e1').official, false);
});

test('an updated license expiry moves its calendar item; nothing is duplicated', () => {
  const renewed = licenses.map((l) => (l.id === 'civil' ? { ...l, expiryDate: '2027-11-15' } : l));
  const items = buildCalendarItems({ licenses: renewed, deadlines, events, today: TODAY });
  const civilItems = items.filter((i) => i.key === 'license-civil');
  assert.equal(civilItems.length, 1);
  assert.equal(civilItems[0].date, '2027-11-15');
  assert.equal(civilItems[0].urgency, 'later');
  assert.equal(groupByDate(items)['2026-11-15'].map((i) => i.key).join(), 'event-e1');
});

test('groupByDate orders a day: license, deadline, then user events', () => {
  const sameDay = [{ id: 'x', date: '2026-11-15' }];
  const items = buildCalendarItems({ licenses, deadlines: sameDay, events, today: TODAY });
  assert.deepEqual(groupByDate(items)['2026-11-15'].map((i) => i.kind), ['license', 'deadline', 'event']);
});

test('filters: all, official only, mine only', () => {
  const items = buildCalendarItems({ licenses, deadlines, events, today: TODAY });
  assert.equal(filterItems(items, 'all').length, 6);
  assert.deepEqual(filterItems(items, 'official').map((i) => i.kind).sort(), ['deadline', 'license', 'license', 'license']);
  assert.deepEqual(filterItems(items, 'mine').map((i) => i.key), ['event-e1', 'event-e2']);
});

test('upcoming: from today on, in order, limited', () => {
  const items = buildCalendarItems({ licenses, deadlines, events, today: TODAY });
  assert.deepEqual(upcomingItems(items, TODAY, 3).map((i) => i.key), ['license-civil', 'event-e1', 'event-e2']);
  assert.ok(!upcomingItems(items, TODAY, 10).some((i) => i.key === 'license-chamber')); // already expired
});

test('dayTone uses the most urgent official item; user events alone give none', () => {
  const items = buildCalendarItems({ licenses, deadlines, events, today: TODAY });
  const byDate = groupByDate(items);
  assert.equal(dayTone(byDate['2026-11-15']), 'urgent');
  assert.equal(dayTone(byDate['2026-11-24']), null);
  assert.equal(dayTone(byDate['2026-10-28']), 'expired');
});

/* ---------- event validation ---------- */

test('checkEvent: title and date required; lengths and real dates checked', () => {
  assert.deepEqual(checkEvent({}), { title: 'required', date: 'required' });
  assert.deepEqual(checkEvent({ title: '   ', date: '2026-11-20' }), { title: 'required' });
  assert.deepEqual(checkEvent({ title: 'x'.repeat(61), date: '2026-02-30' }), { title: 'tooLong', date: 'invalid' });
  assert.deepEqual(checkEvent({ title: 'Meeting', date: '2026-11-20', note: 'y'.repeat(141) }), { note: 'tooLong' });
  assert.deepEqual(checkEvent({ title: 'Past meeting', date: '2025-01-05' }), {}); // past dates are allowed
});

test('cleanEvent trims text before saving', () => {
  assert.deepEqual(cleanEvent({ title: '  Meeting ', date: '2026-11-20', note: ' bring files ' }), {
    title: 'Meeting',
    date: '2026-11-20',
    note: 'bring files',
  });
});
