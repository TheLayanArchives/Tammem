import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/* One ON/OFF switch. For now it only changes what is shown on this page:
   it is NOT sent to the server (accountService.updateNotificationPreference
   is ready for when Django is connected) and not stored in the browser. */
export default function NotificationSettings({ initialEnabled }) {
  const { t } = useTranslation('settings');
  const [enabled, setEnabled] = useState(initialEnabled);

  return (
    <div className="settings-notifications">
      <div className="settings-toggle-row">
        <div className="settings-toggle-row__text">
          <span id="settings-notif-label" className="settings-toggle-row__title">{t('notifications.title')}</span>
          <span id="settings-notif-desc" className="settings-toggle-row__desc">{t('notifications.description')}</span>
        </div>
        <div className="settings-toggle-row__control">
          <span className={`settings-toggle-row__state${enabled ? ' is-on' : ''}`} aria-hidden="true">
            {enabled ? t('notifications.on') : t('notifications.off')}
          </span>
          <button
            type="button"
            role="switch"
            className={`settings-switch${enabled ? ' is-on' : ''}`}
            aria-checked={enabled}
            aria-labelledby="settings-notif-label"
            aria-describedby="settings-notif-desc settings-notif-note"
            onClick={() => setEnabled((on) => !on)}
          >
            <span className="settings-switch__knob" aria-hidden="true" />
          </button>
        </div>
      </div>
      <p id="settings-notif-note" className="settings-note">{t('notifications.localNote')}</p>
    </div>
  );
}
