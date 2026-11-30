
import { useEffect, useState } from 'react';
import { BUSINESS_STATUS } from '../../constants/businessStatus';
import {
  listBusinesses,
  getBusinessDashboard,
  isDashboardNotFound,
  setLicenseReminder,
  updateLicenseExpiry,
  markUpdateReviewed,
  createEvent,
  updateEvent,
  deleteEvent,
} from '../../services/dashboardService';

/* ---------------------------------------------------------
   Loads ONE business's Dashboard.

   1. Read the user's businesses (same source as My Businesses).
   2. Unknown id                 → status 'notFound'
      Not established yet        → status 'redirect' (pathway / questionnaire)
      Established                → load its Dashboard data → 'ready'
   3. Anything fails             → 'error' (retry() asks again)

   No stale data: every request is tagged with a key made of the
   business id, the preview scenario and the attempt number. An
   answer is shown only if its key is still the current one, and a
   request that is replaced is ignored when it finishes. So while
   switching businesses the page shows "loading" — never the
   previous business's numbers — even if answers arrive out of order.

   Changes (Phase 2): toggleReminder, updateExpiry and markReviewed
   save through the service (in memory for now) and then replace just
   that record in the loaded data. A change is applied only if the page
   is still showing the business it was made for; otherwise it is
   saved for that business and not shown here.

   Calendar (Phase 3): createEvent, updateEvent and deleteEvent work the
   same way and replace the business's event list. License expiries in
   the calendar are read from `licenses`, so an updated expiry moves
   there by itself.
   --------------------------------------------------------- */
export default function useDashboard(businessId, demo) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ requestKey: null });
  const requestKey = `${businessId}|${demo ?? ''}|${attempt}`;

  useEffect(() => {
    let ignore = false;
    const finish = (value) => {
      if (!ignore) setResult({ requestKey, ...value });
    };

    async function load() {
      let records;
      try {
        records = await listBusinesses({ demo });
      } catch {
        finish({ status: 'error', records: [], record: null });
        return;
      }

      const record = records.find((r) => String(r.id) === String(businessId));
      const config = record && BUSINESS_STATUS[record.status];
      if (!record || !config) {
        finish({
          status: 'notFound',
          records,
          record: null,
        });
        return;
      }

      if (record.status !== 'established') {
        finish({
          status: 'redirect',
          records,
          record,
          redirectTo: config.route(record.id),
        });
        return;
      }

      try {
        const data = await getBusinessDashboard({
          businessId: record.id,
          demo,
        });
        finish({ status: 'ready', records, record, data });
      } catch (error) {
        finish({
          status: isDashboardNotFound(error) ? 'notFound' : 'error',
          records,
          record,
        });
      }
    }

    load();

    return () => {
      ignore = true;
    };
  }, [businessId, demo, requestKey]);

  const isCurrent = result.requestKey === requestKey;
  const record = isCurrent ? result.record : null;

  // Replace one record in the loaded data,
  // only if that data is still on screen.
  const patch = (key, listName, item) =>
    setResult((prev) =>
      prev.requestKey === key && prev.data
        ? {
            ...prev,
            data: {
              ...prev.data,
              [listName]: prev.data[listName].map((x) =>
                x.id === item.id ? item : x,
              ),
            },
          }
        : prev,
    );

  // Replace a whole list (used for events),
  // with the same guard.
  const replaceList = (key, listName, list) =>
    setResult((prev) =>
      prev.requestKey === key && prev.data
        ? {
            ...prev,
            data: {
              ...prev.data,
              [listName]: list,
            },
          }
        : prev,
    );

  const actions = record
    ? {
        // ---------- Phase 2: Licenses ----------
        toggleReminder: async (licenseId, enabled) => {
          const license = await setLicenseReminder({
            businessId: record.id,
            licenseId,
            enabled,
            demo,
          });
          patch(requestKey, 'licenses', license);
          return license;
        },

        updateExpiry: async (licenseId, expiryDate) => {
          const license = await updateLicenseExpiry({
            businessId: record.id,
            licenseId,
            expiryDate,
            demo,
          });
          patch(requestKey, 'licenses', license);
          return license;
        },

        markReviewed: async (updateId) => {
          const update = await markUpdateReviewed({
            businessId: record.id,
            updateId,
            demo,
          });
          patch(requestKey, 'updates', update);
          return update;
        },

        // ---------- Phase 3: Calendar ----------
        createEvent: async (event) => {
          const events = await createEvent({
            businessId: record.id,
            event,
            demo,
          });
          replaceList(requestKey, 'events', events);
          return events;
        },

        updateEvent: async (eventId, event) => {
          const events = await updateEvent({
            businessId: record.id,
            eventId,
            event,
            demo,
          });
          replaceList(requestKey, 'events', events);
          return events;
        },

        deleteEvent: async (eventId) => {
          const events = await deleteEvent({
            businessId: record.id,
            eventId,
            demo,
          });
          replaceList(requestKey, 'events', events);
          return events;
        },
      }
    : null;

  return {
    status: isCurrent ? result.status : 'loading',
    records: isCurrent ? result.records : [],
    record,
    data: isCurrent ? result.data ?? null : null,
    redirectTo: isCurrent ? result.redirectTo : null,
    retry: () => setAttempt((n) => n + 1),
    actions,
  };
}
