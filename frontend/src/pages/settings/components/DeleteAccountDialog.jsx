import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AccountIcon from '../../../components/ui/AccountIcon';
import { requestAccountDeletion } from '../../../services/accountService';
import { isNotConnected } from '../../../services/authService';
import FormNotice from './FormNotice';

/* Confirmation dialog for deleting the account.
   - The red button stays disabled until the user ticks the checkbox.
   - Escape / Cancel / clicking the backdrop closes it; focus returns to the trigger.
   - Tab stays inside the dialog while it is open.
   It never says the account was deleted unless the backend confirms. */
export default function DeleteAccountDialog({ onClose }) {
  const { t } = useTranslation('settings');
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(null);
  const dialogRef = useRef(null);

  useEffect(() => {
    const previous = document.activeElement;
    const dialog = dialogRef.current;
    dialog?.querySelector('input, button')?.focus();
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), a[href]'));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = originalOverflow;
      previous?.focus?.();
    };
  }, [onClose]);

  const handleDelete = async () => {
    setPending(true);
    setNotice(null);
    try {
      await requestAccountDeletion();
      // Once Django is connected: the backend ends the session and the app goes to the landing page.
    } catch (error) {
      setNotice(isNotConnected(error) ? 'notConnected' : 'failed');
    } finally {
      setPending(false);
    }
  };

  const items = t('delete.items', { returnObjects: true });

  return (
    <div
      className="settings-dialog__backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="settings-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-dialog-title"
        aria-describedby="delete-dialog-desc"
      >
        <div className="settings-dialog__head">
          <span className="settings-dialog__icon" aria-hidden="true">
            <AccountIcon name="alertTriangle" size={22} strokeWidth={1.9} />
          </span>
          <div>
            <h2 id="delete-dialog-title">{t('delete.dialogTitle')}</h2>
            <p id="delete-dialog-desc">{t('delete.dialogText')}</p>
          </div>
        </div>

        <ul className="settings-dialog__list">
          {(Array.isArray(items) ? items : []).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="settings-dialog__policy">{t('delete.policy')}</p>

        <label className="settings-dialog__confirm">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          {t('delete.confirm')}
        </label>

        {notice && (
          <FormNotice tone={notice === 'failed' ? 'error' : 'info'} role="alert">
            {notice === 'failed' ? t('notices.failed') : t('notices.deleteNotConnected')}
          </FormNotice>
        )}

        <div className="settings-dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            {t('actions.cancel')}
          </button>
          <button type="button" className="btn settings-btn--danger-solid" onClick={handleDelete} disabled={!confirmed || pending}>
            {pending ? t('actions.sending') : t('delete.submit')}
          </button>
        </div>
      </div>
    </div>
  );
}
