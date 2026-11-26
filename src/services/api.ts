/**
 * Small API boundary for the future production backend.
 * No API contract was present in the supplied web project, so this app currently
 * runs with local demo data. Replace these methods when the backend endpoints exist.
 */
const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!API_URL) {
    throw new Error('API is not configured. Add EXPO_PUBLIC_API_URL to your .env file.');
  }

  const response = await fetch(`${API_URL}${path.startsWith('/') ? path : `/${path}`}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  if (!response.ok) {
    const message = await response.text().catch(() => 'Request failed');
    throw new Error(message || `Request failed (${response.status})`);
  }

  return response.json() as Promise<T>;
}

export function isApiConfigured(): boolean {
  return Boolean(API_URL);
}
