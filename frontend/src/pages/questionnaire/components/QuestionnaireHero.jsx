import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';

const RING_RADIUS = 44;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/* Purple intro band with the progress ring (approved design). */
export default function QuestionnaireHero({ percent, answered, total, sectionLabel }) {
  const { t } = useTranslation('questionnaire');

  return (
    <section className="qn-hero" aria-labelledby="qn-title">
      <span className="qn-hero__shape qn-hero__shape--a" aria-hidden="true" />
      <span className="qn-hero__shape qn-hero__shape--b" aria-hidden="true" />
      <span className="qn-hero__shape qn-hero__shape--c" aria-hidden="true" />

      <div className="qn-hero__text">
        <nav aria-label={t('hero.breadcrumbAria')} className="qn-crumbs">
          <span>{t('hero.crumbJourney')}</span>
          <span className="flip-ltr" aria-hidden="true"><Icon name="chevronForward" size={14} strokeWidth={2} /></span>
          <span aria-current="page" className="qn-crumbs__current">{t('hero.crumbCurrent')}</span>
        </nav>
        <h1 id="qn-title" className="qn-hero__title">{t('hero.title')}</h1>
        <p className="qn-hero__lead">{t('hero.lead')}</p>
        <ul className="qn-hero__chips">
          <li><Icon name="clock" size={18} />{t('hero.chipTime')}</li>
          <li><Icon name="refresh" size={18} />{t('hero.chipAdaptive')}</li>
          <li><Icon name="check" size={18} />{t('hero.chipSaved')}</li>
        </ul>
      </div>

      <div className="qn-hero__progress">
        <div className="qn-ring">
          <svg width="108" height="108" viewBox="0 0 104 104" role="img" aria-label={t('hero.ringAria', { percent })}>
            <circle cx="52" cy="52" r={RING_RADIUS} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="10" />
            <circle
              cx="52" cy="52" r={RING_RADIUS} fill="none" stroke="#5EEAD4" strokeWidth="10" strokeLinecap="round"
              strokeDasharray={`${(RING_LENGTH * percent) / 100} ${RING_LENGTH}`}
              transform="rotate(-90 52 52)"
              className="qn-ring__value"
            />
          </svg>
          <span className="qn-ring__label" aria-hidden="true">{percent}%</span>
        </div>
        <div className="qn-hero__progress-text">
          <span className="qn-hero__section">{sectionLabel}</span>
          <span className="qn-hero__answered">{t('hero.answered', { answered, total })}</span>
          <span className="qn-hero__note">{t('hero.countNote')}</span>
        </div>
      </div>
    </section>
  );
}
