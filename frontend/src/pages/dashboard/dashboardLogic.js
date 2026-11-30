
/* ---------------------------------------------------------
   Dashboard logic — plain functions, no React.
   Every number on the Dashboard (days left, license status,
   alert counts, next deadline) is CALCULATED here from the
   license and update records; none of it is stored.
   Run the tests with:  npm test
   --------------------------------------------------------- */

/* A license expiring within this many days counts as "expiring soon". */
export const SOON_DAYS = 90;

/* "2026-11-08" → a day number. UTC on purpose: date-only values must
   not shift by a day because of the device's time zone. */
function toDayNumber(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
}

/** Whole days from `today` to `iso` (negative = in the past). */
export function daysUntil(iso, today) {
  return toDayNumber(iso) - toDayNumber(today);
}

/** 'expired' | 'soon' | 'active' for a number of days left. */
export function classifyLicense(days) {
  if (days === null || days === undefined || Number.isNaN(days)) return 'noDate';
  if (days < 0) return 'expired';
  if (days <= SOON_DAYS) return 'soon';
  return 'active';
}

/** Adds `days` and `status` to each license, most urgent first. */
export function withStatus(licenses = [], today) {
  return licenses
    .map((license) => {
      const days = license.expiryDate ? daysUntil(license.expiryDate, today) : null;
      return { ...license, days, status: classifyLicense(days) };
    })
    .sort((a, b) => (a.days ?? Number.POSITIVE_INFINITY) - (b.days ?? Number.POSITIVE_INFINITY));
}

/** { expired: [], soon: [], active: [] } — each list keeps the most urgent first. */
export function groupLicenses(licenses = [], today) {
  const groups = { expired: [], soon: [], active: [], noDate: [] };
  withStatus(licenses, today).forEach((license) => groups[license.status].push(license));
  return groups;
}

/** Counts for the header's alert chips. */
export function buildAlertSummary({ licenses = [], today }) {
  const groups = groupLicenses(licenses, today);
  return {
    hasLicenses: licenses.length > 0,
    expired: groups.expired.length,
    soon: groups.soon.length,
    // Regulatory Updates are deferred and do not contribute to action counts.
    newUpdates: 0,
  };
}

/** The license that expires next from today on (today counts), or null. */
export function findNextDeadline(licenses = [], today) {
  return withStatus(licenses, today).find((license) => license.days !== null && license.days >= 0) ?? null;
}

/* ---------- expiry date updates (Phase 2) ---------- */

/** true for a real calendar date written as YYYY-MM-DD (rejects 2027-02-30). */
export function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * Checks a new expiry date entered after a renewal.
 * @returns null when valid, otherwise 'required' | 'invalid' | 'notLater'
 * (the new date must be later than the current expiry date).
 */
export function checkNewExpiry(newDate, currentExpiry) {
  if (!newDate) return 'required';
  if (!isIsoDate(newDate)) return 'invalid';
  if (daysUntil(newDate, currentExpiry) <= 0) return 'notLater';
  return null;
}
