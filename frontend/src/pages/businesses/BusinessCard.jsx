import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import StatusBadge from '../../components/ui/StatusBadge';
import ProgressBar from '../../components/ui/ProgressBar';
import { BUSINESS_STATUS } from '../../constants/businessStatus';
import './BusinessCard.css';

/* Text from the backend may be { ar, en } or a plain string. */
function pick(value, language) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value[language] ?? value.ar ?? '';
}

/* One business. Everything that differs by status (badge colour, progress,
   action, destination) is decided here from `business.status`; the route
   itself comes from the shared BUSINESS_STATUS config. */
export default function BusinessCard({ business }) {
  const { t, i18n } = useTranslation('businesses');
  const language = i18n.resolvedLanguage || 'ar';
  const config = BUSINESS_STATUS[business.status];

  // unknown status from the API → render nothing rather than a broken card
  if (!config) return null;

  const progress = business.progress;
  const hasProgress = business.status !== 'established' && progress?.total > 0;
  const name = pick(business.name, language);

  return (
    <li className={`business-card business-card--${business.status}`}>
      <div className="business-card__head">
        <div className="business-card__titles">
          <h3 className="business-card__name">{name}</h3>
          <span className="business-card__meta">
            {pick(business.activity, language)}
            {business.city && (
              <>
                <span aria-hidden="true">·</span>
                <span className="business-card__city">
                  <Icon name="pin" size={14} strokeWidth={2} />
                  {pick(business.city, language)}
                </span>
              </>
            )}
          </span>
        </div>
        <span className="business-card__badge">
          <StatusBadge tone={config.tone}>{t(`status.${business.status}`)}</StatusBadge>
        </span>
      </div>

      {hasProgress && (
        <ProgressBar
          value={(progress.done / progress.total) * 100}
          label={t(`progress.${business.status}`, { done: progress.done, total: progress.total })}
          color={business.status === 'draft' ? 'purple' : 'teal'}
        />
      )}

      {business.status === 'established' && (
        <p className="business-card__note">
          <Icon name="check" size={16} strokeWidth={2.4} />
          {t('card.establishedNote')}
        </p>
      )}

      <div className="business-card__footer">
        <span className="business-card__last">
          {business.lastActivity
            ? t(`card.last.${business.lastActivity.kind}`, { count: business.lastActivity.daysAgo })
            : ''}
        </span>
        <Link
          to={config.route(business.id)}
          className="btn btn--primary business-card__cta"
          aria-label={t(`action.${business.status}Aria`, { name })}
        >
          {t(`action.${business.status}`)}
          <Icon name="arrowForward" size={16} strokeWidth={2.2} />
        </Link>
      </div>
    </li>
  );
}
