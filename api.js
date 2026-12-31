const API_BASE = '/api/v1';
const TOKEN_KEY = 'delivery_token';

/**
 * Obtém o token JWT armazenado no localStorage.
 */
export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

/**
 * Wrapper centralizado para requisições HTTP usando fetch.
 */
async function request(method, path, body = undefined, customHeaders = {}) {
  const token = getStoredToken();
  const headers = { ...customHeaders };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const options = {
    method,
    headers,
  };

  if (body !== undefined) {
    if (body instanceof FormData) {
      options.body = body;
    } else {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const response = await fetch(`${API_BASE}${normalizedPath}`, options);

  if (response.status === 204) {
    return null;
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    const text = await response.text();
    data = text ? { detail: text } : null;
  }

  if (!response.ok) {
    let message = `Erro na requisição (${response.status})`;
    if (typeof data?.detail === 'string') {
      message = data.detail;
    } else if (Array.isArray(data?.detail)) {
      message = data.detail.map((d) => d.msg || JSON.stringify(d)).join('; ');
    } else if (typeof data?.message === 'string') {
      message = data.message;
    }
    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export const api = {
  get: (path, headers) => request('GET', path, undefined, headers),
  post: (path, body, headers) => request('POST', path, body, headers),
  patch: (path, body, headers) => request('PATCH', path, body, headers),
  put: (path, body, headers) => request('PUT', path, body, headers),
  del: (path, headers) => request('DELETE', path, undefined, headers),
};

export default api;
