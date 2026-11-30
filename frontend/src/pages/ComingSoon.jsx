import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/* Temporary page for routes we haven't built yet, so every
   link on the Home page goes somewhere instead of breaking. */
export default function ComingSoon({ titleKey,title }) {
   const { t } = useTranslation('common');

  return (
    <div className="container" style={{ paddingBlock: '72px', textAlign: 'center' }}>

      <h1 style={{ fontSize: '28px', fontWeight: 800 }}>
        {titleKey ? t(titleKey) : title}
      </h1>
      
      <p style={{ margin: '12px 0 24px', color: 'var(--color-text-2)' }}>
        {t('pages.comingSoon')} </p>

      <Link to="/home" className="btn btn--secondary"> {t('actions.backHome')} </Link>

    </div>
  );
}
