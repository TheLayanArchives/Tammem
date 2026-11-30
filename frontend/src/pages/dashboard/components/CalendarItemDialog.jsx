import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import CalendarDialog from './CalendarDialog';
import useCalendarText from './useCalendarText';

/* Details of one calendar item.
   license  → read-only, with "Show in Licenses"
   deadline → read-only
   event    → the user's own: Edit and Delete */
export default function CalendarItemDialog({ item, onClose, onEdit, onDelete, onShowLicense }) {
  const { t } = useTranslation('dashboard');
  const text = useCalendarText();
  const authority = text.authorityOf(item);
  const isEvent = item.kind === 'event';

  return (
    <CalendarDialog id="cal-item" title={text.titleOf(item)} closeLabel={t('calendar.details.close')} onClose={onClose} describedBy="cal-item-desc">
      <div className="dash-dialog__body">
        <span className={`dash-cal__tag dash-cal__tag--${item.kind}`}>
          {item.official && <Icon name="lock" size={12} strokeWidth={2.2} />}
          {text.kindOf(item)}
        </span>

        <dl id="cal-item-desc" className="dash-cal__facts">
          <div>
            <dt>{t('calendar.details.date')}</dt>
            <dd>
              {text.weekdayOf(item.date)} <bdi dir="ltr">{text.shortDate(item.date)}</bdi>
            </dd>
          </div>
          <div>
            <dt>{t('calendar.details.status')}</dt>
            <dd className={`dash-cal__item-when--${item.urgency}`}>{text.whenOf(item)}</dd>
          </div>
          {authority && (
            <div>
              <dt>{t('calendar.details.authority')}</dt>
              <dd>{authority}</dd>
            </div>
          )}
          {isEvent && item.record.note && (
            <div>
              <dt>{t('calendar.details.note')}</dt>
              <dd className="dash-cal__note-text">
                <bdi>{item.record.note}</bdi>
              </dd>
            </div>
          )}
        </dl>

        {!isEvent && (
          <p className="dash-cal__readonly">
            <Icon name="lock" size={15} strokeWidth={2} />
            {t(item.kind === 'license' ? 'calendar.details.licenseReadOnly' : 'calendar.details.deadlineReadOnly')}
          </p>
        )}

        <div className="dash-dialog__actions">
          {isEvent && (
            <>
              <button type="button" className="btn btn--primary" onClick={() => onEdit(item)}>
                <Icon name="pencil" size={16} />
                {t('calendar.details.edit')}
              </button>
              <button type="button" className="btn btn--secondary dash-cal__danger" onClick={() => onDelete(item)}>
                <Icon name="trash" size={16} />
                {t('calendar.details.delete')}
              </button>
            </>
          )}
          {item.kind === 'license' && (
            <button type="button" className="btn btn--primary" onClick={() => onShowLicense(item)}>
              <Icon name="fileCheck" size={16} />
              {t('calendar.details.showLicense')}
            </button>
          )}
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            {t('calendar.details.close')}
          </button>
        </div>
      </div>
    </CalendarDialog>
  );
}
