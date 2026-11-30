import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import AuthorityBadge from '../../pathway/components/AuthorityBadge';
import { formatDate, useLocalize } from '../../../utils/localize';
import RenewButton from './RenewButton';

/* One license or certificate. `license` already carries `status` and
   `days` (worked out in dashboardLogic.js) and `authority` / `renewalUrl`
   (from the service). */
export default function LicenseRow({ license, opened, busy, onToggleReminder, onUpdateDate, onRenewOpened }) {
  const { t } = useTranslation('dashboard');
  const loc = useLocalize();
  const name = loc(license.title);
  const platform = loc(license.authority?.platformName) || loc(license.authority?.name);
  const on = license.reminderEnabled;
  const status = license.status;
  const daysText = status === 'noDate'
    ? t('licenses.dateNotProvided')
    : license.days < 0 ? t('licenses.expiredAgo', { count: -license.days }) : t('licenses.daysLeft', { count: license.days });
  const daysTone = license.days !== null && (license.days < 0 || license.days <= 7) ? 'danger' : status === 'soon' ? 'warning' : 'muted';

  return (
    <li id={`license-${license.id}`} className="dash-license">
      {license.authority ? (
        <AuthorityBadge authority={license.authority} />
      ) : (
        <span className="dash-license__icon" aria-hidden="true"><Icon name="fileCheck" size={18} /></span>
      )}

      <div className="dash-license__title">
        <span className="dash-license__name-row">
          <span className="dash-license__name">{name}</span>
          <span className={`dash-license__badge dash-license__badge--${status}`}>
            {t(status === 'expired' ? 'licenses.badgeExpired' : status === 'soon' ? 'licenses.badgeSoon' : status === 'noDate' ? 'licenses.badgeNoDate' : 'licenses.badgeActive')}
          </span>
        </span>
        <span className="dash-license__authority">{loc(license.authority?.name)}</span>
      </div>

      <div className="dash-license__date">
        <span className="dash-license__expires">
          {license.expiryDate
            ? <>{t('licenses.expires')} <bdi dir="ltr" className="dash-license__num">{formatDate(license.expiryDate)}</bdi></>
            : t('licenses.dateNotProvided')}
        </span>
        <span className={`dash-license__days dash-license__days--${daysTone}`}>{daysText}</span>
      </div>

      <div className="dash-license__actions">
        {(status === 'expired' || status === 'soon') && <RenewButton license={license} onOpened={onRenewOpened} />}
        <button
          type="button"
          className={`dash-icon-btn dash-license__update${status === 'active' || status === 'noDate' ? ' has-label' : ''}`}
          aria-label={t('licenses.updateDateAria', { name })}
          title={t('licenses.updateDateAria', { name })}
          onClick={(event) => onUpdateDate(license, event.currentTarget)}
        >
          <Icon name="pencil" size={15} strokeWidth={1.9} />
          {(status === 'active' || status === 'noDate') && <span className="dash-icon-btn__label">{t('licenses.updateDate')}</span>}
        </button>
        <button
          type="button"
          className={`dash-icon-btn dash-license__reminder has-label${on ? ' is-on' : ''}`}
          aria-pressed={on}
          aria-label={on ? t('licenses.reminderOnAria', { name }) : t('licenses.reminderOffAria', { name })}
          title={on ? t('licenses.reminderOnAria', { name }) : t('licenses.reminderOffAria', { name })}
          disabled={busy}
          onClick={() => onToggleReminder(license, !on)}
        >
          <Icon name="bell" size={15} strokeWidth={1.9} />
          <span className="dash-icon-btn__label">{on ? t('licenses.reminderOn') : t('licenses.reminderOff')}</span>
        </button>
      </div>

      {opened && license.renewalUrl && (
        <div className="dash-license__opened" role="status">
          <Icon name="externalLink" size={15} strokeWidth={2} />
          <span>{t('licenses.openedText', { platform })}</span>
          <button type="button" className="btn btn--secondary dash-license__confirm" onClick={(event) => onUpdateDate(license, event.currentTarget)}>
            {t('licenses.confirmRenew')}
          </button>
        </div>
      )}
    </li>
  );
}
