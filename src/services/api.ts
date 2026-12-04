let accessTokenMemory: string | null = null;
let refreshTokenMemory: string | null = null;

export function setTokensInMemory(access: string | null, refresh?: string | null) {
  accessTokenMemory = access;
  if (refresh !== undefined) {
    refreshTokenMemory = refresh;
  }
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (accessTokenMemory) {
    headers.set('Authorization', `Bearer ${accessTokenMemory}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response = await fetch(url, { ...options, headers });

  if (response.status === 401 && refreshTokenMemory && !url.includes('/api/auth/')) {
    const refreshResp = await fetch('/api/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshTokenMemory }),
    });
    if (refreshResp.ok) {
      const data = (await refreshResp.json()) as { access_token: string };
      accessTokenMemory = data.access_token;
      headers.set('Authorization', `Bearer ${data.access_token}`);
      response = await fetch(url, { ...options, headers });
    }
  }

  const text = await response.text();
  let parsed: unknown = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { error: text };
  }

  if (!response.ok) {
    const errMsg =
      (parsed as { error?: string; detail?: string })?.error ||
      (parsed as { detail?: string })?.detail ||
      `Request failed (${response.status})`;
    throw new Error(errMsg);
  }

  return parsed as T;
}
