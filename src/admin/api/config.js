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

export function resolveApiConfiguration(value, mode = "development") {
  try {
    return { apiBaseUrl: normalizeApiBaseUrl(value, mode), error: "" };
  } catch (error) {
    return {
      apiBaseUrl: "",
      error: error instanceof Error ? error.message : "The admin API is not configured.",
    };
  }
}

const viteEnv = import.meta.env ?? {};
const configuration = resolveApiConfiguration(viteEnv.VITE_API_BASE_URL, viteEnv.MODE);
const { apiBaseUrl } = configuration;
const apiConfigurationError = configuration.error;

export { apiBaseUrl, apiConfigurationError };
