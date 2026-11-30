import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation, Trans } from 'react-i18next';
import Icon from '../../components/ui/Icon';
import FormField from '../../components/auth/FormField';
import PasswordField from '../../components/auth/PasswordField';
import AuthAlert from '../../components/auth/AuthAlert';
import AuthBrandPanel from '../../components/auth/AuthBrandPanel';
import PhoneVerificationModal from '../../components/auth/PhoneVerificationModal';
import Spinner from '../../components/auth/Spinner';
import { checkPasswordRules, normalizeSaudiMobile, validateSignUp } from './authValidation';
import {
  AUTH_API_CONNECTED,
  isNotConnected,
  register,
  resendPhoneCode,
  verifyPhoneCode,
} from '../../services/authService';
import './AuthPages.css';

const FIELD_IDS = {
  fullName: 'signup-name',
  email: 'signup-email',
  phone: 'signup-phone',
  password: 'signup-password',
  acceptedTerms: 'signup-terms',
};

const EMPTY_FORM = { fullName: '', email: '', phone: '', password: '', acceptedTerms: false };

export default function SignUpPage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();

  const [values, setValues] = useState(EMPTY_FORM);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState(null); // null | 'notConnected' | 'serverError'
  const [showVerification, setShowVerification] = useState(false);
  const [verificationMode, setVerificationMode] = useState(null);

  const phoneInputRef = useRef(null);
  const focusPhoneAfterClose = useRef(false);

  const errors = submitted ? validateSignUp(values) : {};
  const errorText = (field) => (errors[field] ? t(`errors.${errors[field]}`) : undefined);
  const passwordRules = checkPasswordRules(values.password);

  // "Edit number" in the dialog → close it, then put the cursor in the phone field
  useEffect(() => {
    if (!showVerification && focusPhoneAfterClose.current) {
      focusPhoneAfterClose.current = false;
      phoneInputRef.current?.focus();
    }
  }, [showVerification]);

  function update(field) {
    return (event) => {
      let value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
      if (field === 'phone') value = normalizeSaudiMobile(value);
      setValues((prev) => ({ ...prev, [field]: value }));
      setResult(null);
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitted(true);
    setResult(null);

    const found = validateSignUp(values);
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) {
      document.getElementById(FIELD_IDS[firstInvalid])?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await register({
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        phone: values.phone,
        password: values.password,
        acceptedTerms: values.acceptedTerms,
      });
      // Approved flow: once the account is created, verify the phone number.
      setVerificationMode(result.delivery_mode);
      setShowVerification(true);
    } catch (error) {
      setResult(isNotConnected(error) ? 'notConnected' : 'serverError');
    } finally {
      setIsSubmitting(false);
    }
  }

  function ruleClass(rule) {
    if (rule.met) return 'is-met';
    return submitted && errors.password ? 'is-failed' : '';
  }

  return (
    <div className="auth-page auth-page--signup">
      <section className="auth-page__form" aria-labelledby="signup-title">
        <div className="auth-card">
          <div className="auth-card__head">
            <h1 id="signup-title" className="auth-card__title">{t('signup.title')}</h1>
            <p className="auth-card__subtitle">{t('signup.subtitle')}</p>
          </div>

          {result === 'notConnected' && (
            <AuthAlert
              tone="info"
              title={t('notConnected.title')}
              text={t('notConnected.signup')}
              action={
                // Development aid only: lets us review the verification step's UI.
                // It does not create an account and no SMS is sent.
                !AUTH_API_CONNECTED && (
                  <button type="button" className="auth-alert__action" onClick={() => setShowVerification(true)}>
                    {t('notConnected.previewOtp')}
                  </button>
                )
              }
            />
          )}
          {result === 'serverError' && (
            <AuthAlert tone="error" title={t('signup.errorTitle')} text={t('signup.errorText')} />
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <FormField
              id={FIELD_IDS.fullName}
              label={t('fields.fullName')}
              icon="user"
              error={errorText('fullName')}
              disabled={isSubmitting}
              inputProps={{
                type: 'text',
                autoComplete: 'name',
                placeholder: t('fields.fullNamePlaceholder'),
                value: values.fullName,
                onChange: update('fullName'),
              }}
            />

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

            <FormField
              id={FIELD_IDS.phone}
              label={t('fields.phone')}
              controlDir="ltr"
              latin
              error={errorText('phone')}
              hint={t('fields.phoneHint')}
              disabled={isSubmitting}
              prefix={
                <span className="auth-field__prefix">
                  <Icon name="smartphone" size={18} />
                  +966
                </span>
              }
              inputProps={{
                ref: phoneInputRef,
                type: 'tel',
                inputMode: 'numeric',
                autoComplete: 'tel-national',
                // no maxLength: pasted numbers like "+966 5…" are cleaned by normalizeSaudiMobile
                placeholder: '5X XXX XXXX',
                value: values.phone,
                onChange: update('phone'),
                className: 'auth-field__input--phone',
              }}
            />

            <div>
              <PasswordField
                id={FIELD_IDS.password}
                label={t('fields.password')}
                value={values.password}
                onChange={update('password')}
                autoComplete="new-password"
                placeholder={t('fields.newPasswordPlaceholder')}
                error={errorText('password')}
                describedBy="signup-password-rules"
                disabled={isSubmitting}
              />
              <ul id="signup-password-rules" className="auth-rules" aria-label={t('passwordRules.label')}>
                {passwordRules.map((rule) => (
                  <li key={rule.id} className={ruleClass(rule)}>
                    <span className="auth-rules__dot" aria-hidden="true">
                      <Icon name="check" size={12} strokeWidth={3} />
                    </span>
                    {t(`passwordRules.${rule.id}`)}
                    <span className="sr-only">{rule.met ? t('passwordRules.met') : t('passwordRules.notMet')}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="auth-field">
              <label className="auth-check auth-check--top">
                <input
                  id={FIELD_IDS.acceptedTerms}
                  type="checkbox"
                  checked={values.acceptedTerms}
                  onChange={update('acceptedTerms')}
                  disabled={isSubmitting}
                  aria-invalid={errors.acceptedTerms ? 'true' : 'false'}
                  aria-describedby={errors.acceptedTerms ? 'signup-terms-error' : undefined}
                />
                <span>
                  {/* <Trans> lets the translation contain links: <terms>…</terms> */}
                  <Trans
                    t={t}
                    i18nKey="signup.terms"
                    components={{
                      terms: (<Link to="/terms" target="_blank" rel="noopener noreferrer" /> ),
                      privacy: (<Link to="/privacy" target="_blank" rel="noopener noreferrer" />),
                    }}
                  />
                </span>
              </label>
              {errors.acceptedTerms && (
                <span id="signup-terms-error" className="auth-field__error">
                  <Icon name="alertCircle" size={16} strokeWidth={2} />
                  {errorText('acceptedTerms')}
                </span>
              )}
            </div>

            <button type="submit" className="btn btn--primary auth-submit" disabled={isSubmitting} aria-busy={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Spinner />
                  {t('signup.submitting')}
                </>
              ) : (
                <>
                  {t('signup.submit')}
                  <Icon name="arrowForward" size={20} strokeWidth={2} />
                </>
              )}
            </button>
          </form>

          <p className="auth-switch">
            {t('signup.haveAccount')} <Link to="/login">{t('signup.login')}</Link>
          </p>
        </div>
      </section>

      <AuthBrandPanel label={t('signup.brand.label')} title={t('signup.brand.title')} text={t('signup.brand.text')}>
        <ol className="auth-brand__content auth-next">
          {t('signup.brand.steps', { returnObjects: true }).map((step, index) => (
            <li key={step.title} className={index === 0 ? 'is-current' : ''}>
              <span className="auth-next__num" aria-hidden="true">{index + 1}</span>
              <div className="auth-next__text">
                <span className="auth-next__title">{step.title}</span>
                <span className="auth-next__sub">{step.text}</span>
              </div>
            </li>
          ))}
        </ol>

        <p className="auth-brand__content auth-privacy">
          <Icon name="shield" size={18} className="auth-perks__icon" />
          {t('signup.brand.privacy')}
        </p>
      </AuthBrandPanel>

      {showVerification && (
        <PhoneVerificationModal
          phone={values.phone}
          backendConnected={AUTH_API_CONNECTED}
          deliveryMode={verificationMode}
          isNotConnected={isNotConnected}
          onClose={() => setShowVerification(false)}
          onEditPhone={() => {
            focusPhoneAfterClose.current = true;
            setShowVerification(false);
          }}
          onVerify={async (code) => {
            await verifyPhoneCode({ phone: values.phone, code });
            navigate('/home', { replace: true });
          }}
          onResend={() => resendPhoneCode({ phone: values.phone })}
        />
      )}
    </div>
  );
}
