import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { addDaysIso, buildMonthGrid, dayTone, shiftMonthIso, weekEndIso, weekStartIso } from '../calendarLogic';
import useCalendarText from './useCalendarText';

/* The monthly grid (Sunday first). One day can be tabbed to (the selected
   one); inside the grid:
     ← / →        previous / next day (reversed in Arabic, which reads right to left)
     ↑ / ↓        same day last / next week
     Home / End   start / end of the week
     PageUp/Down  same day previous / next month
     Enter/Space  shows the day's items (moving with the arrows also does)
   `byDate` = items already filtered and grouped by date. */
export default function MonthGrid({ view, selected, today, byDate, onSelect, labelledBy }) {
  const { t, i18n } = useTranslation('dashboard');
  const text = useCalendarText();
  const weekdays = t('calendar.weekdays', { returnObjects: true });
  const weekdaysLong = t('calendar.weekdaysLong', { returnObjects: true });
  const weeks = buildMonthGrid(view);
  const gridRef = useRef(null);
  const moveFocus = useRef(false);
  const rtl = i18n.dir() === 'rtl';

  // after a key press, focus follows the newly selected day (it may be in another month)
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current?.querySelector(`[data-date="${selected}"]`)?.focus();
  }, [selected, view]);

  const onKeyDown = (event) => {
    const steps = {
      ArrowRight: () => addDaysIso(selected, rtl ? -1 : 1),
      ArrowLeft: () => addDaysIso(selected, rtl ? 1 : -1),
      ArrowDown: () => addDaysIso(selected, 7),
      ArrowUp: () => addDaysIso(selected, -7),
      Home: () => weekStartIso(selected),
      End: () => weekEndIso(selected),
      PageDown: () => shiftMonthIso(selected, 1),
      PageUp: () => shiftMonthIso(selected, -1),
    };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    moveFocus.current = true;
    onSelect(step());
  };

  return (
    <table ref={gridRef} className="dash-cal__grid" role="grid" aria-labelledby={labelledBy} onKeyDown={onKeyDown}>
      <thead>
        <tr>
          {weekdays.map((name, index) => (
            <th key={name} scope="col" abbr={weekdaysLong[index]}>
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => (
          <tr key={week[0].iso}>
            {week.map((day) => {
              const items = byDate[day.iso] ?? [];
              const tone = dayTone(items);
              const hasMine = items.some((item) => !item.official);
              const officialCount = items.filter((item) => item.official).length;
              const isToday = day.iso === today;
              const isSelected = day.iso === selected;
              const classes = [
                'dash-cal__day',
                !day.inMonth && 'is-outside',
                isToday && 'is-today',
                isSelected && 'is-selected',
                tone && `has-tone dash-cal__day--${tone}`,
              ]
                .filter(Boolean)
                .join(' ');
              const label = [
                `${text.weekdayOf(day.iso)} ${text.longDate(day.iso)}`,
                isToday && t('calendar.todayMark'),
                t('calendar.dayItems', { count: items.length }),
              ]
                .filter(Boolean)
                .join(rtl ? '، ' : ', ');
              return (
                <td key={day.iso} role="gridcell" aria-selected={isSelected}>
                  <button
                    type="button"
                    className={classes}
                    data-date={day.iso}
                    tabIndex={isSelected ? 0 : -1}
                    aria-label={label}
                    aria-current={isToday ? 'date' : undefined}
                    onClick={() => onSelect(day.iso)}
                  >
                    <span className="dash-cal__num">{day.day}</span>
                    {items.length > 0 && (
                      <span className="dash-cal__marks" aria-hidden="true">
                        {officialCount > 0 && <span className={`dash-cal__dot dash-cal__dot--${tone}`} />}
                        {officialCount > 1 && <span className={`dash-cal__dot dash-cal__dot--${tone}`} />}
                        {hasMine && <span className="dash-cal__dot dash-cal__dot--mine" />}
                      </span>
                    )}
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
