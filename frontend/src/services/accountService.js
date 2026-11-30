/* ---------------------------------------------------------
   Account service — the ONLY place Account Settings talks to
   the backend about the signed-in user's account.

   Reads come from clearly-labelled SAMPLE data until Django is
   connected. Every write rejects with a "not connected" error
   (code: 'not_connected', same as authService), so the page never
   pretends that something was saved, changed or deleted.

   Logout is NOT here — it lives in authService.logout().

   When the Django endpoints exist, replace each function body
   with a real request and return its result. The components
   will not need to change.
   --------------------------------------------------------- */

export class AccountNotConnectedError extends Error {
  constructor() {
    super('The account API is not connected yet.');
    this.name = 'AccountNotConnectedError';
    this.code = 'not_connected';
  }
}

function notConnected() {
  return Promise.reject(new AccountNotConnectedError());
}

/* SAMPLE account (fictional) — shown until GET /account is connected.
   phone is the 9-digit local number; +966 is shown separately. */
const SAMPLE_ACCOUNT = {
  fullName: 'سارة العتيبي',
  email: 'sara.alotaibi@example.com',
  phone: '551234567',
  notificationsEnabled: true,
};

/** Load the signed-in user's account details. */
export function getAccount() {
  return new Promise((resolve) => {
    setTimeout(() => resolve({ ...SAMPLE_ACCOUNT }), 300);
  });
}

/** Save name and email. data: { fullName, email }
    A NEW mobile number is not saved here — see requestPhoneChange(). */
// eslint-disable-next-line no-unused-vars
export function updateProfile(data) {
  return notConnected();
}

/* ---- Changing the mobile number (future, needs OTP) ----------------
   Planned flow, reusing the OTP dialog pattern from Sign Up:
     1. requestPhoneChange({ phone })        → backend sends a code to the NEW number
     2. verifyPhoneChange({ phone, code })   → backend checks the code, then saves the number
   The number must not be treated as changed or verified before step 2 succeeds. */
// eslint-disable-next-line no-unused-vars
export function requestPhoneChange(data) {
  return notConnected();
}

// eslint-disable-next-line no-unused-vars
export function verifyPhoneChange(data) {
  return notConnected();
}

/** data: { currentPassword, newPassword } */
// eslint-disable-next-line no-unused-vars
export function changePassword(data) {
  return notConnected();
}

/** Persist the notifications switch on the server. data: { enabled }
    Not called yet: the switch only changes what is shown on the page. */
// eslint-disable-next-line no-unused-vars
export function updateNotificationPreference(data) {
  return notConnected();
}

/** Ask the backend to delete the account (its rules decide what happens and when). */
export function requestAccountDeletion() {
  return notConnected();
}
