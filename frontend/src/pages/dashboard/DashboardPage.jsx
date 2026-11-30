
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import SampleDataNotice from '../pathway/components/SampleDataNotice';
import useDashboard from './useDashboard';
import { buildAlertSummary, findNextDeadline, groupLicenses } from './dashboardLogic';
import { rankActions } from './nextBestAction';
import { useLocalize } from '../../utils/localize';
import BusinessHeader from './components/BusinessHeader';
import BusinessSwitcher from './components/BusinessSwitcher';
import AlertSummary from './components/AlertSummary';
import NextBestAction from './components/NextBestAction';
import LicensesPanel from './components/LicensesPanel';
import ExpiryDateDialog from './components/ExpiryDateDialog';
import CalendarPanel from './components/CalendarPanel';
import './DashboardPage.css';
import './DashboardPanels.css';
import './DashboardCalendar.css';

const NO_IDS = new Set();
// Feature flag: enable when Regulatory Updates is ready
const SHOW_REGULATORY_UPDATES = false;

/* State that belongs to ONE business on screen (dialog, busy button,
   "platform opened" markers, messages). When the business or preview
   scenario changes, it reads as empty again — nothing carries over. */
function useScopedState(scope, initial) {
  const [state, setState] = useState({ scope, value: initial });
  const value = state.scope === scope ? state.value : initial;
  const set = useCallback(
    (update) =>
      setState((prev) => {
        const base = prev.scope === scope ? prev.value : initial;
        return { scope, value: typeof update === 'function' ? update(base) : update };
      }),
    [scope, initial],
  );
  return [value, set];
}

/* /businesses/:id/dashboard — ONE page for every ESTABLISHED business.
   The id in the URL decides whose data is loaded; a business that is
   still being established is sent to its pathway / questionnaire.

   Preview scenarios (demonstration only): ?demo=nextPriority | allClear |
   noLicenses | empty | alWahaEstablished | loading | error

   Built so far: header, alert summary, switcher (Phase 1), Next Best
   Action and Licenses & Renewals (Phase 2), Calendar (Phase 3).
   Regulatory Updates is a placeholder until Phase 4. */
