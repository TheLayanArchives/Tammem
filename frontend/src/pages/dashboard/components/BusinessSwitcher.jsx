import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import StatusBadge from '../../../components/ui/StatusBadge';
import { BUSINESS_STATUS } from '../../../constants/businessStatus';
import { useLocalize } from '../../../utils/localize';

/* Business switcher.
   `records` = the SAME list the My Businesses page shows (via the
   dashboard service). Established businesses open their own Dashboard;
   the others open the destination their My Businesses card uses
   (pathway / questionnaire), with the same status labels and button
   texts (businesses.json). */
export default function BusinessSwitcher({ records, currentId, currentAlerts, demo }) {
  const { t } = useTranslation(['dashboard', 'businesses']);
  const loc = useLocalize();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);

  // Escape closes and returns focus to the button; a click outside closes.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [open]);

  const dashboards = records.filter((r) => r.status === 'established');
  const others = records.filter((r) => r.status !== 'established' && BUSINESS_STATUS[r.status]);
  const dashboardLink = (id) => `/businesses/${id}/dashboard${demo ? `?demo=${encodeURIComponent(demo)}` : ''}`;
  const close = () => setOpen(false);

  return (
    <div className="dash-switcher" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className="dash-header__btn dash-switcher__button"
        aria-expanded={open}
        aria-controls="dash-switcher-panel"
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="chevronsUpDown" size={17} strokeWidth={2} />
        {t('switcher.button')}
        <span className="dash-switcher__count">{records.length}</span>
      </button>

      {open && (
        <>
          <div className="dash-switcher__backdrop" aria-hidden="true" onClick={close} />
          <div className="dash-switcher__panel" id="dash-switcher-panel" role="region" aria-label={t('switcher.title')}>
            <p className="dash-switcher__group-title">{t('switcher.dashboards')}</p>
            <p className="dash-switcher__note">{t('switcher.dashboardsNote')}</p>
            <ul className="dash-switcher__list">
              {dashboards.map((record) => {
                const isCurrent = String(record.id) === String(currentId);
                return (
                  <li key={record.id}>
                    <Link
                      to={dashboardLink(record.id)}
                      className={`dash-switcher__item${isCurrent ? ' is-current' : ''}`}
                      aria-current={isCurrent ? 'page' : undefined}
                      onClick={close}
                    >
                      <span className="dash-switcher__icon" aria-hidden="true">
                        <Icon name="store" size={17} />
                      </span>
                      <span className="dash-switcher__text">
                        <span className="dash-switcher__name">{loc(record.name)}</span>
                        <span className="dash-switcher__sub">{loc(record.activity)} · {loc(record.city)}</span>
                      </span>
                      <span className="dash-switcher__side">
                        <StatusBadge tone={BUSINESS_STATUS.established.tone}>{t('businesses:status.established')}</StatusBadge>
                        {isCurrent && currentAlerts != null && (
                          <span className={`dash-switcher__alerts${currentAlerts ? ' has-alerts' : ''}`}>
                            {t('switcher.alerts', { count: currentAlerts })}
                          </span>
                        )}
                      </span>
                      {isCurrent && <Icon name="check" size={16} strokeWidth={2.4} className="dash-switcher__check" />}
                    </Link>
                  </li>
                );
              })}
            </ul>

            {others.length > 0 && (
              <>
                <p className="dash-switcher__group-title dash-switcher__group-title--sep">{t('switcher.others')}</p>
                <ul className="dash-switcher__list">
                  {others.map((record) => {
                    const config = BUSINESS_STATUS[record.status];
                    return (
                      <li key={record.id}>
                        <Link
                          to={config.route(record.id)}
                          className="dash-switcher__item dash-switcher__item--other"
                          aria-label={t(`businesses:action.${record.status}Aria`, { name: loc(record.name) })}
                          onClick={close}
                        >
                          <span className="dash-switcher__icon dash-switcher__icon--muted" aria-hidden="true">
                            <Icon name="store" size={17} />
                          </span>
                          <span className="dash-switcher__text">
                            <span className="dash-switcher__name">{loc(record.name)}</span>
                            <span className="dash-switcher__sub">
                              {record.progress?.total > 0
                                ? t(`businesses:progress.${record.status}`, { done: record.progress.done, total: record.progress.total })
                                : loc(record.city)}
                            </span>
                          </span>
                          <span className="dash-switcher__side">
                            <StatusBadge tone={config.tone}>{t(`businesses:status.${record.status}`)}</StatusBadge>
                            <span className="dash-switcher__go">
                              {t(`businesses:action.${record.status}`)}
                              <Icon name="arrowForward" size={13} strokeWidth={2.2} />
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            <div className="dash-switcher__footer">
              <Link to="/businesses" className="btn btn--secondary dash-switcher__all" onClick={close}>
                {t('switcher.allBusinesses')}
              </Link>
              <Link to="/questionnaire" className="dash-switcher__new" onClick={close}>
                <Icon name="plus" size={15} strokeWidth={2.2} />
                {t('switcher.newBusiness')}
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
