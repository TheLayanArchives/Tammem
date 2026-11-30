import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import AccountIcon from '../../../components/ui/AccountIcon';
import { SETTINGS_SECTION_KEYS } from '../settingsSections';

const ICONS = {
  personal: <Icon name="user" size={20} />,
  security: <Icon name="lock" size={20} />,
  notifications: <Icon name="bell" size={20} />,
  account: <AccountIcon name="userCog" size={20} />,
};

/* Section navigation. Each item is a real link to /settings?section=…,
   so the URL always matches what is shown (and Back/Forward work).
   variant="side"  → vertical sidebar (desktop)
   variant="tabs"  → 2 × 2 selector (tablet / mobile) */
export default function SettingsSidebar({ active, variant }) {
  const { t } = useTranslation('settings');

  return (
    <nav aria-label={t('nav.aria')} className={`settings-nav settings-nav--${variant}`}>
      {SETTINGS_SECTION_KEYS.map((key) => {
        const isActive = key === active;
        return (
          <Link
            key={key}
            to={`/settings?section=${key}`}
            className={`settings-nav__item${isActive ? ' is-active' : ''}`}
            aria-current={isActive ? 'page' : undefined}
          >
            {variant === 'side' && (
              <span className="settings-nav__icon" aria-hidden="true">
                {ICONS[key]}
              </span>
            )}
            {t(`sections.${key}.title`)}
          </Link>
        );
      })}
    </nav>
  );
}
