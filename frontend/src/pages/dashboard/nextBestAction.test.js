/* Run with: npm test */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankActions } from './nextBestAction.js';

const TODAY = '2026-11-08';
const lic = (id, expiryDate) => ({ id, expiryDate });
const upd = (id, publishedAt, extra = {}) => ({ id, publishedAt, requiresAction: true, isReviewed: false, ...extra });
const keys = (actions) => actions.map((a) => a.key);

// The approved Lamsa sample: chamber expired, Civil Defense in 7 days, license 55, signage 80, CR 317
const LAMSA = [
  lic('cr', '2027-09-21'),
  lic('signage', '2027-01-27'),
  lic('license', '2027-01-02'),
  lic('civil', '2026-11-15'),
  lic('chamber', '2026-10-28'),
];

test('order: expired → ≤30 days → 31–90 days; updates are informational only', () => {
  const actions = rankActions({ licenses: LAMSA, updates: [upd('hr', '2026-10-25')], today: TODAY });
  assert.deepEqual(keys(actions), ['license-chamber', 'license-civil', 'license-license', 'license-signage']);
  assert.deepEqual(actions.map((a) => a.level), ['expired', 'urgent', 'soon', 'soon']);
});

test('licenses valid for more than 90 days never create an action', () => {
  assert.deepEqual(keys(rankActions({ licenses: [lic('cr', '2027-09-21')], today: TODAY })), []);
});

test('several expired licenses: most overdue first', () => {
  const actions = rankActions({ licenses: [lic('a', '2026-11-01'), lic('b', '2026-09-01')], today: TODAY });
  assert.deepEqual(keys(actions), ['license-b', 'license-a']);
});

test('30 days is urgent, 31 days is not; regulatory updates do not rank', () => {
  const actions = rankActions({ licenses: [lic('d31', '2026-12-09'), lic('d30', '2026-12-08')], updates: [upd('u', '2026-11-01')], today: TODAY });
  assert.deepEqual(keys(actions), ['license-d30', 'license-d31']);
});

test('expiring today is urgent with 0 days', () => {
  const [first] = rankActions({ licenses: [lic('t', TODAY)], today: TODAY });
  assert.equal(first.level, 'urgent');
  assert.equal(first.days, 0);
});

test('regulatory updates do not create Next Best Actions', () => {
  const actions = rankActions({
    updates: [upd('old', '2026-09-01'), upd('new', '2026-10-01'), upd('done', '2026-10-05', { isReviewed: true }), upd('info', '2026-10-06', { requiresAction: false })],
    today: TODAY,
  });
  assert.deepEqual(keys(actions), []);
});

test('after renewing the expired license, the next priority moves up', () => {
  const renewed = LAMSA.map((l) => (l.id === 'chamber' ? lic('chamber', '2027-11-08') : l));
  assert.equal(rankActions({ licenses: renewed, today: TODAY })[0].key, 'license-civil');
});

test('nothing to do → empty list (all-clear state)', () => {
  assert.deepEqual(rankActions({ today: TODAY }), []);
});
