import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import { getAccount } from '../../services/accountService';
import { resolveSection } from './settingsSections';
import SettingsSidebar from './components/SettingsSidebar';
import PersonalInformation from './components/PersonalInformation';
import SecuritySettings from './components/SecuritySettings';
import NotificationSettings from './components/NotificationSettings';
import AccountManagement from './components/AccountManagement';
import './AccountSettingsPage.css';

/* /settings?section=personal | security | notifications | account
   The URL decides the section (missing/invalid → personal), and the
   section links update the URL, so refresh, Back and shared links work. */
export default function AccountSettingsPage() {
  const { t } = useTranslation('settings');
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const section = resolveSection(searchParams.get('section'));

  // account details (sample data until Django is connected)
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ attempt: -1, account: null, error: false });
  const loading = result.attempt !== attempt;

  useEffect(() => {
    let ignore = false;
    getAccount()
      .then((account) => !ignore && setResult({ attempt, account, error: false }))
      .catch(() => !ignore && setResult({ attempt, account: null, error: true }));
    return () => {
      ignore = true;
    };
  }, [attempt]);

  const needsAccount = section === 'personal' || section === 'notifications';

  let content;
  if (needsAccount && loading) {
    content = (
      <div className="settings-loading" role="status" aria-label={t('states.loading')}>
        <div className="skeleton" style={{ width: '30%', height: 16 }} />
        <div className="skeleton" style={{ height: 50, borderRadius: 12 }} />
        <div className="skeleton" style={{ width: '30%', height: 16 }} />
        <div className="skeleton" style={{ height: 50, borderRadius: 12 }} />
      </div>
    );
  } else if (needsAccount && result.error) {
    content = (
      <div className="settings-error" role="alert">
        <p>{t('states.error')}</p>
        <button type="button" className="btn btn--secondary" onClick={() => setAttempt((n) => n + 1)}>
          <Icon name="refresh" size={18} />
          {t('states.retry')}
        </button>
      </div>
    );
  } else if (section === 'personal') {
    content = <PersonalInformation account={result.account} />;
  } else if (section === 'security') {
    content = <SecuritySettings />;
  } else if (section === 'notifications') {
    content = <NotificationSettings initialEnabled={result.account.notificationsEnabled} />;
  } else {
    // keyed by location so a notice sent from the profile menu shows even if already here
    content = <AccountManagement key={location.key} />;
  }

  return (
    <div className="settings-page">
      <div className="container settings-container">
        <header className="settings-heading">
          <nav aria-label={t('header.breadcrumbAria')} className="settings-heading__crumbs">
            <Link to="/home">{t('header.crumbHome')}</Link>
            <span className="settings-heading__sep" aria-hidden="true">
              <Icon name="arrowForward" size={14} strokeWidth={2} />
            </span>
            <span aria-current="page">{t('header.title')}</span>
          </nav>
          <h1>{t('header.title')}</h1>
          <p>{t('header.subtitle')}</p>
        </header>

        <SettingsSidebar active={section} variant="tabs" />

        <div className="settings-layout">
          <SettingsSidebar active={section} variant="side" />

          <section className="settings-panel" aria-labelledby="settings-section-title">
            <div className="settings-panel__head">
              <h2 id="settings-section-title">{t(`sections.${section}.title`)}</h2>
              <p>{t(`sections.${section}.description`)}</p>
            </div>
            {/* key: switching sections starts each form fresh */}
            <div key={section} className="settings-panel__body">
              {content}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
