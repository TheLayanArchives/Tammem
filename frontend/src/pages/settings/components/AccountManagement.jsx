import { useCallback, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import AccountIcon from '../../../components/ui/AccountIcon';
import useLogout from '../../../hooks/useLogout';
import DeleteAccountDialog from './DeleteAccountDialog';
import FormNotice from './FormNotice';

/* Log out + request account deletion.
   When the profile menu's "Log Out" can't end the session (backend not
   connected), it opens this section with { logoutResult } in the route
   state so the explanation appears here. */
export default function AccountManagement() {
  const { t } = useTranslation('settings');
  const location = useLocation();
  const { logOut, pending } = useLogout();
  const [logoutResult, setLogoutResult] = useState(location.state?.logoutResult ?? null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const closeDialog = useCallback(() => setDialogOpen(false), []);

  const handleLogout = async () => {
    setLogoutResult(null);
    const result = await logOut();
    if (result !== 'done') setLogoutResult(result);
  };

  return (
    <div className="settings-account">
      <div className="settings-row">
        <div className="settings-row__text">
          <h3>{t('logout.title')}</h3>
          <p>{t('logout.description')}</p>
          {logoutResult && (
            <FormNotice tone={logoutResult === 'failed' ? 'error' : 'info'}>
              {logoutResult === 'failed' ? t('notices.failed') : t('notices.logoutNotConnected')}
            </FormNotice>
          )}
        </div>
        <button type="button" className="btn btn--secondary settings-row__btn settings-btn--neutral" onClick={handleLogout} disabled={pending}>
          <AccountIcon name="logOut" size={18} />
          {t('logout.title')}
        </button>
      </div>

      <div className="settings-row settings-row--danger">
        <div className="settings-row__text">
          <h3>{t('delete.title')}</h3>
          <p>{t('delete.description')}</p>
        </div>
        <button type="button" className="btn settings-row__btn settings-btn--danger" onClick={() => setDialogOpen(true)} aria-haspopup="dialog">
          <AccountIcon name="trash" size={18} />
          {t('delete.title')}
        </button>
      </div>

      {dialogOpen && <DeleteAccountDialog onClose={closeDialog} />}
    </div>
  );
}
