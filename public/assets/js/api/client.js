export class ApiError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body = null, signal } = options;
  const headers = { Accept: 'application/json' };
  const fetchOpts = { method, headers, signal };

  if (body !== null) {
    headers['Content-Type'] = 'application/json';
    fetchOpts.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`/api/v1${path}`, fetchOpts);
  } catch (networkErr) {
    throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach MediTrack server. Please verify the server is running.');
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok || !payload?.success) {
    const errInfo = payload?.error || {};
    throw new ApiError(
      response.status,
      errInfo.code || 'API_ERROR',
      errInfo.message || `Request failed with status ${response.status}.`,
      errInfo.details || null
    );
  }

  return payload;
}

export const api = {
  get: (path) => apiRequest(path, { method: 'GET' }),
  post: (path, body) => apiRequest(path, { method: 'POST', body }),
  put: (path, body) => apiRequest(path, { method: 'PUT', body }),
  patch: (path, body) => apiRequest(path, { method: 'PATCH', body }),
  delete: (path) => apiRequest(path, { method: 'DELETE' })
};
