import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { normalizeSaudiMobile } from '../../auth/authValidation';
import { updateProfile, requestPhoneChange } from '../../../services/accountService';
import { isNotConnected } from '../../../services/authService';
import { validateProfile } from '../settingsValidation';
import FieldError from './FieldError';
import FormNotice from './FormNotice';

/* Full name, email and mobile number.
   Name/email → updateProfile(). A NEW mobile number → requestPhoneChange(),
   which will start OTP verification of the new number once Django exists.
   Nothing is reported as saved unless the backend says so. */
export default function PersonalInformation({ account }) {
  const { t } = useTranslation('settings');
  const original = { fullName: account.fullName, email: account.email, phone: account.phone };

  const [values, setValues] = useState(original);
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(null); // 'notConnected' | 'failed' | null

  const profileChanged = values.fullName !== original.fullName || values.email !== original.email;
  const phoneChanged = values.phone !== original.phone;
  const pristine = !profileChanged && !phoneChanged;

  const update = (field, value) => {
    const next = { ...values, [field]: value };
    setValues(next);
    setNotice(null);
    if (submitted) setErrors(validateProfile(next)); // live feedback after the first attempt
  };

  const reset = () => {
    setValues(original);
    setErrors({});
    setSubmitted(false);
    setNotice(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    const found = validateProfile(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      document.getElementById(`settings-${Object.keys(found)[0]}`)?.focus();
      return;
    }

    setPending(true);
    const requests = [];
    if (profileChanged) requests.push(updateProfile({ fullName: values.fullName.trim(), email: values.email.trim() }));
    if (phoneChanged) requests.push(requestPhoneChange({ phone: values.phone }));
    const results = await Promise.allSettled(requests);
    setPending(false);

    const failures = results.filter((r) => r.status === 'rejected').map((r) => r.reason);
    if (failures.length === 0) {
      // Real success can only happen once Django is connected; at that point
      // a phone change continues with OTP verification (not built yet).
      return;
    }
    setNotice(failures.every(isNotConnected) ? 'notConnected' : 'failed');
  };

  const fieldClass = (name) => `settings-field__control${errors[name] ? ' is-error' : ''}`;
  const describedBy = (name, extra) => [errors[name] ? `settings-${name}-error` : null, extra].filter(Boolean).join(' ') || undefined;

  return (
    <form className="settings-form" onSubmit={handleSubmit} noValidate>
      <div className="settings-field">
        <label htmlFor="settings-fullName">{t('personal.fullName')}</label>
        <div className={fieldClass('fullName')}>
          <input
            id="settings-fullName"
            type="text"
            autoComplete="name"
            value={values.fullName}
            onChange={(e) => update('fullName', e.target.value)}
            aria-invalid={!!errors.fullName}
            aria-describedby={describedBy('fullName')}
          />
        </div>
        <FieldError id="settings-fullName-error">{errors.fullName && t(`errors.${errors.fullName}`)}</FieldError>
      </div>

      <div className="settings-field">
        <label htmlFor="settings-email">{t('personal.email')}</label>
        <div className={fieldClass('email')}>
          <input
            id="settings-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            dir="ltr"
            className="settings-input--ltr"
            value={values.email}
            onChange={(e) => update('email', e.target.value)}
            aria-invalid={!!errors.email}
            aria-describedby={describedBy('email')}
          />
        </div>
        <FieldError id="settings-email-error">{errors.email && t(`errors.${errors.email}`)}</FieldError>
      </div>

      <div className="settings-field">
        <label htmlFor="settings-phone">{t('personal.phone')}</label>
        <div className={`${fieldClass('phone')} settings-field__control--phone`} dir="ltr">
          <span className="settings-field__prefix">+966</span>
          <input
            id="settings-phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            value={values.phone}
            onChange={(e) => update('phone', normalizeSaudiMobile(e.target.value))}
            aria-invalid={!!errors.phone}
            aria-describedby={describedBy('phone', 'settings-phone-hint')}
          />
        </div>
        <FieldError id="settings-phone-error">{errors.phone && t(`errors.${errors.phone}`)}</FieldError>
        {!errors.phone && (
          <span id="settings-phone-hint" className="settings-field__hint">
            {phoneChanged ? t('personal.phoneChangeHint') : t('personal.phoneHint')}
          </span>
        )}
      </div>

      {notice && (
        <FormNotice tone={notice === 'failed' ? 'error' : 'info'}>
          {notice === 'failed' ? t('notices.failed') : t('notices.saveNotConnected')}
        </FormNotice>
      )}

      <div className="settings-actions">
        <button type="submit" className="btn btn--primary" disabled={pristine || pending}>
          {pending ? t('actions.saving') : t('actions.save')}
        </button>
        <button type="button" className="btn btn--secondary" onClick={reset} disabled={pristine || pending}>
          {t('actions.cancel')}
        </button>
      </div>
    </form>
  );
}
