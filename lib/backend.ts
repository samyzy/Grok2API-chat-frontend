import "server-only";

import { getBackendApiKey, getBackendBaseUrl } from "@/lib/config";

function buildPathUrl(path: string): URL {
  return new URL(path, getBackendBaseUrl());
}

export function resolveAssetUrl(input: string): URL {
  const backendBase = getBackendBaseUrl();
  const target = input.startsWith("/")
    ? new URL(input, backendBase)
    : new URL(input);

  if (target.origin !== backendBase.origin) {
    throw new Error("Asset URL origin is not allowed.");
  }

  return target;
}

function buildHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  headers.set("Authorization", `Bearer ${getBackendApiKey()}`);
  return headers;
}

export async function backendFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const url = buildPathUrl(path);
  return fetch(url, {
    ...init,
    headers: buildHeaders(init.headers),
    cache: "no-store"
  });
}

export async function backendFetchUrl(
  url: URL,
  init: RequestInit = {}
): Promise<Response> {
  return fetch(url, {
    ...init,
    headers: buildHeaders(init.headers),
    cache: "no-store"
  });
}

export async function parseJsonResponse(
  response: Response
): Promise<{ ok: boolean; status: number; body: unknown; error: string | null }> {
  const text = await response.text();
  let body: unknown = null;

  if (text.length > 0) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { raw: text };
    }
  }

  if (response.ok) {
    return { ok: true, status: response.status, body, error: null };
  }

  const message =
    (typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof (body as { error?: unknown }).error === "object" &&
      (body as { error?: { message?: string } }).error?.message) ||
    response.statusText ||
    "Backend request failed";

  return { ok: false, status: response.status, body, error: message };
}
