
/* ---------------------------------------------------------
   Dashboard service — the ONLY place the Dashboard gets its
   data from.

   NOW: demonstration data (mocks/dashboard/dashboardMock.js).
   The list of businesses comes from fetchBusinesses(), the SAME
   function the My Businesses page uses, so the switcher can never
   show a different list.

   Changes made on the Dashboard (reminders, expiry dates, reviewed
   updates, the user's own calendar events) are kept IN MEMORY only, separately for each business
   and preview scenario. They survive moving between pages and
   businesses, and disappear on reload. The page shows a
   "not permanently saved" notice. Nothing is sent anywhere, and no
   reminder is actually delivered.

   LATER: replace each function body with a request to the agreed
   Django endpoint and return the same shape. The page and its
   components stay the same. (Endpoints are not final until we
   review the Django models together.)
   --------------------------------------------------------- */
import { fetchBusinesses } from './businessService';
import { AUTHORITIES } from '../mocks/establishment/pathwayMock';
import {
  DASHBOARD_FIXTURES,
  VERIFIED_RENEWAL_URLS,
  applyScenario,
  applyRecordScenario,
} from '../mocks/dashboard/dashboardMock';
import { checkNewExpiry } from '../pages/dashboard/dashboardLogic';
import { checkEvent, cleanEvent } from '../pages/dashboard/calendarLogic';
import { apiRequest } from './apiClient';

export const DASHBOARD_API_CONNECTED = false;

class DashboardError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'DashboardError';
    this.code = code;
  }
}

export class DashboardNotFoundError extends DashboardError {
  constructor() {
    super('not_found', 'No dashboard for this business.');
  }
}

export const isDashboardNotFound = (error) => error?.code === 'not_found';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const copy = (value) => JSON.parse(JSON.stringify(value));

/* ---------- in-memory changes (demo only) ----------
   memory["21::default"] = { licenses: { civil: { reminderEnabled: false } }, updates: { u1: { isReviewed: true } },
                             events: null | [ …the business's full event list after its first event change ] } */
const memory = {};
const memoryKey = (businessId, demo) => `${businessId}::${demo || 'default'}`;
const changesFor = (businessId, demo) => {
  const key = memoryKey(businessId, demo);
  if (!memory[key]) memory[key] = { licenses: {}, updates: {}, events: null };
  return memory[key];
};

/* Authority details + renewal link for one license.
   renewalUrl comes ONLY from the verified, service-specific list;
   an authority's general platform address is never used. */
function withRenewalInfo(license) {
  const authority = AUTHORITIES[license.authorityCode] ?? null;
  return {
    ...license,
    authority: authority && {
      code: authority.code,
      name: authority.name,
      shortName: authority.shortName,
      logoUrl: authority.logoUrl,
      platformName: authority.platform?.name ?? null,
    },
    renewalUrl: (license.serviceCode && VERIFIED_RENEWAL_URLS[license.serviceCode]) || null,
  };
}

function findLiveLicenseShape(record) {
  const service = record.government_service;
  const authorityCode = service?.authority?.code?.toLowerCase() ?? null;
  const knownAuthority = authorityCode ? AUTHORITIES[authorityCode] : null;
  return {
    id: record.id,
    serviceCode: service?.code ?? null,
    authorityCode,
    title: service
      ? { ar: service.name_ar, en: service.name_en }
      : { ar: record.license_type, en: record.license_type },
    authority: knownAuthority ?? (service?.authority ? {
      code: authorityCode,
      name: { ar: service.authority.name_ar, en: service.authority.name_en },
      shortName: { ar: service.authority.name_ar, en: service.authority.name_en },
      logoUrl: null,
      platformName: null,
    } : null),
    expiryDate: record.expiry_date,
    reminderEnabled: record.reminder_enabled,
    renewalUrl: service?.official_url ?? null,
    verificationStatus: record.verification_status,
  };
}

