import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { formatDate } from '../../../utils/localize';
import CalendarDialog from './CalendarDialog';

/* Confirmation before deleting one of the user's events.
   Focus starts on "Keep event", the safe choice. */
export default function DeleteEventDialog({ event, onConfirm, onClose }) {
  const { t } = useTranslation('dashboard');
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const cancelRef = useRef(null);

  const confirm = async () => {
    setDeleting(true);
    setFailed(false);
    try {
      await onConfirm();
    } catch {
      setFailed(true);
      setDeleting(false);
    }
  };

  return (
    <CalendarDialog
      id="cal-delete"
      role="alertdialog"
      title={t('calendar.confirm.title')}
      closeLabel={t('calendar.form.close')}
      onClose={onClose}
      initialFocusRef={cancelRef}
      describedBy="cal-delete-desc"
      className="dash-dialog--small"
    >
      <div className="dash-dialog__body">
        <p id="cal-delete-desc" className="dash-cal__confirm-text">
          {t('calendar.confirm.body', { title: event.title, date: formatDate(event.date) })}
        </p>
        {failed && (
          <p className="dash-field__error" role="alert">
            <Icon name="alertCircle" size={15} strokeWidth={2} />
            {t('calendar.confirm.failed')}
          </p>
        )}
        <div className="dash-dialog__actions">
          <button type="button" className="btn btn--primary dash-cal__danger-solid" onClick={confirm} disabled={deleting}>
            <Icon name="trash" size={16} />
            {deleting ? t('calendar.confirm.deleting') : t('calendar.confirm.delete')}
          </button>
          <button ref={cancelRef} type="button" className="btn btn--secondary" onClick={onClose} disabled={deleting}>
            {t('calendar.confirm.cancel')}
          </button>
        </div>
      </div>
    </CalendarDialog>
  );
}
