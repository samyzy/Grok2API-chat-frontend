import "server-only";

function readRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim().length === 0) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

let cachedBackendUrl: URL | null = null;

export function getBackendBaseUrl(): URL {
  if (cachedBackendUrl) {
    return cachedBackendUrl;
  }

  const raw = readRequiredEnv("GROK_BACKEND_URL").replace(/\/+$/, "");
  cachedBackendUrl = new URL(raw);
  return cachedBackendUrl;
}

export function getBackendApiKey(): string {
  return readRequiredEnv("GROK_API_KEY");
}

export function getAuthPassword(): string {
  return readRequiredEnv("APP_LOGIN_PASSWORD");
}

export function getSessionSecret(): string {
  return (process.env.SESSION_SECRET || getAuthPassword()).trim();
}
