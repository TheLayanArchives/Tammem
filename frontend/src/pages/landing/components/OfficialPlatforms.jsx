import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';

/* White strip that overlaps the bottom edge of the hero. */
export default function OfficialPlatforms() {
  const { t } = useTranslation('landing');
  const platforms = t('platforms.items', { returnObjects: true });

  return (
    <section className="lp-platforms" aria-labelledby="gov-title">
      <div className="lp-platforms__card">
        <h2 id="gov-title" className="lp-platforms__title">{t('platforms.title')}</h2>
        <ul className="lp-platforms__list">
          {platforms.map((name) => (
            <li key={name}>
              <Icon name="landmark" size={18} className="lp-platforms__icon" />
              {name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
