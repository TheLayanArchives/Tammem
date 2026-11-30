/* ---------------------------------------------------------
   Next Best Action — which thing should the user do first?
   Plain function, no React, so the order can be tested alone
   (nextBestAction.test.js). The component only renders the result.

   Priority (most important first):
     1. expired licenses            — most overdue first
     2. licenses due within 30 days  — soonest first
     3. licenses due in 31–90 days   — soonest first
   Licenses valid for more than 90 days never create an action.
   --------------------------------------------------------- */
import { withStatus } from './dashboardLogic.js';

/* A license due within this many days is "urgent" (rank 2, not rank 4). */
export const URGENT_DAYS = 30;

/**
 * @returns {Array<{ key, kind: 'renew'|'review', level: 'expired'|'urgent'|'soon'|'update', days?, license?, update? }>}
 */
export function rankActions({ licenses = [], today }) {
  const sorted = withStatus(licenses, today); // most urgent first

  const expired = sorted
    .filter((l) => l.status === 'expired')
    .map((license) => ({ key: `license-${license.id}`, kind: 'renew', level: 'expired', days: license.days, license }));

  const urgent = sorted
    .filter((l) => l.status === 'soon' && l.days <= URGENT_DAYS)
    .map((license) => ({ key: `license-${license.id}`, kind: 'renew', level: 'urgent', days: license.days, license }));

  const soon = sorted
    .filter((l) => l.status === 'soon' && l.days > URGENT_DAYS)
    .map((license) => ({ key: `license-${license.id}`, kind: 'renew', level: 'soon', days: license.days, license }));

  return [...expired, ...urgent, ...soon];
}
