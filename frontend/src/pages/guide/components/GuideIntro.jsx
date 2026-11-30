import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';

/* Compact purple page header (same pattern as My Businesses). */
export default function GuideIntro() {
  const { t } = useTranslation('guide');

  return (
    <section className="guide-header" aria-labelledby="guide-title">
      <div className="container guide-header__inner">
        <nav aria-label={t('header.breadcrumbAria')} className="guide-header__crumbs">
          <Link to="/home">{t('header.crumbHome')}</Link>
          <span className="guide-header__sep" aria-hidden="true">
            <Icon name="arrowForward" size={14} strokeWidth={2} />
          </span>
          <span aria-current="page">{t('header.title')}</span>
        </nav>

        <div className="guide-header__title-row">
          <h1 id="guide-title" className="guide-header__title">{t('header.title')}</h1>
          <span className="guide-header__badge">
            <Icon name="book" size={14} strokeWidth={2} />
            {t('header.badge')}
          </span>
        </div>

        <p className="guide-header__subtitle">{t('header.subtitle')}</p>
        <p className="guide-header__intro">{t('header.intro')}</p>
      </div>
    </section>
  );
}
