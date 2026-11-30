import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import logoDark from '../../../assets/logo-dark.png';

export default function FinalCta() {
  const { t } = useTranslation('landing');

  return (
    <section className="lp-cta" aria-labelledby="cta-title">
      <div className="lp-cta__shape lp-cta__shape--fill" aria-hidden="true" />
      <div className="lp-cta__shape lp-cta__shape--outline" aria-hidden="true" />

      <div className="lp-container lp-cta__inner">
        <img src={logoDark} alt="" className="lp-cta__logo" />
        <h2 id="cta-title" className="lp-cta__title">{t('cta.title')}</h2>
        <p className="lp-cta__text">{t('cta.text')}</p>
        <div className="lp-cta__buttons">
          <Link to="/signup" className="btn btn--lg btn--white lp-cta__btn lp-shadow-btn">
            {t('cta.primary')}
            <Icon name="arrowForward" size={20} strokeWidth={2} className="icon-dir" />
          </Link>
          <Link to="/login" className="btn btn--lg btn--ghost-dark lp-cta__btn">
            {t('cta.secondary')}
          </Link>
        </div>
      </div>
    </section>
  );
}
