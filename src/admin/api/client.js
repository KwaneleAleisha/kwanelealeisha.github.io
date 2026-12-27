const CSRF_STORAGE_KEY = "kwanele.admin.csrf";
import { apiBaseUrl, apiConfigurationError } from "./config.js";

export class ApiError extends Error {
  constructor(message, { status, code, details } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status ?? 0;
    this.code = code ?? "INTERNAL_ERROR";
    this.details = details ?? [];
  }
}

export function getCsrfToken() {
  return window.sessionStorage.getItem(CSRF_STORAGE_KEY) || "";
}

export function setCsrfToken(token) {
  window.sessionStorage.setItem(CSRF_STORAGE_KEY, token);
}

export function clearCsrfToken() {
  window.sessionStorage.removeItem(CSRF_STORAGE_KEY);
}

export async function parseResponse(response) {
  let body;
  try {
    body = await response.json();
  } catch {
    throw new ApiError("The server returned an unreadable response.", { status: response.status });
  }

  if (!response.ok || body.success !== true) {
    const error = body.error || {};
    throw new ApiError(error.message || "The request could not be completed.", {
      status: response.status,
      code: error.code,
      details: error.details,
    });
  }
  return body.data;
}

export async function apiRequest(path, options = {}) {
  if (apiConfigurationError) {
    throw new ApiError(apiConfigurationError, { code: "CONFIGURATION_ERROR" });
  }

  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers);
  if (options.body !== undefined && !(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const csrfToken = getCsrfToken();
    if (csrfToken) headers.set("X-CSRF-Token", csrfToken);
  }

  let response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...options,
      method,
      headers,
      credentials: "include",
    });
  } catch {
    throw new ApiError("The API could not be reached. Check your connection and try again.");
  }
  return parseResponse(response);
}

export const authApi = {
  getSession: () => apiRequest("/auth/session"),
  recoverCsrfToken: () => apiRequest("/auth/session/csrf", { method: "POST", body: JSON.stringify({}) }),
  exchangeTicket: (ticket) => apiRequest("/auth/session/exchange", { method: "POST", body: JSON.stringify({ ticket }) }),
  logout: () => apiRequest("/auth/logout", { method: "POST" }),
  startGithubLogin: () => {
    if (apiConfigurationError) return;
    window.location.assign(`${apiBaseUrl}/auth/github`);
  },
};

export const projectsApi = {
  list: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== "") query.set(key, String(value));
    });
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return apiRequest(`/admin/projects${suffix}`);
  },
  get: (id) => apiRequest(`/admin/projects/${encodeURIComponent(id)}`),
  stats: () => apiRequest("/admin/projects/stats"),
  create: (project) => apiRequest("/admin/projects", { method: "POST", body: JSON.stringify(project) }),
  update: (id, project) => apiRequest(`/admin/projects/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(project) }),
  publish: (id) => apiRequest(`/admin/projects/${encodeURIComponent(id)}/publish`, { method: "POST", body: JSON.stringify({}) }),
  unpublish: (id) => apiRequest(`/admin/projects/${encodeURIComponent(id)}/unpublish`, { method: "POST", body: JSON.stringify({}) }),
  remove: (id) => apiRequest(`/admin/projects/${encodeURIComponent(id)}`, { method: "DELETE" }),
  restore: (id) => apiRequest(`/admin/projects/${encodeURIComponent(id)}/restore`, { method: "POST", body: JSON.stringify({}) }),
  archive: (id) => apiRequest(`/admin/projects/${encodeURIComponent(id)}/archive`, { method: "POST", body: JSON.stringify({}) }),
  unarchive: (id) => apiRequest(`/admin/projects/${encodeURIComponent(id)}/unarchive`, { method: "POST", body: JSON.stringify({}) }),
  permanentDelete: (id) => apiRequest(`/admin/projects/${encodeURIComponent(id)}/permanent`, { method: "DELETE" }),
};

export const mediaApi = {
  list: (params = {}) => apiRequest(`/admin/media?${new URLSearchParams(params).toString()}`),
  upload: (formData) => apiRequest('/admin/media', { method: 'POST', body: formData }),
  associate: (id, data) => apiRequest(`/admin/media/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
  remove: (id) => apiRequest(`/admin/media/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
