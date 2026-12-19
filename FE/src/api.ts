export const API_BASE =
  import.meta.env.VITE_API_GATEWAY_URL || 'http://localhost:8080';
export const WS_BASE =
  import.meta.env.VITE_WS_URL || 'ws://localhost:8080/ws';

export interface AuthUser {
  id: string;
  phone?: string;
  email?: string;
  name: string;
  role: 'patient' | 'doctor' | 'nurse' | 'receptionist' | 'pharmacist' | 'lab_tech' | 'admin';
  tenant_id: string;
  department?: string;
}

export interface SessionState {
  access_token: string;
  refresh_token: string;
  user: AuthUser;
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {},
  session?: SessionState | null,
  onSessionUpdate?: (next: SessionState) => void
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (session?.access_token) {
    headers['Authorization'] = `Bearer ${session.access_token}`;
    headers['X-Tenant-ID'] = session.user.tenant_id;
  }

  let res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  // Auto-rotate refresh token if 15m access JWT expired
  if (res.status === 401 && session?.refresh_token && onSessionUpdate) {
    const refreshRes = await fetch(`${API_BASE}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        refresh_token: session.refresh_token,
        tenant_id: session.user.tenant_id,
      }),
    });
    if (refreshRes.ok) {
      const data = await refreshRes.json();
      const updated: SessionState = {
        ...session,
        access_token: data.access_token,
        refresh_token: data.refresh_token,
      };
      onSessionUpdate(updated);
      headers['Authorization'] = `Bearer ${updated.access_token}`;
      res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    }
  }

  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json as T;
}
