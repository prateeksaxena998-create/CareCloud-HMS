import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest, SessionState, WS_BASE } from '../api';

interface LiveEvent {
  topic: string;
  tenant_id: string;
  timestamp: string;
  payload: Record<string, any>;
}

interface AuthContextValue {
  session: SessionState | null;
  setSession: (next: SessionState | null) => void;
  request: <T = any>(path: string, options?: RequestInit) => Promise<T>;
  switchHospital: (targetTenantId: string) => Promise<void>;
  wsConnected: boolean;
  liveEvents: LiveEvent[];
  notice: { type: 'ok' | 'error'; text: string } | null;
  notify: (type: 'ok' | 'error', text: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function getPortalHome(role: string): string {
  switch (role) {
    case 'patient':
      return '/patient/overview';
    case 'doctor':
    case 'nurse':
      return '/doctor/dashboard';
    case 'hospital_admin':
    case 'admin':
      return '/hospital-admin/analytics';
    case 'super_admin':
      return '/super-admin/hospitals';
    case 'receptionist':
      return '/reception/appointments';
    case 'lab_tech':
      return '/lab/pending';
    default:
      return '/login';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSessionState] = useState<SessionState | null>(() => {
    const saved = localStorage.getItem('hms_session');
    return saved ? JSON.parse(saved) : null;
  });
  const [wsConnected, setWsConnected] = useState(false);
  const [liveEvents, setLiveEvents] = useState<LiveEvent[]>([]);
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const setSession = (next: SessionState | null) => {
    setSessionState(next);
    if (next) localStorage.setItem('hms_session', JSON.stringify(next));
    else localStorage.removeItem('hms_session');
  };

  const notify = (type: 'ok' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const request = <T = any>(path: string, options: RequestInit = {}) => {
    return apiRequest<T>(path, options, session, setSession);
  };

  const switchHospital = async (targetTenantId: string) => {
    if (!session) return;
    const res = await apiRequest<SessionState>(
      '/api/auth/switch-hospital',
      {
        method: 'POST',
        body: JSON.stringify({ target_tenant_id: targetTenantId }),
      },
      session,
      setSession
    );
    setSession(res);
    notify('ok', `Switched active hospital to ${targetTenantId}`);
  };

  const logout = () => {
    setSession(null);
    setLiveEvents([]);
    setWsConnected(false);
  };

  useEffect(() => {
    if (!session?.access_token) {
      setWsConnected(false);
      return;
    }
    const ws = new WebSocket(`${WS_BASE}?token=${session.access_token}`);
    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data) as LiveEvent;
        setLiveEvents((prev) => [parsed, ...prev].slice(0, 20));
      } catch {
        // ignore invalid frames
      }
    };
    return () => ws.close();
  }, [session?.access_token]);

  return (
    <AuthContext.Provider
      value={{
        session,
        setSession,
        request,
        switchHospital,
        wsConnected,
        liveEvents,
        notice,
        notify,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
