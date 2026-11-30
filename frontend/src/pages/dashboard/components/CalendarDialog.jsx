import { useEffect, useRef } from 'react';
import Icon from '../../../components/ui/Icon';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]';

/* Frame shared by the calendar dialogs (same look as the expiry dialog).
   - focus moves inside on open (`initialFocusRef`, else the first control)
   - Tab / Shift+Tab stay inside; Escape and the backdrop close it
   - `role="alertdialog"` for confirmations */
export default function CalendarDialog({ id, title, closeLabel, onClose, initialFocusRef, role = 'dialog', describedBy, className = '', children }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const target = initialFocusRef?.current ?? dialogRef.current?.querySelector(FOCUSABLE);
    target?.focus();
  }, [initialFocusRef]); // a ref object never changes: runs once, when the dialog opens

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll(FOCUSABLE)];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="dash-dialog__backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        className={`dash-dialog ${className}`}
        role={role}
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={describedBy}
      >
        <div className="dash-dialog__head">
          <h2 id={`${id}-title`}>
            <bdi>{title}</bdi>
          </h2>
          <button type="button" className="dash-icon-btn dash-dialog__close" aria-label={closeLabel} onClick={onClose}>
            <Icon name="close" size={18} strokeWidth={2} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