function buildDashboard(businessId, demo) {
  const fixture = DASHBOARD_FIXTURES[businessId];
  if (!fixture) throw new DashboardNotFoundError();
  const data = applyScenario(copy(fixture), demo);
  const changes = changesFor(businessId, demo);
  data.licenses = data.licenses.map((l) => withRenewalInfo({ ...l, ...changes.licenses[l.id] }));
  data.updates = data.updates.map((u) => ({
    ...u,
    ...changes.updates[u.id],
    authorityName: AUTHORITIES[u.authorityCode]?.name ?? null,
  }));
  data.deadlines = data.deadlines.map((d) => ({ ...d, authorityName: AUTHORITIES[d.authorityCode]?.name ?? null }));
  if (changes.events) data.events = copy(changes.events);
  return data;
}

/* ---------- reads ---------- */

/** → the user's businesses, exactly as My Businesses lists them (+ the preview overlay). */
export async function listBusinesses({ demo } = {}) {
  const records = await fetchBusinesses(demo);
  const recordScenario = demo === 'sample' ? 'alWahaEstablished' : demo;
  return applyRecordScenario(copy(records), recordScenario);
}

/** → { today, business, licenses, deadlines, events, updates } for ONE established business. */
export async function getBusinessDashboard({ businessId, demo } = {}) {
  if (demo === 'loading') return new Promise(() => {}); // stays loading, to inspect the skeleton
  if (demo) {
    await wait(450);
    if (demo === 'error') throw new Error('Demo: failed to load the dashboard');
    return buildDashboard(businessId, demo);
  }

  const encodedId = encodeURIComponent(businessId);
  const [businessData, licenseData, calendarData, eventData] = await Promise.all([
    apiRequest(`/businesses/${encodedId}/`),
    apiRequest(`/businesses/${encodedId}/licenses/`),
    apiRequest(`/businesses/${encodedId}/compliance-events/`),
    apiRequest(`/businesses/${encodedId}/calendar-events/`),
  ]);
  const business = businessData.business;
  const today = licenseData.as_of;
  const licenses = licenseData.licenses.map(findLiveLicenseShape);
  return {
    today,
    business: {
      ...business,
      legalEntity: null,
      crNumber: null,
    },
    licenses,
    // License-linked renewal events are represented by their license record in the calendar.
    // Keep only independent government deadlines here to avoid duplicate expiry entries.
    deadlines: calendarData.events
      .filter((event) => !event.license)
      .map((event) => ({ id: event.id, date: event.due_date, title: { ar: event.event_type, en: event.event_type }, note: '' })),
    events: eventData.events,
    updates: [],
  };
}

/* ---------- writes (in memory only) ---------- */

function findLicense(businessId, demo, licenseId) {
  const license = buildDashboard(businessId, demo).licenses.find((l) => l.id === licenseId);
  if (!license) throw new DashboardNotFoundError();
  return license;
}

/** Turns the renewal reminder on or off → the updated license. */
export async function setLicenseReminder({ businessId, licenseId, enabled, demo }) {
  if (!demo) {
    const data = await apiRequest(`/licenses/${encodeURIComponent(licenseId)}/`, {
      method: 'PATCH', body: { reminder_enabled: Boolean(enabled) },
    });
    const record = data.license;
    return {
      ...findLiveLicenseShape(record),
    };
  }
  await wait(250);
  findLicense(businessId, demo, licenseId); // must belong to THIS business
  const changes = changesFor(businessId, demo);
  changes.licenses[licenseId] = { ...changes.licenses[licenseId], reminderEnabled: Boolean(enabled) };
  return findLicense(businessId, demo, licenseId);
}

