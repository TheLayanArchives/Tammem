/* Run with: npm test
   Tests the calendar event functions of the REAL service (in-memory demo store).
   The app's imports leave out ".js" (Vite adds it); the small hook below does
   the same for Node, for this test only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

const addJs = `
export async function resolve(specifier, context, next) {
  try { return await next(specifier, context); }
  catch (error) {
    if (specifier.startsWith('.') && !specifier.endsWith('.js')) return next(specifier + '.js', context);
    throw error;
  }
}`;
register(`data:text/javascript,${encodeURIComponent(addJs)}`);

const service = await import('./dashboardService.js');
const { getBusinessDashboard, createEvent, updateEvent, deleteEvent, updateLicenseExpiry } = service;

const ids = (events) => events.map((e) => e.id);

test('create, edit and delete an event — the change stays after loading again', async () => {
  const demo = 'test-crud';
  const created = await createEvent({ businessId: 21, demo, event: { title: '  Visit bank ', date: '2026-11-20', note: '' } });
  const mine = created.at(-1);
  assert.deepEqual([mine.title, mine.date], ['Visit bank', '2026-11-20']);
  assert.equal(created.length, 4); // 3 sample events + 1

  const edited = await updateEvent({ businessId: 21, demo, eventId: mine.id, event: { title: 'Visit bank', date: '2026-11-21', note: 'IBAN letter' } });
  assert.deepEqual(edited.find((e) => e.id === mine.id), { id: mine.id, title: 'Visit bank', date: '2026-11-21', note: 'IBAN letter' });

  const left = await deleteEvent({ businessId: 21, demo, eventId: 'e1' });
  assert.deepEqual(ids(left), ['e2', 'e3', mine.id]);

  const reloaded = await getBusinessDashboard({ businessId: 21, demo });
  assert.deepEqual(ids(reloaded.events), ['e2', 'e3', mine.id]);
});

test('invalid events are refused and nothing is saved', async () => {
  const demo = 'test-invalid';
  await assert.rejects(createEvent({ businessId: 21, demo, event: { title: '', date: '2026-11-20' } }), { code: 'invalid_event:title:required' });
  await assert.rejects(createEvent({ businessId: 21, demo, event: { title: 'X', date: '2026-02-30' } }), { code: 'invalid_event:date:invalid' });
  await assert.rejects(updateEvent({ businessId: 21, demo, eventId: 'nope', event: { title: 'X', date: '2026-11-20' } }), { code: 'not_found' });
  assert.equal((await getBusinessDashboard({ businessId: 21, demo })).events.length, 3);
});

test('events are isolated per business (and per preview scenario)', async () => {
  const demo = 'test-isolation';
  await createEvent({ businessId: 21, demo, event: { title: 'Lamsa only', date: '2026-11-19' } });
  const alWaha = await getBusinessDashboard({ businessId: 12, demo });
  assert.ok(!alWaha.events.some((e) => e.title === 'Lamsa only'));
  // an event id from Lamsa cannot be deleted through Al Waha
  await assert.rejects(deleteEvent({ businessId: 12, demo, eventId: 'e3' }), { code: 'not_found' });
  const lamsaDefault = await getBusinessDashboard({ businessId: 21, demo: 'test-other-scenario' });
  assert.ok(!lamsaDefault.events.some((e) => e.title === 'Lamsa only'));
});

test('license expiries are not events: an expiry update never adds one', async () => {
  const demo = 'test-license-sync';
  const before = await getBusinessDashboard({ businessId: 21, demo });
  const civil = before.licenses.find((l) => l.id === 'civil');
  await updateLicenseExpiry({ businessId: 21, demo, licenseId: 'civil', expiryDate: '2027-11-15' });
  const after = await getBusinessDashboard({ businessId: 21, demo });
  assert.notEqual(civil.expiryDate, '2027-11-15');
  assert.equal(after.licenses.find((l) => l.id === 'civil').expiryDate, '2027-11-15');
  assert.deepEqual(ids(after.events), ids(before.events));
});

test('government deadlines carry their authority name', async () => {
  const data = await getBusinessDashboard({ businessId: 21, demo: 'test-deadlines' });
  assert.ok(data.deadlines.every((d) => d.authorityName && d.authorityName.ar && d.authorityName.en));
});
