import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Building2, ArrowRight } from 'lucide-react';
import { apiRequest } from '../api';
import { GlobalSearch } from '../components/GlobalSearch';

export function LandingPage() {
  const navigate = useNavigate();
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    apiRequest<{ tenants: any[] }>('/api/tenants/public')
      .then((res) => setHospitals(res.tenants))
      .catch(() => {});
  }, []);

  const filtered = hospitals.filter((h) => {
    const q = filter.toLowerCase().trim();
    if (!q) return true;
    return (
      h.name?.toLowerCase().includes(q) ||
      h.city?.toLowerCase().includes(q) ||
      (h.departments || []).some((d: string) => d.toLowerCase().includes(q))
    );
  });

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc' }}>
      <header
        style={{
          background: '#ffffff',
          borderBottom: '1px solid rgba(15, 23, 42, 0.08)',
          padding: '0 32px',
          height: 64,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="brand-mark">
            <Activity size={16} strokeWidth={1.5} />
          </div>
          <span className="brand-name">CareCloud HMS</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="btn secondary"
            onClick={() => navigate('/login')}
          >
            Sign in
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => navigate('/login?mode=register')}
          >
            Create account
          </button>
        </div>
      </header>

      <main style={{ maxWidth: 1120, margin: '0 auto', padding: '48px 24px' }}>
        <div style={{ maxWidth: 680, marginBottom: 36 }}>
          <h1
            style={{
              fontSize: 36,
              fontWeight: 500,
              letterSpacing: '-0.025em',
              lineHeight: 1.15,
              margin: '0 0 12px 0',
            }}
          >
            Select a hospital to book care, diagnostics, and consultations
          </h1>
          <p style={{ fontSize: 15, color: '#475569', margin: '0 0 24px 0' }}>
            Search across hospital networks, doctors, departments, symptoms, or lab tests.
            Create a patient ID in one or more hospitals and access all prescriptions and reports in one place.
          </p>

          <GlobalSearch
            onSelectHospital={(h) => navigate(`/login?tenant=${h.id}`)}
            onSelectDoctor={(d) => navigate(`/login?tenant=${d.tenant_id}&doctor=${d.id}`)}
            onSelectLabTest={(t) => navigate(`/login?tenant=${t.tenant_id || 'hosp_A'}&test=${t.id}`)}
          />
        </div>

        <div className="card" style={{ padding: 24 }}>
          <div className="card-header">
            <div>
              <h2 className="card-title">Participating hospitals ({filtered.length})</h2>
              <p className="card-subtitle">Choose a hospital to sign in or create your patient ID</p>
            </div>
            <input
              style={{ width: 260 }}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter hospitals by name or city"
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
              gap: 16,
            }}
          >
            {filtered.map((h) => (
              <div
                key={h.id}
                style={{
                  border: '1px solid rgba(15, 23, 42, 0.1)',
                  borderRadius: 12,
                  padding: 20,
                  background: '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 16,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <Building2 size={18} strokeWidth={1.5} color="#0f766e" />
                    <span style={{ fontWeight: 500, fontSize: 16 }}>{h.name}</span>
                  </div>
                  <div style={{ fontSize: 13, color: '#475569', marginBottom: 10 }}>
                    {h.city || h.region} {h.address ? `· ${h.address}` : ''}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {(h.departments || []).slice(0, 4).map((d: string) => (
                      <span key={d} className="badge">{d}</span>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => navigate(`/login?mode=register&tenant=${h.id}`)}
                  >
                    <span>Create patient ID</span>
                    <ArrowRight size={14} strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    className="btn secondary sm"
                    onClick={() => navigate(`/login?tenant=${h.id}`)}
                  >
                    Sign in
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
