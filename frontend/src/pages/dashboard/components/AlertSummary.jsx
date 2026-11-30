import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { formatDate, useLocalize } from '../../../utils/localize';

/* The short alert line under the business header.
   It only DISPLAYS counts worked out in dashboardLogic.js:
   summary = { hasLicenses, expired, soon, newUpdates }
   nextDeadline = the license that expires next (or null). */
export default function AlertSummary({ summary, nextDeadline }) {
  const { t } = useTranslation('dashboard');
  const loc = useLocalize();

  const chips = [];
  if (summary.expired) chips.push({ key: 'expired', tone: 'danger', href: '#renewals', text: t('summary.expired', { count: summary.expired }) });
  if (summary.soon) chips.push({ key: 'soon', tone: 'warning', href: '#renewals', text: t('summary.soon', { count: summary.soon }) });
  if (summary.newUpdates) chips.push({ key: 'updates', tone: 'info', href: '#updates', text: t('summary.updates', { count: summary.newUpdates }) });
  if (chips.length === 0) {
    chips.push(
      summary.hasLicenses
        ? { key: 'clear', tone: 'good', href: '#renewals', text: t('summary.allClear') }
        : { key: 'none', tone: 'muted', href: '#renewals', text: t('summary.noLicenses') },
    );
  }

  return (
    <div className="dash-summary" role="group" aria-label={t('summary.aria')}>
      {chips.map((chip) => (
        <a key={chip.key} href={chip.href} className={`dash-summary__chip dash-summary__chip--${chip.tone}`}>
          <span className="dash-summary__dot" aria-hidden="true" />
          {chip.text}
        </a>
      ))}

      {nextDeadline && (
        <p className="dash-summary__next">
          <Icon name="clock" size={15} strokeWidth={2} />
          <span>{t('summary.nextDeadline')}</span>
          <strong>{loc(nextDeadline.title)}</strong>
          <span aria-hidden="true">·</span>
          <bdi dir="ltr" className="dash-summary__date">{formatDate(nextDeadline.expiryDate)}</bdi>
        </p>
      )}
    </div>
  );
}
