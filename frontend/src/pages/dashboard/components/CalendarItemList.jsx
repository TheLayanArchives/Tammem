import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import useCalendarText from './useCalendarText';

const KIND_ICONS = { license: 'fileCheck', deadline: 'landmark', event: 'user' };

/* A list of calendar items; each one opens its details.
   `showDate` (the "Coming up" list) adds the date and a more compact row.
   Official items (license / deadline) carry their urgency colour and a lock;
   the user's own events have a dashed purple style. */
export default function CalendarItemList({ items, onOpen, showDate = false }) {
  const { t } = useTranslation('dashboard');
  const text = useCalendarText();

  return (
    <ul className="dash-cal__items">
      {items.map((item) => {
        const title = text.titleOf(item);
        const authority = text.authorityOf(item);
        return (
          <li key={item.key}>
            <button
              type="button"
              className={`dash-cal__item dash-cal__item--${item.kind} dash-cal__item--${item.urgency}${showDate ? ' is-compact' : ''}`}
              data-item={item.key}
              aria-label={`${t('calendar.openItem', { title })} — ${text.kindOf(item)}, ${text.whenOf(item)}`}
              onClick={(event) => onOpen(item, event.currentTarget)}
            >
              <span className="dash-cal__item-icon" aria-hidden="true">
                <Icon name={KIND_ICONS[item.kind]} size={15} strokeWidth={1.9} />
              </span>
              <span className="dash-cal__item-main">
                <span className="dash-cal__item-title">
                  <bdi>{title}</bdi>
                </span>
                <span className="dash-cal__item-meta">
                  <span className="dash-cal__item-kind">
                    {item.official && <Icon name="lock" size={11} strokeWidth={2.2} />}
                    {text.kindOf(item)}
                  </span>
                  {authority && !showDate && <span>{authority}</span>}
                  {showDate && (
                    <bdi dir="ltr" className="dash-cal__item-date">
                      {text.shortDate(item.date)}
                    </bdi>
                  )}
                </span>
              </span>
              <span className={`dash-cal__item-when dash-cal__item-when--${item.urgency}`}>{text.whenOf(item)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
