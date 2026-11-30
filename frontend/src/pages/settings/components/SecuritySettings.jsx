import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '../../../components/ui/Icon';
import { checkPasswordRules } from '../../auth/authValidation';
import { changePassword } from '../../../services/accountService';
import { isNotConnected } from '../../../services/authService';
import { validatePasswordChange } from '../settingsValidation';
import FieldError from './FieldError';
import FormNotice from './FormNotice';

const FIELDS = [
  { name: 'currentPassword', autoComplete: 'current-password' },
  { name: 'newPassword', autoComplete: 'new-password', showRules: true },
  { name: 'confirmPassword', autoComplete: 'new-password' },
];
const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

/* Change password. Passwords are only kept in component state while
   typing — never stored anywhere — and nothing claims they changed. */
export default function SecuritySettings() {
  const { t } = useTranslation('settings');
  const [values, setValues] = useState(EMPTY);
  const [shown, setShown] = useState({});
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(null);

  const rules = checkPasswordRules(values.newPassword);

  const update = (field, value) => {
    const next = { ...values, [field]: value };
    setValues(next);
    setNotice(null);
    if (submitted) setErrors(validatePasswordChange(next));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    const found = validatePasswordChange(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      document.getElementById(`settings-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    setPending(true);
    try {
      await changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword });
      // real success is only possible once Django is connected
      setValues(EMPTY);
      setSubmitted(false);
    } catch (error) {
      setNotice(isNotConnected(error) ? 'notConnected' : 'failed');
    } finally {
      setPending(false);
    }
  };

  return (
    <form className="settings-form" onSubmit={handleSubmit} noValidate>
      {FIELDS.map((field) => {
        const id = `settings-${field.name}`;
        const isShown = !!shown[field.name];
        const describedBy = [field.showRules ? 'settings-password-rules' : null, errors[field.name] ? `${id}-error` : null]
          .filter(Boolean)
          .join(' ');
        return (
          <div className="settings-field" key={field.name}>
            <label htmlFor={id}>{t(`security.${field.name}`)}</label>
            <div className={`settings-field__control settings-field__control--password${errors[field.name] ? ' is-error' : ''}`}>
              <input
                id={id}
                type={isShown ? 'text' : 'password'}
                autoComplete={field.autoComplete}
                value={values[field.name]}
                onChange={(e) => update(field.name, e.target.value)}
                aria-invalid={!!errors[field.name]}
                aria-describedby={describedBy || undefined}
              />
              <button
                type="button"
                className="settings-eye"
                onClick={() => setShown((s) => ({ ...s, [field.name]: !isShown }))}
                aria-label={isShown ? t('security.hide') : t('security.show')}
                aria-pressed={isShown}
                aria-controls={id}
              >
                <Icon name={isShown ? 'eyeOff' : 'eye'} size={20} />
              </button>
            </div>

            {field.showRules && (
              <ul id="settings-password-rules" className="settings-rules" aria-label={t('security.rulesAria')}>
                {rules.map((rule) => {
                  const state = rule.met ? 'met' : submitted ? 'failed' : 'idle';
                  return (
                    <li key={rule.id} className={`settings-rules__item is-${state}`}>
                      <span className="settings-rules__dot" aria-hidden="true">
                        <Icon name="check" size={12} strokeWidth={3} />
                      </span>
                      {t(`security.rules.${rule.id}`)}
                      <span className="sr-only">
                        {rule.met ? t('security.ruleMet') : t('security.ruleNotMet')}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            <FieldError id={`${id}-error`}>{errors[field.name] && t(`errors.${errors[field.name]}`)}</FieldError>
          </div>
        );
      })}

      {notice && (
        <FormNotice tone={notice === 'failed' ? 'error' : 'info'}>
          {notice === 'failed' ? t('notices.failed') : t('notices.passwordNotConnected')}
        </FormNotice>
      )}

      <div className="settings-actions">
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {pending ? t('actions.saving') : t('security.submit')}
        </button>
      </div>
    </form>
  );
}
