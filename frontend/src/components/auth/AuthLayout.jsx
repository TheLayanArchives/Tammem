import { Link, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../ui/Icon';
import LanguageSwitcher from '../layout/LanguageSwitcher';
import logoLight from '../../assets/logo-light.png';
import './AuthLayout.css';

// worked out once when the file loads
const YEAR = new Date().getFullYear();

/* Frame for Login and Sign Up, as in the approved designs:
   a minimal white header (logo, "back to home", language) and a
   small centred footer. The public header/footer are not used here. */
export default function AuthLayout() {
  const { t } = useTranslation('auth');

  return (
    <div className="app-shell auth-shell">
      <header className="auth-header">
        <div className="auth-header__inner">
          <Link to="/" className="auth-header__logo" aria-label={t('layout.homeAria')}>
            <img src={logoLight} alt={t('layout.logoAlt')} />
          </Link>

          <div className="auth-header__actions">
            <Link to="/" className="auth-header__back">
              {/* "back" = the forward arrow mirrored, in both languages */}
              <span className="auth-header__back-icon" aria-hidden="true">
                <Icon name="arrowForward" size={18} strokeWidth={2} />
              </span>
              {t('layout.backHome')}
            </Link>
            <LanguageSwitcher />
          </div>
        </div>
      </header>

      <main className="app-shell__main auth-main">
        <Outlet />
      </main>

      <footer className="auth-footer">
        © {YEAR} {t('layout.brand')} · <Link to="/privacy">{t('layout.privacy')}</Link> ·{' '}
        <Link to="/terms">{t('layout.terms')}</Link>
      </footer>
    </div>
  );
}
