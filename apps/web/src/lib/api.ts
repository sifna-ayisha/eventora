const RAW_API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1"
).replace(/\/+$/, "");

export const API_BASE = RAW_API_BASE.endsWith("/api/v1")
  ? RAW_API_BASE
  : `${RAW_API_BASE}/api/v1`;

export function mediaUrl(value?: string | null) {
  if (!value) return "";
  if (/^(https?:|data:|blob:)/i.test(value) || value.startsWith("/")) return value;
  return `${API_BASE}/uploads/public?path=${encodeURIComponent(value)}`;
}

export function privateMediaUrl(value?: string | null) {
  if (!value) return "";
  if (/^(https?:|data:|blob:)/i.test(value) || value.startsWith("/")) return value;
  return `${API_BASE}/uploads/download?path=${encodeURIComponent(value)}`;
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
    cache: "no-store",
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string;
      details?: Array<{ path?: string; message?: string }>;
    } | null;
    const detailText = body?.details
      ?.map((item) => (item.path ? `${item.path}: ${item.message}` : item.message))
      .filter(Boolean)
      .join(", ");
    const message = detailText
      ? `${body?.error || "Validation failed"} — ${detailText}`
      : body?.error || `Request failed (${response.status})`;
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
