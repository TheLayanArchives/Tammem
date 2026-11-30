import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import LicenseRow from './LicenseRow';

const GROUPS = [
  { key: 'expired', title: 'licenses.groupExpired', hint: 'licenses.hintExpired' },
  { key: 'soon', title: 'licenses.groupSoon', hint: 'licenses.hintSoon' },
  { key: 'active', title: 'licenses.groupActive', hint: 'licenses.hintActive' },
  { key: 'noDate', title: 'licenses.groupNoDate', hint: 'licenses.hintNoDate' },
];

/* Licenses & Renewals. `groups` = { expired, soon, active } from
   groupLicenses() — already sorted most urgent first.
   "Add license" stays visibly unavailable until it is designed (D6). */
export default function LicensesPanel({ groups, total, remindersOn, opened, busy, onToggleReminder, onUpdateDate, onRenewOpened, className = '' }) {
  const { t } = useTranslation('dashboard');

  return (
    <section id="renewals" className={`dash-panel dash-panel--licenses ${className}`} aria-labelledby="licenses-title">
      <div className="dash-panel__head">
        <div className="dash-panel__heading">
          <span className="dash-panel__icon" aria-hidden="true"><Icon name="fileCheck" size={18} /></span>
          <div>
            <h2 id="licenses-title" className="dash-panel__title">{t('licenses.title')}</h2>
            <p className="dash-panel__sub">
              {total
                ? t('licenses.summary', { licenses: t('licenses.count', { count: total }), reminders: t('licenses.reminders', { count: remindersOn }) })
                : t('licenses.emptyTitle')}
            </p>
          </div>
        </div>
        <button type="button" className="dash-soon-btn" aria-disabled="true" title={t('licenses.addUnavailable')} onClick={(e) => e.preventDefault()}>
          <Icon name="plus" size={15} strokeWidth={2} />
          {t('licenses.addLicense')}
          <span className="dash-soon-btn__tag">{t('licenses.comingSoon')}</span>
        </button>
      </div>

      {total === 0 ? (
        <div className="dash-panel__empty">
          <span className="dash-panel__empty-icon" aria-hidden="true"><Icon name="fileCheck" size={22} /></span>
          <h3>{t('licenses.emptyTitle')}</h3>
          <p>{t('licenses.emptyBody')}</p>
          <p className="dash-panel__empty-note">{t('licenses.addUnavailable')}</p>
        </div>
      ) : (
        GROUPS.filter((group) => groups[group.key].length > 0).map((group) => (
          <div key={group.key} role="group" aria-labelledby={`licenses-group-${group.key}`} className={`dash-group dash-group--${group.key}`}>
            <div className="dash-group__head">
              <span className="dash-group__dot" aria-hidden="true" />
              <h3 id={`licenses-group-${group.key}`} className="dash-group__title">{t(group.title)}</h3>
              <span className="dash-group__count">{groups[group.key].length}</span>
              <span className="dash-group__hint">{t(group.hint)}</span>
            </div>
            <ul className="dash-group__list">
              {groups[group.key].map((license) => (
                <LicenseRow
                  key={license.id}
                  license={license}
                  opened={opened.has(license.id)}
                  busy={busy === `license-${license.id}`}
                  onToggleReminder={onToggleReminder}
                  onUpdateDate={onUpdateDate}
                  onRenewOpened={onRenewOpened}
                />
              ))}
            </ul>
          </div>
        ))
      )}

      <p className="dash-panel__note">{t('licenses.note')}</p>
    </section>
  );
}
