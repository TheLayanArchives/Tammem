import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { buildCalendarItems, filterItems, groupByDate, monthOf, shiftMonthIso, upcomingItems } from '../calendarLogic';
import useCalendarText from './useCalendarText';
import MonthGrid from './MonthGrid';
import CalendarItemList from './CalendarItemList';
import CalendarItemDialog from './CalendarItemDialog';
import EventFormDialog from './EventFormDialog';
import DeleteEventDialog from './DeleteEventDialog';

const FILTERS = [
  { key: 'all', label: 'calendar.filterAll' },
  { key: 'official', label: 'calendar.filterOfficial' },
  { key: 'mine', label: 'calendar.filterMine' },
];

/* Calendar: a compact monthly grid + the selected day's items.

   Items are worked out on every render from the records the page
   already has (calendarLogic.buildCalendarItems):
     licenses  → expiry dates, so an expiry updated in Licenses & Renewals
                 moves here at once and is never duplicated
     deadlines → government deadlines (read-only)
     events    → the user's own events (add / edit / delete)

   The page gives this panel key={business}, so a business switch starts
   it fresh: no selected day, filter or open dialog carries over.
   `actions` = { createEvent, updateEvent, deleteEvent } from useDashboard. */
export default function CalendarPanel({ today, licenses, deadlines, events, actions, onMessage, className = '' }) {
  const { t } = useTranslation('dashboard');
  const text = useCalendarText();
  const [selected, setSelected] = useState(today);
  const [filter, setFilter] = useState('all');
  const [dialog, setDialog] = useState(null); // { type: 'item' | 'form' | 'delete', … }
  const triggerRef = useRef(null);
  const pendingFocus = useRef(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false; // a save that finishes after a business switch shows no message here
    };
  }, []);

  // focus requested by an action is applied after the screen has updated
  useEffect(() => {
    if (!pendingFocus.current) return;
    const find = pendingFocus.current;
    pendingFocus.current = null;
    find()?.focus();
  });

  const view = monthOf(selected);
  const allItems = buildCalendarItems({ licenses, deadlines, events, today });
  const shown = filterItems(allItems, filter);
  const byDate = groupByDate(shown);
  const dayItems = byDate[selected] ?? [];
  const upcoming = dayItems.length ? [] : upcomingItems(shown, today, 3);

  const dayButton = () => document.querySelector(`#calendar [data-date="${selected}"]`);
  const focusAfter = (find) => {
    pendingFocus.current = () => find() ?? dayButton();
  };

  const closeDialog = () => {
    setDialog(null);
    const trigger = triggerRef.current;
    focusAfter(() => (trigger?.isConnected ? trigger : null));
  };

  const say = (key, title) => alive.current && onMessage({ tone: 'good', text: t(key, { title }) });

  const openItem = (item, trigger) => {
    triggerRef.current = trigger;
    setDialog({ type: 'item', key: item.key });
  };

  const openAdd = (trigger, date = selected) => {
    triggerRef.current = trigger;
    setDialog({ type: 'form', eventId: null, date });
  };

  const saveEvent = async (fields) => {
    const editingId = dialog.eventId;
    const list = editingId ? await actions.updateEvent(editingId, fields) : await actions.createEvent(fields);
    if (!alive.current) return;
    const saved = editingId ? list.find((e) => e.id === editingId) : list.at(-1);
    setDialog(null);
    setSelected(saved.date);
    if (filter === 'official') setFilter('all'); // so the event just saved is visible
    focusAfter(() => document.querySelector(`#calendar [data-item="event-${saved.id}"]`));
    say(editingId ? 'calendar.messages.updated' : 'calendar.messages.added', saved.title);
  };

  const deleteEvent = async () => {
    const event = events.find((e) => e.id === dialog.eventId);
    await actions.deleteEvent(event.id);
    if (!alive.current) return;
    setDialog(null);
    focusAfter(() => null); // the item is gone: focus its day
    say('calendar.messages.deleted', event.title);
  };

  const showLicense = (item) => {
    setDialog(null);
    focusAfter(() => {
      const row = document.getElementById(`license-${item.record.id}`);
      row?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return row?.querySelector('.dash-license__update');
    });
  };

  const goMonth = (n) => setSelected(shiftMonthIso(selected, n));

  // the dialog's item is looked up again on every render, so it is never stale
  const dialogItem = dialog?.type === 'item' ? allItems.find((item) => item.key === dialog.key) : null;
  const dialogEvent = dialog?.eventId ? events.find((e) => e.id === dialog.eventId) : null;
  const isEmpty = allItems.length === 0;

  return (
    <section id="calendar" className={`dash-panel dash-panel--calendar ${className}`} aria-labelledby="calendar-title">
      <div className="dash-panel__head">
        <div className="dash-panel__heading">
          <span className="dash-panel__icon" aria-hidden="true">
            <Icon name="calendar" size={18} />
          </span>
          <div>
            <h2 id="calendar-title" className="dash-panel__title">{t('calendar.title')}</h2>
            <p className="dash-panel__sub">{t('calendar.sub')}</p>
          </div>
        </div>
        <button type="button" className="btn btn--primary btn--sm dash-cal__add" onClick={(e) => openAdd(e.currentTarget)}>
          <Icon name="plus" size={16} strokeWidth={2.2} />
          {t('calendar.addEvent')}
        </button>
      </div>

      <div className="dash-cal">
        <div className="dash-cal__filters" role="group" aria-label={t('calendar.filterAria')}>
          {FILTERS.map((option) => (
            <button
              key={option.key}
              type="button"
              className={`dash-cal__filter${filter === option.key ? ' is-active' : ''}`}
              aria-pressed={filter === option.key}
              onClick={() => setFilter(option.key)}
            >
              {option.key === 'official' && <Icon name="lock" size={12} strokeWidth={2.2} />}
              {t(option.label)}
            </button>
          ))}
        </div>

        <div className="dash-cal__nav">
          <button type="button" className="dash-icon-btn dash-cal__step dash-cal__step--prev" aria-label={t('calendar.prevMonth')} onClick={() => goMonth(-1)}>
            <Icon name="chevronForward" size={18} strokeWidth={2} />
          </button>
          <h3 id="calendar-month" className="dash-cal__month" aria-live="polite">
            {text.monthLabel(view)}
          </h3>
          <button type="button" className="dash-icon-btn dash-cal__step" aria-label={t('calendar.nextMonth')} onClick={() => goMonth(1)}>
            <Icon name="chevronForward" size={18} strokeWidth={2} />
          </button>
          <button
            type="button"
            className="dash-cal__today"
            onClick={() => {
              setSelected(today);
              focusAfter(() => document.querySelector(`#calendar [data-date="${today}"]`));
            }}
          >
            {t('calendar.today')}
          </button>
        </div>

        <MonthGrid view={view} selected={selected} today={today} byDate={byDate} onSelect={setSelected} labelledBy="calendar-month" />

        <ul className="dash-cal__legend" aria-label={t('calendar.title')}>
          <li>
            <span className="dash-cal__dot dash-cal__dot--later" aria-hidden="true" />
            {t('calendar.legendOfficial')}
          </li>
          <li>
            <span className="dash-cal__dot dash-cal__dot--urgent" aria-hidden="true" />
            {t('calendar.legendUrgent')}
          </li>
          <li>
            <span className="dash-cal__dot dash-cal__dot--mine" aria-hidden="true" />
            {t('calendar.legendMine')}
          </li>
        </ul>

        <div className="dash-cal__day-panel" aria-live="polite">
          <div className="dash-cal__day-head">
            <h3 className="dash-cal__day-title">
              {selected === today && <span className="dash-cal__today-tag">{t('calendar.isToday')}</span>}
              {text.weekdayOf(selected)} <bdi dir="ltr">{text.shortDate(selected)}</bdi>
            </h3>
            <button
              type="button"
              className="dash-icon-btn dash-cal__add-day"
              aria-label={`${t('calendar.addOnDay')} — ${text.longDate(selected)}`}
              title={t('calendar.addOnDay')}
              onClick={(e) => openAdd(e.currentTarget, selected)}
            >
              <Icon name="plus" size={16} strokeWidth={2.2} />
            </button>
          </div>

          {isEmpty ? (
            <div className="dash-cal__empty">
              <strong>{t('calendar.emptyTitle')}</strong>
              <span>{t('calendar.emptyBody')}</span>
            </div>
          ) : dayItems.length ? (
            <CalendarItemList items={dayItems} onOpen={openItem} />
          ) : (
            <>
              <p className="dash-cal__empty-day">{t(filter === 'all' ? 'calendar.emptyDay' : 'calendar.emptyDayFiltered')}</p>
              <h4 className="dash-cal__upcoming-title">{t('calendar.comingUp')}</h4>
              {upcoming.length ? (
                <CalendarItemList items={upcoming} onOpen={openItem} showDate />
              ) : (
                <p className="dash-cal__empty-day">{t('calendar.nothingAhead')}</p>
              )}
            </>
          )}
        </div>
      </div>

      <p className="dash-panel__note">{t('calendar.note')}</p>

      {dialogItem && (
        <CalendarItemDialog
          item={dialogItem}
          onClose={closeDialog}
          onEdit={(item) => setDialog({ type: 'form', eventId: item.record.id })}
          onDelete={(item) => setDialog({ type: 'delete', eventId: item.record.id })}
          onShowLicense={showLicense}
        />
      )}
      {dialog?.type === 'form' && (
        <EventFormDialog key={dialog.eventId ?? 'new'} event={dialogEvent} defaultDate={dialog.date ?? selected} onSave={saveEvent} onClose={closeDialog} />
      )}
      {dialog?.type === 'delete' && dialogEvent && <DeleteEventDialog event={dialogEvent} onConfirm={deleteEvent} onClose={closeDialog} />}
    </section>
  );
}
