import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/* Temporary page for /login and /signup until we build them.
   It only says the page is coming — no fake login behaviour.
   <PublicPlaceholder titleKey="placeholder.login" /> */
export default function PublicPlaceholder({ titleKey }) {
  const { t } = useTranslation('landing');

  return (
    <div className="container" style={{ paddingBlock: '96px', textAlign: 'center' }}>
      <h1 style={{ fontSize: '28px', fontWeight: 800 }}>{t(titleKey)}</h1>
      <p style={{ margin: '12px 0 24px', color: 'var(--color-text-2)' }}>{t('placeholder.text')}</p>
      <Link to="/" className="btn btn--secondary">{t('placeholder.back')}</Link>
    </div>
  );
}
