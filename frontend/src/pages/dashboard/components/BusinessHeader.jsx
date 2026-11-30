import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { useLocalize } from '../../../utils/localize';

/* Compact purple header for ONE business.
   record  = the My Businesses record (name, activity, city)
   details = Dashboard-only fields (legalEntity, crNumber) — may be null
   while they are unavailable (e.g. the error state).
   `actions` (switcher) and `children` (alert summary) are passed in. */
export default function BusinessHeader({ record, details, actions, children }) {
  const { t } = useTranslation(['dashboard', 'businesses']);
  const loc = useLocalize();
  const name = loc(record.name);

  return (
    <section className="dash-header" aria-labelledby="dash-business-name">
      <div className="container dash-header__inner">
        <div className="dash-header__row">
          <div className="dash-header__identity">
            <div className="dash-header__top">
              <span className="dash-header__icon" aria-hidden="true">
                <Icon name="store" size={24} />
              </span>
              <div className="dash-header__titles">
                <nav aria-label={t('header.breadcrumbAria')} className="dash-header__crumbs">
                  <Link to="/businesses">{t('header.crumbBusinesses')}</Link>
                  <span className="dash-header__sep" aria-hidden="true">
                    <Icon name="chevronForward" size={12} strokeWidth={2} />
                  </span>
                  <span aria-current="page">{name}</span>
                </nav>
                <div className="dash-header__name-row">
                  <h1 id="dash-business-name" className="dash-header__name">{name}</h1>
                  <span className="dash-header__status">
                    <span className="dash-header__status-dot" aria-hidden="true" />
                    {t('businesses:status.established')}
                  </span>
                </div>
              </div>
            </div>

            <dl className="dash-header__meta">
              <div className="dash-header__meta-item">
                <dt>{t('header.activity')}</dt>
                <dd>{loc(record.activity)}</dd>
              </div>
              <div className="dash-header__meta-item">
                <dt>{t('header.city')}</dt>
                <dd>{loc(record.city)}</dd>
              </div>
              {details?.legalEntity && (
                <div className="dash-header__meta-item">
                  <dt>{t('header.entity')}</dt>
                  <dd>{loc(details.legalEntity)}</dd>
                </div>
              )}
              {details?.crNumber && (
                <div className="dash-header__meta-item">
                  <dt>{t('header.cr')}</dt>
                  <dd><bdi dir="ltr" className="dash-header__num">{details.crNumber}</bdi></dd>
                </div>
              )}
            </dl>
          </div>

          <div className="dash-header__actions">
            {actions}
            <Link to={`/businesses/${record.id}/profile`} className="dash-header__btn">
              {t('header.profile')}
            </Link>
          </div>
        </div>

        {children}
      </div>
    </section>
  );
}
