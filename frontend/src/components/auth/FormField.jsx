import Icon from '../ui/Icon';

/* One labelled input with an icon, an inline error and an optional hint.

   <FormField
     id="login-email" label="..." icon="mail" error={t(...)} hint="..."
     labelAside={<a>…</a>}      // e.g. "Forgot password?" next to the label
     prefix={<span>+966</span>} // e.g. country code (replaces the icon)
     endSlot={<button/>}        // e.g. the show/hide password button
     inputProps={{ type, value, onChange, autoComplete, … }}
     latin ltr                  // typing in Latin script / left-to-right
   />

   Accessibility: the <label> is linked by id, aria-invalid marks errors,
   and aria-describedby points screen readers at the error (or the hint). */
export default function FormField({
  id,
  label,
  icon,
  error,
  hint,
  labelAside,
  prefix,
  endSlot,
  latin = false,
  ltr = false,
  disabled = false,
  controlDir,
  describedBy,
  inputProps,
}) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedIds = [error ? errorId : hint ? hintId : null, describedBy].filter(Boolean).join(' ') || undefined;

  const controlClasses = ['auth-field__control'];
  if (error) controlClasses.push('auth-field__control--error');
  if (disabled) controlClasses.push('auth-field__control--disabled');
  if (endSlot) controlClasses.push('auth-field__control--with-button');

  const inputClasses = ['auth-field__input'];
  if (latin) inputClasses.push('auth-field__input--latin');
  if (ltr) inputClasses.push('auth-field__input--ltr');
  if (inputProps?.className) inputClasses.push(inputProps.className);

  return (
    <div className="auth-field">
      <div className="auth-field__label-row">
        <label htmlFor={id} className="auth-field__label">{label}</label>
        {labelAside}
      </div>

      <div className={controlClasses.join(' ')} dir={controlDir}>
        {prefix ?? (icon && <Icon name={icon} size={20} className="auth-field__icon" />)}
        <input
          {...inputProps}
          id={id}
          className={inputClasses.join(' ')}
          disabled={disabled}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={describedIds}
        />
        {endSlot}
      </div>

      {error ? (
        <span id={errorId} className="auth-field__error">
          <Icon name="alertCircle" size={16} strokeWidth={2} />
          {error}
        </span>
      ) : (
        hint && <span id={hintId} className="auth-field__hint">{hint}</span>
      )}
    </div>
  );
}
