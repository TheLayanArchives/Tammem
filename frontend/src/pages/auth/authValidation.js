/* ---------------------------------------------------------
   Client-side validation for the Login and Sign Up forms.

   These rules only help users fix typos before submitting.
   They are NOT security: Django must validate everything again.

   Each function returns an object of error KEYS, e.g.
   { email: 'emailInvalid' }. The page turns a key into text
   with t('errors.emailInvalid'), so the wording lives in auth.json.
   --------------------------------------------------------- */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Saudi mobile, as in the approved design: 9 digits starting with 5 (after +966)
const SAUDI_MOBILE_PATTERN = /^5\d{8}$/;

// Password requirements shown live under the Sign Up password field.
// To change a rule, edit it here and its label in auth.json → "passwordRules".
export const PASSWORD_RULES = [
  { id: 'length', test: (value) => value.length >= 12 },
  { id: 'letter', test: (value) => /[A-Za-z]/.test(value) },
  { id: 'digit', test: (value) => /\d/.test(value) },
];

export function checkPasswordRules(password = '') {
  return PASSWORD_RULES.map((rule) => ({ id: rule.id, met: rule.test(password) }));
}

/** Cleans what the user typed or pasted into the 9-digit local number:
    "05 1234 5678" / "+966 512345678" / "512345678" → "512345678" */
export function normalizeSaudiMobile(value = '') {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('966') && digits.length > 9) digits = digits.slice(3); // pasted with country code
  return digits.replace(/^0+/, '').slice(0, 9);
}

function validateEmail(email) {
  const value = email.trim();
  if (!value) return 'emailRequired';
  if (!EMAIL_PATTERN.test(value)) return 'emailInvalid';
  return null;
}

export function validateLogin({ email, password }) {
  const errors = {};
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  if (!password) errors.password = 'passwordRequired';
  return errors;
}

export function validateSignUp({ fullName, email, phone, password, acceptedTerms }) {
  const errors = {};

  const name = fullName.trim();
  if (!name) errors.fullName = 'nameRequired';
  else if (name.length < 3 || !name.includes(' ')) errors.fullName = 'nameFull';

  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;

  if (!phone) errors.phone = 'phoneRequired';
  else if (!SAUDI_MOBILE_PATTERN.test(phone)) errors.phone = 'phoneInvalid';

  if (!password) errors.password = 'passwordCreate';
  else if (!checkPasswordRules(password).every((rule) => rule.met)) errors.password = 'passwordRules';

  if (!acceptedTerms) errors.acceptedTerms = 'termsRequired';

  return errors;
}

/** "512345678" → "+966 5•• ••• 678" (for the verification dialog) */
export function maskSaudiMobile(phone = '') {
  if (phone.length < 9) return `+966 ${phone}`;
  return `+966 ${phone[0]}•• ••• ${phone.slice(6)}`;
}
