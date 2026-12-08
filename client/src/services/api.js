// Centralized HTTP Client for NOW 9 Backend API (/api/v1)
// Handles JWT access tokens, refresh token coordination, and device ID headers

const resolveApiBaseUrl = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/+$/, '');
  }
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:5000/api/v1';
    }
    return '/api/v1';
  }
  return 'http://localhost:5000/api/v1';
};

export const API_BASE_URL = resolveApiBaseUrl();

const ACCESS_TOKEN_KEY = 'now9_access_token';
const REFRESH_TOKEN_KEY = 'now9_refresh_token';
const USER_KEY = 'now9_auth_user';
const DEVICE_ID_KEY = 'now9_anon_device_id';

export function getOrCreateAnonDeviceId() {
  if (typeof window === 'undefined') return 'ssr-device';
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = `dev_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

export function getStoredAuth() {
  if (typeof window === 'undefined') return { accessToken: null, refreshToken: null, user: null };
  try {
    return {
      accessToken: localStorage.getItem(ACCESS_TOKEN_KEY),
      refreshToken: localStorage.getItem(REFRESH_TOKEN_KEY),
      user: JSON.parse(localStorage.getItem(USER_KEY) || 'null')
    };
  } catch {
    return { accessToken: null, refreshToken: null, user: null };
  }
}

export function setStoredAuth({ accessToken, refreshToken, user }) {
  if (typeof window === 'undefined') return;
  if (accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  window.dispatchEvent(new CustomEvent('now9_auth_changed', { detail: { user } }));
}

export function clearStoredAuth() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new CustomEvent('now9_auth_changed', { detail: { user: null } }));
}

let refreshPromise = null;

async function coordinateRefresh() {
  if (refreshPromise) return refreshPromise;
  const { refreshToken } = getStoredAuth();
  if (!refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ refreshToken })
      });
      if (!res.ok) {
        clearStoredAuth();
        return null;
      }
      const json = await res.json();
      if (json?.data?.accessToken) {
        setStoredAuth(json.data);
        return json.data.accessToken;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

const inFlightGets = new Map();
const shortGetCache = new Map();
const MICRO_CACHE_TTL_MS = 2500;

export function invalidateApiGetCache(prefix = '') {
  if (!prefix) {
    shortGetCache.clear();
    return;
  }
  for (const k of shortGetCache.keys()) {
    if (k.includes(prefix)) shortGetCache.delete(k);
  }
}

export async function apiRequest(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;

  // Clear micro-cache on write mutations so fresh reads fetch immediately
  if (method !== 'GET' && method !== 'HEAD') {
    shortGetCache.clear();
  }

  // Coalesce concurrent identical GETs & reuse 2.5s micro-cache (skip auth/me and raw blobs)
  const canDedupGet =
    method === 'GET' &&
    !options.rawResponse &&
    !options.noCache &&
    !path.includes('/auth/') &&
    !path.includes('/my-vote');

  const cacheKey = canDedupGet ? `${getStoredAuth().accessToken ? 'auth' : 'pub'}:${url}` : null;
  if (cacheKey) {
    const cached = shortGetCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
    if (inFlightGets.has(cacheKey)) {
      return inFlightGets.get(cacheKey);
    }
  }

  const execute = async () => {
    const { accessToken } = getStoredAuth();
    const isFormData = options.body instanceof FormData;
    const headers = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      'X-Device-Id': getOrCreateAnonDeviceId(),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(options.headers || {})
    };

    let response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include'
    });

    if (response.status === 401 && !options._retried && !path.includes('/auth/refresh') && !path.includes('/auth/login') && !path.includes('/auth/admin/login')) {
      const newToken = await coordinateRefresh();
      if (newToken) {
        response = await fetch(url, {
          ...options,
          _retried: true,
          headers: { ...headers, Authorization: `Bearer ${newToken}` },
          credentials: 'include'
        });
      } else if (accessToken) {
        clearStoredAuth();
      }
    }

    if (options.rawResponse) {
      if (!response.ok) {
        throw new Error(`API Error: ${response.status}`);
      }
      return response;
    }

    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      let message = json.message || json.error || `API Error: ${response.status}`;
      if (Array.isArray(json.errors) && json.errors.length > 0) {
        const detail = json.errors
          .map((e) => {
            const field = String(e.field || '').replace(/^body\./, '').trim();
            return field ? `${field}: ${e.message}` : e.message;
          })
          .filter(Boolean)
          .join(' • ');
        if (detail) message = detail;
      }
      const err = new Error(message);
      err.status = response.status;
      err.code = json.code;
      err.errors = json.errors;
      throw err;
    }
    if (cacheKey) {
      shortGetCache.set(cacheKey, { data: json, expiresAt: Date.now() + MICRO_CACHE_TTL_MS });
      if (shortGetCache.size > 150) {
        const oldestKey = shortGetCache.keys().next().value;
        if (oldestKey) shortGetCache.delete(oldestKey);
      }
    }
    return json;
  };

  if (!cacheKey) return execute();

  const promise = execute().finally(() => {
    inFlightGets.delete(cacheKey);
  });
  inFlightGets.set(cacheKey, promise);
  return promise;
}

export const api = {
  get: (path, opts) => apiRequest(path, { method: 'GET', ...opts }),
  post: (path, body, opts) =>
    apiRequest(path, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body), ...opts }),
  put: (path, body, opts) =>
    apiRequest(path, { method: 'PUT', body: JSON.stringify(body), ...opts }),
  patch: (path, body, opts) =>
    apiRequest(path, { method: 'PATCH', body: JSON.stringify(body), ...opts }),
  del: (path, opts) => apiRequest(path, { method: 'DELETE', ...opts })
};
