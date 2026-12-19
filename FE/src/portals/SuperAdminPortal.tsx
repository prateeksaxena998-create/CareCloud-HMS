import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { NavSection, PortalLayout } from '../components/PortalLayout';
import { useAuth } from '../context/AuthContext';

const SECTIONS: NavSection[] = [
  {
    title: 'Platform administration',
    items: [
      { to: '/super-admin/hospitals', label: 'Hospitals onboarding', icon: <Building2 size={16} strokeWidth={1.5} /> },
    ],
  },
];

export function SuperAdminPortal() {
  const { request, notify } = useAuth();
  const location = useLocation();
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState({
    id: '',
    name: '',
    city: '',
    address: '',
    phone: '',
    departmentsText: 'Cardiology, Neurology, Orthopedics, Pediatrics, General Medicine',
  });

  const load = async () => {
    try {
      const res = await request<{ tenants: any[] }>('/api/tenants');
      setHospitals(res.tenants);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    load();
  }, [location.pathname]);

  return (
    <Routes>
      <Route
        path="hospitals"
        element={
          <PortalLayout portalName="Platform administration" pageTitle="Hospital onboarding & management" sections={SECTIONS}>
            <div className="split-grid">
              <div className="card">
                <div className="card-header">
                  <h2 className="card-title">Onboarded hospitals ({hospitals.length})</h2>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Tenant ID</th><th>Name</th><th>City</th><th>Status</th><th></th></tr></thead>
                    <tbody>
                      {hospitals.map((h) => (
                        <tr key={h.id}>
                          <td className="mono">{h.id}</td>
                          <td style={{ fontWeight: 500 }}>{h.name}</td>
                          <td>{h.city || h.region}</td>
                          <td><span className="badge success">{h.status}</span></td>
                          <td>
                            <button
                              type="button"
                              className="btn secondary sm"
                              onClick={() => {
                                setEditing(h);
                                setForm({
                                  id: h.id,
                                  name: h.name,
                                  city: h.city || '',
                                  address: h.address || '',
                                  phone: h.phone || '',
                                  departmentsText: (h.departments || []).join(', '),
                                });
                              }}
                            >
                              Edit
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card">
                <div className="card-header">
                  <h2 className="card-title">{editing ? `Edit ${editing.name}` : 'Onboard new hospital'}</h2>
                  {editing && (
                    <button
                      type="button"
                      className="btn secondary sm"
                      onClick={() => {
                        setEditing(null);
                        setForm({ id: '', name: '', city: '', address: '', phone: '', departmentsText: 'Cardiology, General Medicine' });
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const departments = form.departmentsText.split(',').map((s) => s.trim()).filter(Boolean);
                    try {
                      if (editing) {
                        await request(`/api/tenants/${editing.id}`, {
                          method: 'PUT',
                          body: JSON.stringify({
                            name: form.name,
                            city: form.city,
                            address: form.address,
                            phone: form.phone,
                            departments,
                          }),
                        });
                        notify('ok', 'Hospital updated');
                        setEditing(null);
                      } else {
                        await request('/api/tenants', {
                          method: 'POST',
                          body: JSON.stringify({
                            id: form.id,
                            name: form.name,
                            city: form.city,
                            address: form.address,
                            phone: form.phone,
                            departments,
                          }),
                        });
                        notify('ok', 'Hospital onboarded');
                      }
                      setForm({ id: '', name: '', city: '', address: '', phone: '', departmentsText: 'Cardiology, General Medicine' });
                      load();
                    } catch (err: any) {
                      notify('error', err.message);
                    }
                  }}
                >
                  <div className="field">
                    <label>Hospital tenant ID</label>
                    <input
                      className="mono"
                      value={form.id}
                      onChange={(e) => setForm({ ...form, id: e.target.value })}
                      placeholder="hosp_C"
                      disabled={Boolean(editing)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label>Hospital name</label>
                    <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Fortis Cloud Care" required />
                  </div>
                  <div className="equal-grid" style={{ gap: 12, marginBottom: 0 }}>
                    <div className="field">
                      <label>City</label>
                      <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Mumbai" />
                    </div>
                    <div className="field">
                      <label>Phone</label>
                      <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91-22-4000-1000" />
                    </div>
                  </div>
                  <div className="field">
                    <label>Address</label>
                    <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>Departments (comma-separated)</label>
                    <input value={form.departmentsText} onChange={(e) => setForm({ ...form, departmentsText: e.target.value })} />
                  </div>
                  <button className="btn" type="submit">
                    {editing ? 'Save hospital changes' : 'Onboard hospital'}
                  </button>
                </form>
              </div>
            </div>
          </PortalLayout>
        }
      />
      <Route path="*" element={<Navigate to="/super-admin/hospitals" replace />} />
    </Routes>
  );
}
