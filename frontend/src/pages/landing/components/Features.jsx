import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import SectionHeading from './SectionHeading';

const FEATURE_LOOK = {
  pathway: { icon: 'route', tone: 'purple' },
  prerequisites: { icon: 'link', tone: 'blue' },
  documents: { icon: 'fileCheck', tone: 'teal' },
  links: { icon: 'externalLink', tone: 'purple' },
  progress: { icon: 'chartLine', tone: 'amber' },
  updates: { icon: 'scale', tone: 'blue' },
};

export default function Features() {
  const { t } = useTranslation('landing');
  const items = t('features.items', { returnObjects: true });

  return (
    <section id="features" className="lp-section lp-features" aria-labelledby="feat-title">
      <div className="lp-features__shape lp-features__shape--fill" aria-hidden="true" />
      <div className="lp-features__shape lp-features__shape--outline" aria-hidden="true" />

      <div className="lp-container lp-features__inner">
        <div className="lp-features__intro">
          <SectionHeading id="feat-title" eyebrow={t('features.eyebrow')} title={t('features.title')} text={t('features.text')} />
          <Link to="/signup" className="btn btn--primary lp-features__cta">
            {t('features.cta')}
            <Icon name="arrowForward" size={18} strokeWidth={2} className="icon-dir" />
          </Link>
        </div>

        <ul className="lp-features__grid">
          {items.map((item) => {
            const look = FEATURE_LOOK[item.id] ?? FEATURE_LOOK.pathway;
            return (
              <li key={item.id} className={`lp-card lp-feature lp-tone--${look.tone}`}>
                <span className="lp-feature__icon" aria-hidden="true">
                  <Icon name={look.icon} size={26} />
                </span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
