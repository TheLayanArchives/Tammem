/* Client-side checks for Account Settings. They only help users fix
   typos — Django must validate everything again.
   Returns error KEYS; the text lives in settings.json → "errors". */
import { checkPasswordRules } from '../auth/authValidation';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SAUDI_MOBILE_PATTERN = /^5\d{8}$/; // same rule as Sign Up

export function validateProfile({ fullName, email, phone }) {
  const errors = {};
  const name = fullName.trim();
  if (!name) errors.fullName = 'nameRequired';
  else if (name.length < 3 || !name.includes(' ')) errors.fullName = 'nameFull';

  const mail = email.trim();
  if (!mail) errors.email = 'emailRequired';
  else if (!EMAIL_PATTERN.test(mail)) errors.email = 'emailInvalid';

  if (!phone) errors.phone = 'phoneRequired';
  else if (!SAUDI_MOBILE_PATTERN.test(phone)) errors.phone = 'phoneInvalid';
  return errors;
}

export function validatePasswordChange({ currentPassword, newPassword, confirmPassword }) {
  const errors = {};
  if (!currentPassword) errors.currentPassword = 'currentRequired';

  if (!newPassword) errors.newPassword = 'newRequired';
  else if (!checkPasswordRules(newPassword).every((rule) => rule.met)) errors.newPassword = 'newRules';
  else if (newPassword === currentPassword) errors.newPassword = 'newSame';

  if (!confirmPassword) errors.confirmPassword = 'confirmRequired';
  else if (confirmPassword !== newPassword) errors.confirmPassword = 'confirmMismatch';
  return errors;
}
