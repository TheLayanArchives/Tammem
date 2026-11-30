import { useTranslation } from 'react-i18next';
import { formatDate, useLocalize } from '../../../utils/localize';

const KIND_KEYS = { license: 'calendar.kindLicense', deadline: 'calendar.kindDeadline', event: 'calendar.kindEvent' };

/* Display text for calendar items and dates, in the current language. */
export default function useCalendarText() {
  const { t } = useTranslation('dashboard');
  const loc = useLocalize();
  const months = t('calendar.months', { returnObjects: true });
  const weekdaysLong = t('calendar.weekdaysLong', { returnObjects: true });

  const titleOf = (item) => (item.kind === 'event' ? item.record.title : loc(item.record.title));
  const authorityOf = (item) => {
    if (item.kind === 'license') return loc(item.record.authority?.name);
    if (item.kind === 'deadline') return loc(item.record.authorityName);
    return '';
  };
  const whenOf = (item) => {
    if (item.days >= 0) return t('calendar.inDays', { count: item.days });
    return t(item.kind === 'license' ? 'calendar.expiredAgo' : 'calendar.daysAgo', { count: -item.days });
  };

  /* '2026-11-15' → "15 November 2026" (Gregorian, Western digits) */
  const longDate = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return `${d} ${months[m - 1]} ${y}`;
  };
  const weekdayOf = (iso) => weekdaysLong[new Date(`${iso}T00:00:00Z`).getUTCDay()];

  return {
    titleOf,
    authorityOf,
    whenOf,
    kindOf: (item) => t(KIND_KEYS[item.kind]),
    monthLabel: ({ year, month }) => `${months[month]} ${year}`,
    longDate,
    weekdayOf,
    shortDate: formatDate,
  };
}