export default function DashboardPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const demo = searchParams.get('demo') || undefined;
  const { t } = useTranslation('dashboard');
  const loc = useLocalize();
  const { status, records, record, data, redirectTo, retry, actions } = useDashboard(id, demo);

  // ---------- per-business UI state ----------
  const scope = `${id}|${demo ?? ''}`;
  const [dialogLicenseId, setDialogLicenseId] = useScopedState(scope, null);
  const [busy, setBusy] = useScopedState(scope, null);
  const [opened, setOpened] = useScopedState(scope, NO_IDS);
  const [message, setMessage] = useScopedState(scope, null);
  const returnFocusRef = useRef(null);

  // messages disappear after a few seconds
  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(timer);
  }, [message, setMessage]);

  // after a dialog closes, focus goes back to the button that opened it
  // (or to the Next Best Action heading, whose content may have changed)
  const restoreFocus = (licenseId) =>
    requestAnimationFrame(() => {
      const target = returnFocusRef.current;
      // a row that moved to another group is a new element: find it again by id
      const movedRow = licenseId && document.querySelector(`#license-${licenseId} .dash-license__update`);
      // Next Best Action may now show a different priority, so start from its heading
      if (target && target.isConnected && !target.closest('#next-action')) target.focus();
      else if (movedRow && !target?.closest('#next-action')) movedRow.focus();
      else document.getElementById('nba-title')?.focus();
    });

  const closeDialog = useCallback(() => {
    setDialogLicenseId(null);
    restoreFocus();
  }, [setDialogLicenseId]);

  const openExpiryDialog = (license, trigger) => {
    returnFocusRef.current = trigger ?? null;
    setDialogLicenseId(license.id);
  };

  const toggleReminder = async (license, enabled) => {
    setBusy(`license-${license.id}`);
    try {
      await actions.toggleReminder(license.id, enabled);
      setMessage({ tone: 'good', text: t(enabled ? 'messages.reminderOn' : 'messages.reminderOff', { name: loc(license.title) }) });
    } catch {
      setMessage({ tone: 'error', text: t('messages.failed') });
    } finally {
      setBusy(null);
    }
  };

  const saveExpiry = async (date) => {
    const license = await actions.updateExpiry(dialogLicenseId, date); // errors are shown in the dialog
    setOpened((ids) => {
      const next = new Set(ids);
      next.delete(license.id);
      return next;
    });
    setDialogLicenseId(null);
    setMessage({ tone: 'good', text: t('messages.expiryUpdated', { name: loc(license.title) }) });
    restoreFocus(license.id);
  };

  const markReviewed = async (update) => {
    setBusy(`update-${update.id}`);
    try {
      await actions.markReviewed(update.id);
      setMessage({ tone: 'good', text: t('messages.reviewed') });
      restoreFocus();
    } catch {
      setMessage({ tone: 'error', text: t('messages.failed') });
    } finally {
      setBusy(null);
    }
  };

  const markOpened = (licenseId) => setOpened((ids) => new Set(ids).add(licenseId));

  if (status === 'redirect') return <Navigate to={redirectTo} replace />;

  if (status === 'notFound') {
    return (
      <div className="dash-page">
        <div className="container dash-body">
          <div className="dash-state" role="alert">
            <span className="dash-state__icon" aria-hidden="true">
              <Icon name="briefcase" size={26} />
            </span>
            <h1>{t('states.notFoundTitle')}</h1>
            <p>{t('states.notFoundText')}</p>
            <Link to="/businesses" className="btn btn--primary">{t('states.backToBusinesses')}</Link>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'loading') {
    return (
      <div className="dash-page" role="status" aria-label={t('states.loading')}>
        <div className="dash-header dash-header--loading">
          <div className="container dash-header__inner">
            <div className="dash-header__skel dash-header__skel--title" />
            <div className="dash-header__skel dash-header__skel--line" />
            <div className="dash-header__skel dash-header__skel--chips" />
          </div>
        </div>
        <div className="container dash-body">
          <div className="skeleton dash-skel dash-skel--nba" />
          <div className="dash-columns">
            <div className="skeleton dash-skel dash-skel--panel dash-columns__main" />
            <div className="skeleton dash-skel dash-skel--panel dash-columns__side" />
          </div>
        </div>
      </div>
    );
  }

  // Worked out from the records, never stored (see dashboardLogic.js)
  const summary = data ? buildAlertSummary({ licenses: data.licenses, updates: data.updates, today: data.today }) : null;
  const nextDeadline = data ? findNextDeadline(data.licenses, data.today) : null;

  const switcher = (
    <BusinessSwitcher
      records={records}
      currentId={record?.id}
      currentAlerts={summary ? summary.expired + summary.soon : null}
      demo={demo}
    />
  );

  if (status === 'error') {
    return (
      <div className="dash-page">
        {record && <BusinessHeader record={record} details={null} actions={switcher} />}
        <div className="container dash-body">
          <div className="dash-state" role="alert">
            <span className="dash-state__icon dash-state__icon--error" aria-hidden="true">
              <Icon name="alertCircle" size={26} />
            </span>
            <h2>{t('states.errorTitle')}</h2>
            <p>{t('states.errorText')}</p>
            <button type="button" className="btn btn--primary" onClick={retry}>
              <Icon name="refresh" size={18} />
              {t('states.retry')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // status === 'ready' — everything below is worked out from the records
  const groups = groupLicenses(data.licenses, data.today);
  const nextActions = rankActions({ licenses: data.licenses, updates: data.updates, today: data.today });
  const remindersOn = data.licenses.filter((l) => l.reminderEnabled).length;
  const dialogLicense = dialogLicenseId ? data.licenses.find((l) => l.id === dialogLicenseId) : null;

  return (
    <div className="dash-page">
      <BusinessHeader record={record} details={data.business} actions={switcher}>
        <AlertSummary summary={summary} nextDeadline={nextDeadline} />
      </BusinessHeader>

      <div className="container dash-body">
        <SampleDataNotice title={t('sample.title')} text={t('sample.text')} />

        <div className="dash-live" aria-live="polite">
          {message && (
            <p className={`dash-toast dash-toast--${message.tone}`}>
              <Icon name={message.tone === 'error' ? 'alertCircle' : 'check'} size={18} strokeWidth={2.2} />
              {message.text}
            </p>
          )}
        </div>

        <NextBestAction
          actions={nextActions}
          nextLicense={nextDeadline}
          hasLicenses={data.licenses.length > 0}
          busy={busy}
          onUpdateDate={openExpiryDialog}
          onMarkReviewed={markReviewed}
          onRenewOpened={markOpened}
        />

        <div className="dash-columns">
          <LicensesPanel
            className="dash-columns__main"
            groups={groups}
            total={data.licenses.length}
            remindersOn={remindersOn}
            opened={opened}
            busy={busy}
            onToggleReminder={toggleReminder}
            onUpdateDate={openExpiryDialog}
            onRenewOpened={markOpened}
          />
          {/* key: a business switch starts the calendar fresh (selected day, filter, dialogs) */}
          <CalendarPanel
            key={scope}
            className="dash-columns__side"
            today={data.today}
            licenses={data.licenses}
            deadlines={data.deadlines}
            events={data.events}
            actions={actions}
            onMessage={setMessage}
          />
        </div>
        {/* Placeholder — replaced in Phase 4 */}
        
        {/* Regulatory Updates — hidden until a future release */}
        {SHOW_REGULATORY_UPDATES && (
          <section
            id="updates"
            className="dash-placeholder"
            aria-label={t('placeholders.updates')}
          >
           <strong>{t('placeholders.updates')}</strong>
          <span>{t('placeholders.phase', { phase: 4 })}</span>
          </section>
        )}

      </div>

      {dialogLicense && <ExpiryDateDialog key={dialogLicense.id} license={dialogLicense} onSave={saveExpiry} onClose={closeDialog} />}
    </div>
  );
}
