import { useTranslation } from 'react-i18next';
import logoDark from '../../assets/logo-dark.png';
import './PublicFooter.css';

// worked out once when the file loads
const YEAR = new Date().getFullYear();

/* Footer columns are data: to add a link, add a line here
   and its text to landing.json → "footer". */
const COLUMNS = [
  {
    titleKey: 'footer.platformTitle',
    links: [
      { href: '/#how', labelKey: 'footer.how' },
      { href: '/#features', labelKey: 'footer.features' },
      { href: '/#who', labelKey: 'footer.who' },
      { href: '/#after', labelKey: 'footer.after' },
    ],
  },
  {
    titleKey: 'footer.helpTitle',
    links: [
      { href: '/#faq', labelKey: 'footer.faq' },
      { href: '/contact', labelKey: 'footer.contact' },
      { href: '/resources', labelKey: 'footer.resources' },
    ],
  },
  {
    titleKey: 'footer.legalTitle',
    links: [
      { href: '/privacy', labelKey: 'footer.privacy' },
      { href: '/terms', labelKey: 'footer.terms' },
    ],
  },
];

export default function PublicFooter() {
  const { t } = useTranslation('landing');

  return (
    <footer className="public-footer">
      <div className="public-footer__inner">
        <div className="public-footer__top">
          <div className="public-footer__brand">
            <img src={logoDark} alt={t('footer.logoAlt')} className="public-footer__logo" />
            <p>{t('footer.about')}</p>
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.titleKey} aria-label={t(column.titleKey)} className="public-footer__col">
              <span className="public-footer__col-title">{t(column.titleKey)}</span>
              {column.links.map((link) => (
                <a key={link.href} href={link.href}>
                  {t(link.labelKey)}
                </a>
              ))}
            </nav>
          ))}
        </div>

        <div className="public-footer__bottom">
          <span>{t('footer.rights', { year: YEAR })}</span>
          <span>{t('footer.independent')}</span>
        </div>
      </div>
    </footer>
  );
}
