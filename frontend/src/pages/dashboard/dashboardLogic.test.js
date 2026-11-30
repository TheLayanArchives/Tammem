/* Run with: npm test   (Node's built-in test runner, no extra package) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  daysUntil,
  classifyLicense,
  groupLicenses,
  buildAlertSummary,
  findNextDeadline,
  isIsoDate,
  checkNewExpiry,
} from './dashboardLogic.js';

const TODAY = '2026-11-08';
const lic = (id, expiryDate) => ({ id, expiryDate });

test('daysUntil counts whole days, past is negative', () => {
  assert.equal(daysUntil('2026-11-08', TODAY), 0);
  assert.equal(daysUntil('2026-11-15', TODAY), 7);
  assert.equal(daysUntil('2026-10-28', TODAY), -11);
});

test('daysUntil crosses month, year and leap-day boundaries', () => {
  assert.equal(daysUntil('2026-12-01', '2026-11-30'), 1);
  assert.equal(daysUntil('2027-01-01', '2026-12-31'), 1);
  assert.equal(daysUntil('2028-03-01', '2028-02-28'), 2); // 2028 is a leap year
});

test('classifyLicense uses 0 and 90 as the edges', () => {
  assert.equal(classifyLicense(-1), 'expired');
  assert.equal(classifyLicense(0), 'soon');
  assert.equal(classifyLicense(90), 'soon');
  assert.equal(classifyLicense(91), 'active');
});

test('a missing expiry date is tracked as missing, not valid or expired', () => {
  const groups = groupLicenses([lic('unknown', null)], TODAY);
  assert.equal(groups.noDate[0].status, 'noDate');
  assert.equal(groups.expired.length, 0);
  assert.equal(groups.active.length, 0);
  assert.equal(findNextDeadline([lic('unknown', null)], TODAY), null);
});

test('groupLicenses sorts each group by urgency', () => {
  const groups = groupLicenses(
    [lic('cr', '2027-09-21'), lic('signage', '2027-01-27'), lic('chamber', '2026-10-28'), lic('civil', '2026-11-15')],
    TODAY,
  );
  assert.deepEqual(groups.expired.map((l) => l.id), ['chamber']);
  assert.deepEqual(groups.soon.map((l) => l.id), ['civil', 'signage']);
  assert.deepEqual(groups.active.map((l) => l.id), ['cr']);
});

test('buildAlertSummary counts license alerts but not unread regulatory updates', () => {
  const summary = buildAlertSummary({
    licenses: [lic('a', '2026-10-01'), lic('b', '2026-12-01'), lic('c', '2028-01-01')],
    updates: [{ isRead: false }, { isRead: true }, { isRead: false }],
    today: TODAY,
  });
  assert.deepEqual(summary, { hasLicenses: true, expired: 1, soon: 1, newUpdates: 0 });
});

test('buildAlertSummary with nothing', () => {
  assert.deepEqual(buildAlertSummary({ today: TODAY }), { hasLicenses: false, expired: 0, soon: 0, newUpdates: 0 });
});

test('findNextDeadline skips expired licenses and counts today', () => {
  assert.equal(findNextDeadline([lic('old', '2026-10-01'), lic('later', '2027-01-01'), lic('next', '2026-11-15')], TODAY).id, 'next');
  assert.equal(findNextDeadline([lic('today', TODAY)], TODAY).id, 'today');
  assert.equal(findNextDeadline([lic('old', '2026-10-01')], TODAY), null);
  assert.equal(findNextDeadline([], TODAY), null);
});


test('isIsoDate accepts real dates only', () => {
  assert.equal(isIsoDate('2027-02-28'), true);
  assert.equal(isIsoDate('2028-02-29'), true);
  assert.equal(isIsoDate('2027-02-30'), false);
  assert.equal(isIsoDate('28-02-2027'), false);
  assert.equal(isIsoDate(''), false);
});

test('checkNewExpiry: required, invalid, must be later than the current date', () => {
  assert.equal(checkNewExpiry('', '2026-10-28'), 'required');
  assert.equal(checkNewExpiry('2026-13-01', '2026-10-28'), 'invalid');
  assert.equal(checkNewExpiry('2026-10-28', '2026-10-28'), 'notLater');
  assert.equal(checkNewExpiry('2026-10-01', '2026-10-28'), 'notLater');
  assert.equal(checkNewExpiry('2027-10-28', '2026-10-28'), null);
});