/** Records the new expiry date after the user renewed on the official platform → the updated license. */
export async function updateLicenseExpiry({ businessId, licenseId, expiryDate, demo }) {
  if (!demo) {
    const data = await apiRequest(`/licenses/${encodeURIComponent(licenseId)}/`, {
      method: 'PATCH', body: { expiry_date: expiryDate },
    });
    return findLiveLicenseShape(data.license);
  }
  await wait(300);
  const current = findLicense(businessId, demo, licenseId);
  const problem = checkNewExpiry(expiryDate, current.expiryDate);
  if (problem) throw new DashboardError(`invalid_date:${problem}`, 'Invalid expiry date.');
  const changes = changesFor(businessId, demo);
  changes.licenses[licenseId] = { ...changes.licenses[licenseId], expiryDate };
  return findLicense(businessId, demo, licenseId);
}

/** Marks a regulatory update as reviewed (and read) → the updated update. */
export async function markUpdateReviewed({ businessId, updateId, demo }) {
  await wait(200);
  const exists = buildDashboard(businessId, demo).updates.some((u) => u.id === updateId);
  if (!exists) throw new DashboardNotFoundError();
  const changes = changesFor(businessId, demo);
  changes.updates[updateId] = { ...changes.updates[updateId], isReviewed: true, isRead: true };
  return buildDashboard(businessId, demo).updates.find((u) => u.id === updateId);
}

/* ---------- the user's own calendar events (in memory only) ----------
   License expiries and government deadlines are NOT events: they are
   read from their own records and cannot be changed here. */

let eventCounter = 0;

/* The business's current event list, kept in memory from its first change on. */
function eventsFor(businessId, demo) {
  const changes = changesFor(businessId, demo);
  if (!changes.events) changes.events = copy(buildDashboard(businessId, demo).events);
  return changes.events;
}

function validEvent(fields) {
  const errors = checkEvent(fields);
  const field = Object.keys(errors)[0];
  if (field) throw new DashboardError(`invalid_event:${field}:${errors[field]}`, 'Invalid event.');
  return cleanEvent(fields);
}

/** Adds an event → the updated list of events. */
export async function createEvent({ businessId, event, demo }) {
  if (!demo) {
    validEvent(event);
    await apiRequest(`/businesses/${encodeURIComponent(businessId)}/calendar-events/`, {
      method: 'POST', body: { title: event.title, date: event.date, note: event.note ?? '' },
    });
    return (await apiRequest(`/businesses/${encodeURIComponent(businessId)}/calendar-events/`)).events;
  }
  await wait(250);
  const fields = validEvent(event);
  const events = eventsFor(businessId, demo);
  eventCounter += 1;
  events.push({ id: `my-${Date.now().toString(36)}-${eventCounter}`, ...fields });
  return copy(events);
}

/** Changes an event's title, date or note → the updated list of events. */
export async function updateEvent({ businessId, eventId, event, demo }) {
  if (!demo) {
    validEvent(event);
    await apiRequest(`/businesses/${encodeURIComponent(businessId)}/calendar-events/${encodeURIComponent(eventId)}/`, {
      method: 'PATCH', body: { title: event.title, date: event.date, note: event.note ?? '' },
    });
    return (await apiRequest(`/businesses/${encodeURIComponent(businessId)}/calendar-events/`)).events;
  }
  await wait(250);
  const fields = validEvent(event);
  const events = eventsFor(businessId, demo);
  const index = events.findIndex((e) => e.id === eventId);
  if (index < 0) throw new DashboardNotFoundError(); // must belong to THIS business
  events[index] = { ...events[index], ...fields };
  return copy(events);
}

/** Deletes an event → the updated list of events. */
export async function deleteEvent({ businessId, eventId, demo }) {
  if (!demo) {
    await apiRequest(`/businesses/${encodeURIComponent(businessId)}/calendar-events/${encodeURIComponent(eventId)}/`, { method: 'DELETE' });
    return (await apiRequest(`/businesses/${encodeURIComponent(businessId)}/calendar-events/`)).events;
  }
  await wait(200);
  const events = eventsFor(businessId, demo);
  const index = events.findIndex((e) => e.id === eventId);
  if (index < 0) throw new DashboardNotFoundError();
  events.splice(index, 1);
  return copy(events);
}
