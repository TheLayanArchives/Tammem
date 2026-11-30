import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import FormField from '../../components/auth/FormField';
import PasswordField from '../../components/auth/PasswordField';
import AuthAlert from '../../components/auth/AuthAlert';
import AuthBrandPanel from '../../components/auth/AuthBrandPanel';
import Spinner from '../../components/auth/Spinner';
import { validateLogin } from './authValidation';
import { login, isNotConnected } from '../../services/authService';
import './AuthPages.css';

// which input to focus for each field when the form has errors
const FIELD_IDS = { email: 'login-email', password: 'login-password' };

export default function LoginPage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();

  const [values, setValues] = useState({ email: '', password: '', remember: false });
  const [submitted, setSubmitted] = useState(false); // show errors only after the first submit
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState(null); // null | 'notConnected' | 'serverError'

  // errors are re-checked on every keystroke once the user has tried to submit
  const errors = submitted ? validateLogin(values) : {};
  const errorText = (field) => (errors[field] ? t(`errors.${errors[field]}`) : undefined);

  function update(field) {
    return (event) => {
      const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
      setValues((prev) => ({ ...prev, [field]: value }));
      setResult(null);
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitted(true);
    setResult(null);

    const found = validateLogin(values);
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) {
      document.getElementById(FIELD_IDS[firstInvalid])?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ email: values.email.trim(), password: values.password, remember: values.remember });
      navigate('/home', { replace: true });
    } catch (error) {
      setResult(isNotConnected(error) ? 'notConnected' : 'serverError');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <section className="auth-page__form" aria-labelledby="login-title">
        <div className="auth-card">
          <div className="auth-card__head">
            <h1 id="login-title" className="auth-card__title">{t('login.title')}</h1>
            <p className="auth-card__subtitle">{t('login.subtitle')}</p>
          </div>

          {result === 'notConnected' && (
            <AuthAlert tone="info" title={t('notConnected.title')} text={t('notConnected.login')} />
          )}
          {result === 'serverError' && (
            <AuthAlert tone="error" title={t('login.errorTitle')} text={t('login.errorText')} />
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <FormField
              id={FIELD_IDS.email}
              label={t('fields.email')}
              icon="mail"
              latin
              ltr
              error={errorText('email')}
              disabled={isSubmitting}
              inputProps={{
                type: 'email',
                inputMode: 'email',
                autoComplete: 'email',
                placeholder: t('fields.emailPlaceholder'),
                value: values.email,
                onChange: update('email'),
                spellCheck: false,
              }}
            />

            <PasswordField
              id={FIELD_IDS.password}
              label={t('fields.password')}
              labelAside={
                <Link to="/forgot-password" className="auth-field__aside-link">
                  {t('login.forgot')}
                </Link>
              }
              value={values.password}
              onChange={update('password')}
              autoComplete="current-password"
              placeholder={t('fields.passwordPlaceholder')}
              error={errorText('password')}
              disabled={isSubmitting}
            />

            <label className="auth-check">
              <input type="checkbox" checked={values.remember} onChange={update('remember')} disabled={isSubmitting} />
              {t('login.remember')}
            </label>

            <button type="submit" className="btn btn--primary auth-submit" disabled={isSubmitting} aria-busy={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Spinner />
                  {t('login.submitting')}
                </>
              ) : (
                <>
                  {t('login.submit')}
                  <Icon name="arrowForward" size={20} strokeWidth={2} />
                </>
              )}
            </button>
          </form>

          <div className="auth-divider">{t('login.newHere')}</div>

          <Link to="/signup" className="btn btn--secondary auth-secondary">
            {t('login.createAccount')}
          </Link>
        </div>
      </section>

      <AuthBrandPanel label={t('login.brand.label')} title={t('login.brand.title')} text={t('login.brand.text')}>
        <div className="auth-brand__content auth-sample" aria-hidden="true">
          <div className="auth-sample__top">
            <span className="auth-sample__title">{t('login.brand.sampleTitle')}</span>
            <span className="auth-sample__count">{t('login.brand.sampleCount')}</span>
          </div>
          <div className="auth-sample__bar">
            <div className="auth-sample__fill" />
          </div>
          <div className="auth-sample__step">
            <span className="auth-sample__num">3</span>
            <div className="auth-sample__step-text">
              <span className="auth-sample__step-title">{t('login.brand.sampleStep')}</span>
              <span className="auth-sample__step-sub">{t('login.brand.sampleStepSub')}</span>
            </div>
            <span className="auth-sample__badge">{t('login.brand.sampleStatus')}</span>
          </div>
        </div>

        <ul className="auth-brand__content auth-perks">
          {t('login.brand.perks', { returnObjects: true }).map((perk) => (
            <li key={perk}>
              <Icon name="check" size={18} strokeWidth={2.2} className="auth-perks__icon" />
              {perk}
            </li>
          ))}
        </ul>
      </AuthBrandPanel>
    </div>
  );
}
