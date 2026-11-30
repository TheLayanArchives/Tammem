import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../ui/Icon';
import Spinner from './Spinner';
import { maskSaudiMobile } from '../../pages/auth/authValidation';
import './PhoneVerificationModal.css';

const CODE_LENGTH = 6;
const EMPTY_CODE = Array(CODE_LENGTH).fill('');

/* ---------------------------------------------------------
   Phone verification dialog (6-digit SMS code).

   Render it only while it should be open:
     {showOtp && <PhoneVerificationModal phone="512345678" … />}

   Props
   - phone          9-digit Saudi mobile, e.g. "512345678" (shown masked)
   - onClose()      close button / Escape
   - onEditPhone()  "Edit number" link
   - onVerify(code) must return a Promise. Resolve = verified (the parent
                    decides what happens next); reject = show an error.
   - onResend()     must return a Promise. Resolve = a new code was sent.
   - isNotConnected(error) tells "backend not connected yet" errors apart
   - backendConnected  false → shows the "SMS not connected yet" notice
   - resendSeconds  countdown length (UI only)

   This component never decides whether a code is correct.
   --------------------------------------------------------- */
export default function PhoneVerificationModal({
  phone,
  onClose,
  onEditPhone,
  onVerify,
  onResend,
  isNotConnected = () => false,
  backendConnected = false,
  deliveryMode = null,
  resendSeconds = 45,
}) {
  const { t } = useTranslation('auth');
  const [digits, setDigits] = useState(EMPTY_CODE);
  const [isVerifying, setIsVerifying] = useState(false);
  const [message, setMessage] = useState(null); // { tone: 'error' | 'info', key }
  const [secondsLeft, setSecondsLeft] = useState(resendSeconds);

  const inputsRef = useRef([]);
  const dialogRef = useRef(null);
  const code = digits.join('');
  const developmentMode = deliveryMode === 'development_console';

  /* ----- open / close behaviour ----- */
  useEffect(() => {
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // stop the page behind from scrolling
    inputsRef.current[0]?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.(); // give focus back to the button that opened the dialog
    };
  }, []);

  /* ----- resend countdown (visual only — it does not mean an SMS was sent) ----- */
  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  function focusCell(index) {
    const cell = inputsRef.current[Math.max(0, Math.min(CODE_LENGTH - 1, index))];
    cell?.focus();
    cell?.select();
  }

  function fillFrom(index, text) {
    const next = [...digits];
    for (let k = 0; k < text.length && index + k < CODE_LENGTH; k += 1) next[index + k] = text[k];
    setDigits(next);
    setMessage(null);
    focusCell(Math.min(CODE_LENGTH - 1, index + text.length));
  }

  function handleChange(index, event) {
    const typed = event.target.value.replace(/\D/g, '');
    if (typed.length > 1) {
      fillFrom(index, typed); // SMS autofill can drop the whole code into one box
      return;
    }
    const next = [...digits];
    next[index] = typed;
    setDigits(next);
    setMessage(null);
    if (typed && index < CODE_LENGTH - 1) focusCell(index + 1);
  }

  function handleKeyDown(index, event) {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault();
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      focusCell(index - 1);
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      focusCell(index - 1); // the boxes are always left-to-right (digit order)
    } else if (event.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
      event.preventDefault();
      focusCell(index + 1);
    }
  }

  function handlePaste(event) {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, CODE_LENGTH);
    if (!pasted) return;
    event.preventDefault();
    setDigits(EMPTY_CODE);
    fillFrom(0, pasted);
  }

  /* keep Tab inside the dialog, close on Escape */
  function handleDialogKeyDown(event) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = dialogRef.current.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href]');
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function handleVerify(event) {
    event.preventDefault();
    if (code.length < CODE_LENGTH || isVerifying) return;
    setIsVerifying(true);
    setMessage(null);
    try {
      await onVerify(code);
    } catch (error) {
      setMessage(isNotConnected(error) ? { tone: 'info', key: 'otp.notConnectedVerify' } : { tone: 'error', key: 'otp.invalidCode' });
      if (!isNotConnected(error)) {
        setDigits(EMPTY_CODE);
        focusCell(0);
      }
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleResend() {
    setMessage(null);
    try {
      await onResend();
      setDigits(EMPTY_CODE);
      setSecondsLeft(resendSeconds); // restart only after the backend confirms a new code was sent
      setMessage({ tone: 'success', key: 'otp.resent' });
      focusCell(0);
    } catch (error) {
      setMessage(isNotConnected(error) ? { tone: 'info', key: 'otp.notConnectedResend' } : { tone: 'error', key: 'otp.resendFailed' });
    }
  }

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = String(secondsLeft % 60).padStart(2, '0');
  const hasError = message?.tone === 'error';

  return createPortal(
    <div className="otp-overlay">
      <section
        ref={dialogRef}
        className="otp-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="otp-title"
        aria-describedby="otp-desc"
        onKeyDown={handleDialogKeyDown}
      >
        <button type="button" className="otp-modal__close" onClick={onClose} aria-label={t('otp.close')}>
          <Icon name="close" size={20} strokeWidth={2} />
        </button>

        <span className="otp-modal__icon" aria-hidden="true">
          <Icon name="smartphoneCode" size={34} strokeWidth={1.7} />
        </span>

        <div className="otp-modal__head">
          <h2 id="otp-title" className="otp-modal__title">{t('otp.title')}</h2>
          <p id="otp-desc" className="otp-modal__desc">{t(developmentMode ? 'otp.developmentDescription' : 'otp.description')}</p>
          <div className="otp-modal__phone-row">
            <span dir="ltr" className="otp-modal__phone">{maskSaudiMobile(phone)}</span>
            <button type="button" className="otp-modal__edit" onClick={onEditPhone}>
              {t('otp.editPhone')}
            </button>
          </div>
        </div>

        {(!backendConnected || developmentMode) && (
          <p className="otp-modal__notice" role="note">
            <Icon name="info" size={18} strokeWidth={2} />
            {t(developmentMode ? 'otp.developmentNotice' : 'otp.notConnectedNotice')}
          </p>
        )}

        <form className="otp-modal__form" onSubmit={handleVerify} noValidate>
          <fieldset className="otp-modal__fieldset">
            <legend className="sr-only">{t('otp.codeLegend')}</legend>
            {/* digit boxes always read left-to-right, also in Arabic */}
            <div className="otp-modal__cells" dir="ltr">
              {digits.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => {
                    inputsRef.current[index] = el;
                  }}
                  className={`otp-cell${digit ? ' is-filled' : ''}${hasError ? ' is-error' : ''}`}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  maxLength={CODE_LENGTH}
                  value={digit}
                  onChange={(event) => handleChange(index, event)}
                  onKeyDown={(event) => handleKeyDown(index, event)}
                  onPaste={handlePaste}
                  onFocus={(event) => event.target.select()}
                  disabled={isVerifying}
                  aria-label={t('otp.digitLabel', { index: index + 1, total: CODE_LENGTH })}
                  aria-invalid={hasError ? 'true' : 'false'}
                  aria-describedby="otp-message"
                />
              ))}
            </div>
          </fieldset>

          <div id="otp-message" className="otp-modal__message" aria-live="polite">
            {message && (
              <span className={`otp-modal__msg otp-modal__msg--${message.tone}`}>
                <Icon name={message.tone === 'error' ? 'alertCircle' : message.tone === 'success' ? 'check' : 'info'} size={16} strokeWidth={2} />
                {t(message.key)}
              </span>
            )}
          </div>

          <button
            type="submit"
            className="btn btn--primary otp-modal__verify"
            disabled={code.length < CODE_LENGTH || isVerifying}
            aria-busy={isVerifying}
          >
            {isVerifying && <Spinner />}
            {isVerifying ? t('otp.verifying') : t('otp.verify')}
          </button>
        </form>

        <div className="otp-modal__resend">
          <span>{t('otp.noCode')}</span>
          {secondsLeft > 0 ? (
            <span className="otp-modal__wait">
              {t('otp.resendIn')}{' '}
              <span dir="ltr" className="otp-modal__timer">
                {minutes}:{seconds}
              </span>
            </span>
          ) : (
            <button type="button" className="otp-modal__resend-btn" onClick={handleResend}>
              <Icon name="refresh" size={16} strokeWidth={2} />
              {t('otp.resend')}
            </button>
          )}
        </div>
      </section>
    </div>,
    document.body,
  );
}
