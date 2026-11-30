import { apiRequest, initializeCsrf } from './apiClient';

// Login/logout are session-backed. Phone OTP is development-console-only
// until a production SMS provider is configured.
export const AUTH_API_CONNECTED = true;

export function isNotConnected(error) {
  return error?.code === 'not_connected';
}

export async function login(data) {
  await initializeCsrf();
  return apiRequest('/auth/login/', { method: 'POST', body: data });
}

export async function register(data) {
  await initializeCsrf();
  return apiRequest('/auth/register/', { method: 'POST', body: data });
}

export async function verifyPhoneCode(data) {
  await initializeCsrf();
  return apiRequest('/auth/phone-otp/verify/', { method: 'POST', body: data });
}

export async function resendPhoneCode(data) {
  await initializeCsrf();
  return apiRequest('/auth/phone-otp/resend/', { method: 'POST', body: data });
}

export async function logout() {
  await initializeCsrf();
  return apiRequest('/auth/logout/', { method: 'POST', body: {} });
}

export async function getSession() {
  return apiRequest('/auth/session/');
}
