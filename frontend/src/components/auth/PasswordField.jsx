import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '../ui/Icon';
import FormField from './FormField';

/* Password input with a show/hide button. Everything else is passed to FormField.
   <PasswordField id="..." label="..." value={..} onChange={..} autoComplete="current-password" /> */
export default function PasswordField({ id, value, onChange, autoComplete, placeholder, inputRef, ...fieldProps }) {
  const { t } = useTranslation('auth');
  const [visible, setVisible] = useState(false);

  return (
    <FormField
      {...fieldProps}
      id={id}
      icon="lock"
      latin
      inputProps={{
        ref: inputRef,
        type: visible ? 'text' : 'password',
        value,
        onChange,
        autoComplete,
        placeholder,
        spellCheck: false,
      }}
      endSlot={
        <button
          type="button"
          className="auth-eye"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t('fields.hidePassword') : t('fields.showPassword')}
          aria-pressed={visible}
          aria-controls={id}
          disabled={fieldProps.disabled}
        >
          <Icon name={visible ? 'eyeOff' : 'eye'} size={20} />
        </button>
      }
    />
  );
}
