const API_ROOT = import.meta.env?.VITE_API_ROOT ?? '/api';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'network_error', payload = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

function cookie(name) {
  const entry = document.cookie.split('; ').find((item) => item.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null;
}

export async function apiRequest(path, { method = 'GET', body, headers = {}, ...options } = {}) {
  const requestHeaders = new Headers(headers);
  if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');
  const csrf = cookie('csrftoken');
  if (csrf && !['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method.toUpperCase())) {
    requestHeaders.set('X-CSRFToken', csrf);
  }

  let response;
  try {
    response = await fetch(`${API_ROOT}${path}`, {
      ...options,
      method,
      headers: requestHeaders,
      credentials: 'include',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    throw new ApiError(error.message || 'Could not reach the server.');
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : null;
  if (!response.ok) {
    const detail = payload?.detail || payload?.message || `Request failed (${response.status}).`;
    throw new ApiError(detail, {
      status: response.status,
      code: payload?.code || (
        response.status === 401 ? 'authentication_required'
          : response.status === 404 ? 'not_found'
            : 'request_failed'
      ),
      payload,
    });
  }
  return payload;
}

export function initializeCsrf() {
  return apiRequest('/auth/csrf/');
}
