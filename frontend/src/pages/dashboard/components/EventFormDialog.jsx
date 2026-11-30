import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { NOTE_MAX, TITLE_MAX, checkEvent } from '../calendarLogic';
import CalendarDialog from './CalendarDialog';

const ERROR_KEYS = {
  title: { required: 'calendar.form.errorTitleRequired', tooLong: 'calendar.form.errorTitleTooLong' },
  date: { required: 'calendar.form.errorDateRequired', invalid: 'calendar.form.errorDateInvalid' },
  note: { tooLong: 'calendar.form.errorNoteTooLong' },
};

/* Add or edit one of the user's OWN events (title, date, optional note).
   `event` is given when editing. `onSave(fields)` returns a promise. */
export default function EventFormDialog({ event, defaultDate, onSave, onClose }) {
  const { t } = useTranslation('dashboard');
  const editing = Boolean(event);
  const [fields, setFields] = useState({
    title: event?.title ?? '',
    date: event?.date ?? defaultDate,
    note: event?.note ?? '',
  });
  const [errors, setErrors] = useState({});
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const titleRef = useRef(null);
  const dateRef = useRef(null);
  const noteRef = useRef(null);
  const focusField = (name) => ({ title: titleRef, date: dateRef, note: noteRef })[name].current?.focus();

  const set = (name) => (e) => {
    const value = e.target.value;
    setFields((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const errorText = (name) => errors[name] && t(ERROR_KEYS[name][errors[name]], { max: name === 'note' ? NOTE_MAX : TITLE_MAX });

  const submit = async (e) => {
    e.preventDefault();
    const found = checkEvent(fields);
    const first = ['title', 'date', 'note'].find((name) => found[name]);
    if (first) {
      setErrors(found);
      focusField(first);
      return;
    }
    setErrors({});
    setFailed(false);
    setSaving(true);
    try {
      await onSave(fields);
    } catch (err) {
      const [kind, field, problem] = String(err?.code || '').split(':');
      if (kind === 'invalid_event' && ERROR_KEYS[field]?.[problem]) {
        setErrors({ [field]: problem });
        focusField(field);
      } else setFailed(true);
      setSaving(false);
    }
  };

  const describe = (name, hint) => [hint && `event-${name}-hint`, errors[name] && `event-${name}-error`].filter(Boolean).join(' ') || undefined;

  return (
    <CalendarDialog
      id="event-form"
      title={t(editing ? 'calendar.form.editTitle' : 'calendar.form.addTitle')}
      closeLabel={t('calendar.form.close')}
      onClose={onClose}
      initialFocusRef={titleRef}
    >
      <form className="dash-dialog__body" onSubmit={submit} noValidate>
        <div className="dash-field">
          <label htmlFor="event-title">{t('calendar.form.titleLabel')}</label>
          <input
            ref={titleRef}
            id="event-title"
            type="text"
            autoComplete="off"
            value={fields.title}
            onChange={set('title')}
            aria-invalid={errors.title ? 'true' : 'false'}
            aria-describedby={describe('title', true)}
          />
          <span id="event-title-hint" className="dash-field__hint dash-field__hint--split">
            <span>{t('calendar.form.titleHint', { max: TITLE_MAX })}</span>
            <bdi dir="ltr" className={fields.title.trim().length > TITLE_MAX ? 'is-over' : ''}>
              {t('calendar.form.counter', { count: fields.title.trim().length, max: TITLE_MAX })}
            </bdi>
          </span>
          {errors.title && (
            <span id="event-title-error" className="dash-field__error" role="alert">
              <Icon name="alertCircle" size={15} strokeWidth={2} />
              {errorText('title')}
            </span>
          )}
        </div>

        <div className="dash-field">
          <label htmlFor="event-date">{t('calendar.form.dateLabel')}</label>
          <input
            ref={dateRef}
            id="event-date"
            type="date"
            dir="ltr"
            value={fields.date}
            onChange={set('date')}
            aria-invalid={errors.date ? 'true' : 'false'}
            aria-describedby={describe('date', false)}
          />
          {errors.date && (
            <span id="event-date-error" className="dash-field__error" role="alert">
              <Icon name="alertCircle" size={15} strokeWidth={2} />
              {errorText('date')}
            </span>
          )}
        </div>

        <div className="dash-field">
          <label htmlFor="event-note">{t('calendar.form.noteLabel')}</label>
          <textarea
            ref={noteRef}
            id="event-note"
            rows={3}
            value={fields.note}
            onChange={set('note')}
            aria-invalid={errors.note ? 'true' : 'false'}
            aria-describedby={describe('note', true)}
          />
          <span id="event-note-hint" className="dash-field__hint dash-field__hint--split">
            <span>{t('calendar.form.noteHint', { max: NOTE_MAX })}</span>
            <bdi dir="ltr" className={fields.note.trim().length > NOTE_MAX ? 'is-over' : ''}>
              {t('calendar.form.counter', { count: fields.note.trim().length, max: NOTE_MAX })}
            </bdi>
          </span>
          {errors.note && (
            <span id="event-note-error" className="dash-field__error" role="alert">
              <Icon name="alertCircle" size={15} strokeWidth={2} />
              {errorText('note')}
            </span>
          )}
        </div>

        {failed && (
          <p className="dash-field__error" role="alert">
            <Icon name="alertCircle" size={15} strokeWidth={2} />
            {t('calendar.form.errorFailed')}
          </p>
        )}

        <p className="dash-dialog__note">
          <Icon name="info" size={15} strokeWidth={2} />
          {t('calendar.form.demoNote')}
        </p>

        <div className="dash-dialog__actions">
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? t('calendar.form.saving') : t(editing ? 'calendar.form.saveChanges' : 'calendar.form.save')}
          </button>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={saving}>
            {t('calendar.form.cancel')}
          </button>
        </div>
      </form>
    </CalendarDialog>
  );
}
