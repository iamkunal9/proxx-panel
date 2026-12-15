import axios from 'axios';
import { normalizeApiBase } from '@/utils/connection';
import { isRecord } from '@/utils/helpers';

/**
 * Cloudflare Access login (proxx backend, ADR 0010).
 *
 * Behind Cloudflare Access the backend can trust the signed Access token instead of the
 * management key. Before showing the key form, the login page asks the backend whether this
 * browser is already signed in that way. The probe runs before any session exists, so it uses a
 * bare request: a 401 here must not fire the apiClient's global `unauthorized` event.
 */

/** Marks the keyless probe so the backend answers 401 without counting a failed login. */
export const SESSION_PROBE_HEADER = 'X-Proxx-Session-Probe';

/** Remembers that the last load signed in through Access, to show the splash instead of the form. */
export const SSO_HINT_KEY = 'proxx.cloudflareAccess';

export async function probeCloudflareAccess(apiBase: string): Promise<string | null> {
  const base = normalizeApiBase(apiBase);
  if (!base) return null;
  try {
    const response = await axios.get<unknown>(`${base}/v8/management/proxx/session`, {
      headers: { [SESSION_PROBE_HEADER]: '1' },
      timeout: 5000,
      maxRedirects: 0,
      withCredentials: true,
    });
    return readAccessEmail(response.data);
  } catch {
    // 401 (no Access login), 404 (older backend) or network errors: fall back to the key form.
    return null;
  }
}

export function readAccessEmail(data: unknown): string | null {
  if (!isRecord(data) || data.method !== 'cloudflare-access') return null;
  return typeof data.email === 'string' && data.email.trim() ? data.email.trim() : null;
}

/** Cloudflare Access logout lives on the protected host itself. */
export function cloudflareAccessLogoutUrl(apiBase: string): string | null {
  if (typeof window === 'undefined' || !window.location?.origin) return null;
  const base = normalizeApiBase(apiBase);
  try {
    if (new URL(base).origin !== window.location.origin) return null;
  } catch {
    return null;
  }
  return `${window.location.origin}/cdn-cgi/access/logout`;
}
