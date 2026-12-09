/**
 * Strictly validates the required Vite base server URL at startup.
 * Fails fast with an explicit error and never supplies fallback URLs.
 */
function requireEnv(key) {
  const rawValue = import.meta.env[key];
  if (typeof rawValue !== "string" || rawValue.trim() === "") {
    throw new Error(`Missing required frontend environment variable: ${key}`);
  }
  return rawValue.trim().replace(/\/+$/, "");
}

export const env = Object.freeze({
  apiBaseUrl: requireEnv("VITE_API_BASE_URL"),
});
