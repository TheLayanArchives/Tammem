
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from './LanguageSwitcher';
import logoDark from '../../assets/logo-dark.png';
import './PublicHeader.css';

/* Header for public pages.
   Overlay on Landing, solid background on other pages. */

const SECTION_LINKS = [
  { href: '/#top', labelKey: 'header.home' },
  { href: '/#how', labelKey: 'header.how' },
  { href: '/#features', labelKey: 'header.features' },
  { href: '/#who', labelKey: 'header.who' },
  { href: '/#faq', labelKey: 'header.faq' },
];

export default function PublicHeader() {
  const { t } = useTranslation('landing');
  const { pathname } = useLocation();
  const isLanding = pathname === '/';

  return (
    <header
      className={`public-header ${
        isLanding
          ? 'public-header--overlay'
          : 'public-header--solid'
      }`}
    >
      <div className="public-header__inner">
        <Link
          to="/"
          className="public-header__logo"
          aria-label={t('header.homeAria')}
        >
          <img
            src={logoDark}
            alt={t('header.logoAlt')}
          />
        </Link>

        <nav
          aria-label={t('header.navAria')}
          className="public-header__nav"
        >
          {SECTION_LINKS.map((link, index) => (
            <a
              key={link.href}
              href={link.href}
              className="public-header__link"
              aria-current={
                isLanding && index === 0
                  ? 'page'
                  : undefined
              }
            >
              {t(link.labelKey)}
            </a>
          ))}
        </nav>

        <div className="public-header__actions">
          <LanguageSwitcher />

          <Link
            to="/login"
            className="btn btn--sm btn--ghost-dark"
          >
            {t('header.login')}
          </Link>
        </div>
      </div>
    </header>
  );
}
