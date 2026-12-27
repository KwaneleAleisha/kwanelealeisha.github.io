const DEVELOPMENT_API_ORIGIN = "http://localhost:8787";

export function normalizeApiBaseUrl(value, mode = "development") {
  const configured = typeof value === "string" ? value.trim() : "";
  if (!configured && mode === "production") {
    throw new Error("VITE_API_BASE_URL must be configured for production builds.");
  }

  const raw = configured || DEVELOPMENT_API_ORIGIN;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("VITE_API_BASE_URL must be a valid HTTP(S) URL.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("VITE_API_BASE_URL must use HTTP or HTTPS.");
  }

  const origin = url.origin + (url.pathname === "/" ? "" : url.pathname.replace(/\/$/, ""));
  return /\/api\/v1$/.test(origin) ? origin : `${origin}/api/v1`;
}

const viteEnv = import.meta.env ?? {};
export const apiBaseUrl = normalizeApiBaseUrl(viteEnv.VITE_API_BASE_URL, viteEnv.MODE);
