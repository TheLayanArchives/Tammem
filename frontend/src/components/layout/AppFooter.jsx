
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import './AppFooter.css';

// Get the current year automatically.
const YEAR = new Date().getFullYear();

export default function AppFooter() {
  // Get the translation function.
  const { t } = useTranslation();

  return (
    <footer className="app-footer">
      <div className="container app-footer__inner">

        {/* Footer disclaimer */}
        <span>
          {t('footer.disclaimer', { year: YEAR })}
        </span>

        {/* Footer navigation links */}
        <nav
          aria-label={t('footer.ariaLabel')}
          className="app-footer__links"
        >
          <Link to="/privacy">
            {t('footer.privacy')}
          </Link>

          <Link to="/terms">
            {t('footer.terms')}
          </Link>

          <Link to="/contact">
            {t('footer.contact')}
          </Link>
        </nav>

      </div>
    </footer>
  );
}
