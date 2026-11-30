
import { useTranslation } from 'react-i18next';
import { BUSINESS_STATUS } from '../../constants/businessStatus';
import './StatusBadge.css';

/* Reusable status badge.
   Supports translated business statuses and custom labels.
*/

export default function StatusBadge({
  status,
  tone = 'draft',
  children,
}) {
  const { t } = useTranslation();

  const config = status ? BUSINESS_STATUS[status] : null;

  const badgeTone = config?.tone ?? tone;

  const label = config
    ? t(config.labelKey)
    : children;

  return (
    <span className={`status-badge status-badge--${badgeTone}`}>
      <span
        className="status-badge__dot"
        aria-hidden="true"
      />
      {label}
    </span>
  );
}
