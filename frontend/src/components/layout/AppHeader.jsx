
import { Link, NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../ui/Icon';
import LanguageSwitcher from './LanguageSwitcher';
import UserProfileDropdown from './UserProfileDropdown';
import logoDark from '../../assets/logo-dark.png';
import './AppHeader.css';

/* Navigation items use translation keys instead of hardcoded text. */
const NAV_ITEMS = [
  { to: '/home', labelKey: 'nav.home' },
  { to: '/businesses', labelKey: 'nav.businesses' },
  { to: '/guide', labelKey: 'nav.guide' },
  { to: '/help', labelKey: 'nav.help' },
];

export default function AppHeader({ user }) {
  // Get the translation function for the selected language.
  const { t } = useTranslation();

  return (
    <header className="app-header">
      <div className="app-header__inner">
        <div className="app-header__start">

          {/* Tammem Logo */}
          <Link
            to="/home"
            className="app-header__logo"
            aria-label={t('app.homeAria')}
          >
            <img
              src={logoDark}
              alt={t('app.logoAlt')}
            />
          </Link>

          {/* Navigation Links */}
          <nav
            aria-label={t('nav.ariaLabel')}
            className="app-header__nav"
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className="app-header__link"
              >
                {t(item.labelKey)}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="app-header__end">

          {/* Language Switcher */}
          <LanguageSwitcher />

          {/* Notifications */}
          <button
            type="button"
            className="app-header__btn app-header__btn--icon"
            aria-label={t('header.notifications')}
          >
            <Icon name="bell" size={20} />
          </button>

          {/* User Account Dropdown */}
          <UserProfileDropdown user={user} />

        </div>
      </div>
    </header>
  );
}
