import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';

/* "Who is Tammem for?" — persona cards with a coloured illustrated top. */
const PERSONA_LOOK = {
  cafes: { icon: 'coffee', variant: 1 },
  consultants: { icon: 'monitor', variant: 2 },
  stores: { icon: 'shoppingBag', variant: 3 },
  firstTime: { icon: 'rocket', variant: 4 },
};

export default function Audience() {
  const { t } = useTranslation('landing');
  const items = t('who.items', { returnObjects: true });

  return (
    <section id="who" className="lp-section lp-who" aria-labelledby="who-title">
      <div className="lp-container lp-who__inner">
        <div className="lp-who__head">
          <div className="lp-heading lp-heading--start">
            <span className="lp-eyebrow lp-eyebrow--blue">{t('who.eyebrow')}</span>
            <h2 id="who-title" className="lp-heading__title">{t('who.title')}</h2>
          </div>
          <p className="lp-who__text">{t('who.text')}</p>
        </div>

        <ul className="lp-who__grid">
          {items.map((item) => {
            const look = PERSONA_LOOK[item.id] ?? PERSONA_LOOK.cafes;
            return (
              <li key={item.id} className="lp-card lp-persona">
                <div className={`lp-persona__art lp-persona__art--${look.variant}`} aria-hidden="true">
                  <span className="lp-persona__shape" />
                  <span className="lp-persona__icon">
                    <Icon name={look.icon} size={42} strokeWidth={1.6} />
                  </span>
                </div>
                <div className="lp-persona__body">
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
