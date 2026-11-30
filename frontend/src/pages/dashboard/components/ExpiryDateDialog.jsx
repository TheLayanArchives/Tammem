import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { checkNewExpiry } from '../dashboardLogic';
import { formatDate, useLocalize } from '../../../utils/localize';

const ERROR_KEYS = {
  required: 'expiryDialog.errorRequired',
  invalid: 'expiryDialog.errorInvalid',
  notLater: 'expiryDialog.errorNotLater',
  failed: 'expiryDialog.errorFailed',
};

/* Records the new expiry date AFTER the user renewed on the official
   platform. `onSave(date)` returns a promise (the service call).
   Escape / Cancel / backdrop close it; focus stays inside while open. */
export default function ExpiryDateDialog({ license, onSave, onClose }) {
  const { t } = useTranslation('dashboard');
  const loc = useLocalize();
  const [value, setValue] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef(null);
  const inputRef = useRef(null);

  // the date field gets focus when the dialog opens
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      // keep keyboard focus inside the dialog
      const focusable = dialogRef.current.querySelectorAll('button:not([disabled]), input:not([disabled])');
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
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async (event) => {
    event.preventDefault();
    const problem = checkNewExpiry(value, license.expiryDate);
    if (problem) {
      setError(problem);
      inputRef.current?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(value);
    } catch (err) {
      const code = String(err?.code || '');
      setError(code.startsWith('invalid_date:') ? code.split(':')[1] : 'failed');
      setSaving(false);
    }
  };

  return (
    <div className="dash-dialog__backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={dialogRef} className="dash-dialog" role="dialog" aria-modal="true" aria-labelledby="expiry-title" aria-describedby="expiry-desc">
        <div className="dash-dialog__head">
          <h2 id="expiry-title">{t('expiryDialog.title')}</h2>
          <button type="button" className="dash-icon-btn dash-dialog__close" aria-label={t('expiryDialog.close')} onClick={onClose}>
            <Icon name="close" size={18} strokeWidth={2} />
          </button>
        </div>

        <form className="dash-dialog__body" onSubmit={submit} noValidate>
          <div id="expiry-desc" className="dash-dialog__license">
            <strong>{loc(license.title)}</strong>
            <span>
              {t('expiryDialog.current')} <bdi dir="ltr" className="dash-license__num">{formatDate(license.expiryDate)}</bdi>
            </span>
          </div>

          <div className="dash-field">
            <label htmlFor="expiry-new">{t('expiryDialog.label')}</label>
            <input
              ref={inputRef}
              id="expiry-new"
              type="date"
              dir="ltr"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              aria-invalid={error ? 'true' : 'false'}
              aria-describedby={error ? 'expiry-hint expiry-error' : 'expiry-hint'}
            />
            <span id="expiry-hint" className="dash-field__hint">{t('expiryDialog.hint')}</span>
            {error && (
              <span id="expiry-error" className="dash-field__error" role="alert">
                <Icon name="alertCircle" size={15} strokeWidth={2} />
                {t(ERROR_KEYS[error] || ERROR_KEYS.failed)}
              </span>
            )}
          </div>

          <p className="dash-dialog__note">
            <Icon name="info" size={15} strokeWidth={2} />
            {t('expiryDialog.demoNote')}
          </p>

          <div className="dash-dialog__actions">
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? t('expiryDialog.saving') : t('expiryDialog.save')}
            </button>
            <button type="button" className="btn btn--secondary" onClick={onClose} disabled={saving}>
              {t('expiryDialog.cancel')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
