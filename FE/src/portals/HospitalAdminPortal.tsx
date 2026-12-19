import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BarChart3, ShieldCheck, Stethoscope, Users, X } from 'lucide-react';
import { NavSection, PortalLayout } from '../components/PortalLayout';
import { useAuth } from '../context/AuthContext';

const SECTIONS: NavSection[] = [
  {
    title: 'Hospital operations',
    items: [
      { to: '/hospital-admin/analytics', label: 'Analytics & billing', icon: <BarChart3 size={16} strokeWidth={1.5} /> },
      { to: '/hospital-admin/doctors', label: 'Doctors & approvals', icon: <Stethoscope size={16} strokeWidth={1.5} /> },
      { to: '/hospital-admin/patients', label: 'Patients directory', icon: <Users size={16} strokeWidth={1.5} /> },
    ],
  },
  {
    title: 'Compliance',
    items: [
      { to: '/hospital-admin/audit', label: 'Audit log', icon: <ShieldCheck size={16} strokeWidth={1.5} /> },
    ],
  },
];

export function HospitalAdminPortal() {
  const { request, notify } = useAuth();
  const location = useLocation();
  const AVAILABLE_DEPTS = [
    'Cardiology', 'Neurology', 'Orthopedics', 'Pediatrics',
    'Endocrinology', 'Dermatology', 'Gastroenterology', 'General Medicine',
  ];
  const [doctors, setDoctors] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [labOrders, setLabOrders] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [editingDoc, setEditingDoc] = useState<any | null>(null);
  const [patientQuery, setPatientQuery] = useState('');

  const loadAll = async () => {
    try {
      const [d, p, a, l, au] = await Promise.all([
        request<{ doctors: any[] }>('/api/doctors'),
        request<{ patients: any[] }>('/api/patients'),
        request<{ appointments: any[] }>('/api/appointments'),
        request<{ lab_orders: any[] }>('/api/lab/orders'),
        request<{ audit_logs: any[] }>('/api/audit'),
      ]);
      setDoctors(d.doctors);
      setPatients(p.patients);
      setAppointments(a.appointments);
      setLabOrders(l.lab_orders);
      setAuditLogs(au.audit_logs);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, [location.pathname]);

  // Billing per service calculations
  const aptRevenue = appointments.reduce((s, a) => s + Number(a.fee || 0), 0);
  const labRevenue = labOrders.reduce((s, o) => s + Number(o.price || 0), 0);
  const totalRevenue = aptRevenue + labRevenue;

  const byDoctorMap = new Map<string, { name: string; count: number; revenue: number }>();
  for (const a of appointments) {
    const prev = byDoctorMap.get(a.doctor_id) || { name: a.doctor_name, count: 0, revenue: 0 };
    prev.count += 1;
    prev.revenue += Number(a.fee || 0);
    byDoctorMap.set(a.doctor_id, prev);
  }
  const byDoctor = Array.from(byDoctorMap.values());
  const maxDocRev = Math.max(1, ...byDoctor.map((d) => d.revenue));
  const pendingDocs = doctors.filter((d) => d.status === 'pending_approval');

  return (
    <Routes>
      <Route
        path="analytics"
        element={
          <PortalLayout portalName="Hospital admin" pageTitle="Analytics & service billing" sections={SECTIONS}>
            <div className="stats-row">
              <div className="stat-card">
                <div className="stat-label">Total hospital billing</div>
                <div className="stat-value">₹{totalRevenue.toLocaleString()}</div>
                <div className="stat-meta">Consultations + Lab tests</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Appointment billing</div>
                <div className="stat-value">₹{aptRevenue.toLocaleString()}</div>
                <div className="stat-meta">{appointments.length} total appointments</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Lab tests billing</div>
                <div className="stat-value">₹{labRevenue.toLocaleString()}</div>
                <div className="stat-meta">{labOrders.length} diagnostic orders</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Pending doctor approvals</div>
                <div className="stat-value">{pendingDocs.length}</div>
                <div className="stat-meta">{doctors.length} total doctors</div>
              </div>
            </div>

            <div className="split-grid">
              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">Appointments & billing per doctor</h2>
                    <p className="card-subtitle">Revenue distribution across consulting physicians</p>
                  </div>
                </div>
                {byDoctor.length === 0 ? (
                  <div className="empty-state">No doctor appointments booked yet</div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>Doctor</th><th className="num-col">Visits</th><th className="num-col">Revenue</th><th>Share</th></tr>
                      </thead>
                      <tbody>
                        {byDoctor.map((d) => (
                          <tr key={d.name}>
                            <td style={{ fontWeight: 500 }}>{d.name}</td>
                            <td className="num-col mono">{d.count}</td>
                            <td className="num-col mono">₹{d.revenue.toLocaleString()}</td>
                            <td style={{ width: 160 }}>
                              <div style={{ height: 8, background: '#f1f5f9', borderRadius: 4, overflow: 'hidden' }}>
                                <div
                                  style={{
                                    height: '100%',
                                    width: `${Math.round((d.revenue / maxDocRev) * 100)}%`,
                                    background: '#0f766e',
                                  }}
                                />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">Service revenue split</h2>
                    <p className="card-subtitle">Consultations vs Diagnostics</p>
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                      <span>Doctor consultations</span>
                      <span className="mono">
                        {totalRevenue > 0 ? Math.round((aptRevenue / totalRevenue) * 100) : 0}% (₹{aptRevenue.toLocaleString()})
                      </span>
                    </div>
                    <div style={{ height: 10, background: '#f1f5f9', borderRadius: 4, overflow: 'hidden' }}>
                      <div
                        style={{
                          height: '100%',
                          width: `${totalRevenue > 0 ? (aptRevenue / totalRevenue) * 100 : 0}%`,
                          background: '#0f766e',
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                      <span>Diagnostic lab tests</span>
                      <span className="mono">
                        {totalRevenue > 0 ? Math.round((labRevenue / totalRevenue) * 100) : 0}% (₹{labRevenue.toLocaleString()})
                      </span>
                    </div>
                    <div style={{ height: 10, background: '#f1f5f9', borderRadius: 4, overflow: 'hidden' }}>
                      <div
                        style={{
                          height: '100%',
                          width: `${totalRevenue > 0 ? (labRevenue / totalRevenue) * 100 : 0}%`,
                          background: '#475569',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </PortalLayout>
        }
      />

      <Route
        path="doctors"
        element={
          <PortalLayout portalName="Hospital admin" pageTitle="Doctors & approval queue" sections={SECTIONS}>
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Registered physicians ({doctors.length})</h2>
                  <p className="card-subtitle">Approve newly registered doctors and manage fees/departments</p>
                </div>
              </div>
              {doctors.length === 0 ? (
                <div className="empty-state">No doctors registered in this hospital yet</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Name</th><th>Department</th><th>License</th><th className="num-col">Fee</th><th>Status</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                      {doctors.map((d) => (
                        <tr key={d.id}>
                          <td style={{ fontWeight: 500 }}>{d.name}</td>
                          <td>{d.department}</td>
                          <td className="mono">{d.license_no || '—'}</td>
                          <td className="num-col mono">₹{d.consultation_fee || 500}</td>
                          <td>
                            <span
                              className={`badge ${
                                d.status === 'active'
                                  ? 'success'
                                  : d.status === 'pending_approval'
                                  ? 'warn'
                                  : 'danger'
                              }`}
                            >
                              {d.status}
                            </span>
                          </td>
                          <td style={{ display: 'flex', gap: 6 }}>
                            {d.status === 'pending_approval' && (
                              <>
                                <button
                                  type="button"
                                  className="btn sm"
                                  onClick={async () => {
                                    await request(`/api/doctors/${d.id}`, {
                                      method: 'PUT',
                                      body: JSON.stringify({ status: 'active' }),
                                    });
                                    notify('ok', `${d.name} approved`);
                                    loadAll();
                                  }}
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  className="btn danger sm"
                                  onClick={async () => {
                                    await request(`/api/doctors/${d.id}`, {
                                      method: 'PUT',
                                      body: JSON.stringify({ status: 'rejected' }),
                                    });
                                    notify('ok', `${d.name} rejected`);
                                    loadAll();
                                  }}
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              className="btn secondary sm"
                              onClick={() =>
                                setEditingDoc({
                                  ...d,
                                  departments:
                                    Array.isArray(d.departments) && d.departments.length > 0
                                      ? d.departments
                                      : (d.department || 'General Medicine')
                                          .split(',')
                                          .map((s: string) => s.trim())
                                          .filter(Boolean),
                                })
                              }
                            >
                              Edit
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {editingDoc && (
              <div
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(15, 23, 42, 0.5)',
                  zIndex: 100,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 24,
                }}
              >
                <div className="card" style={{ width: '100%', maxWidth: 520, margin: 0 }}>
                  <div className="card-header">
                    <h2 className="card-title">Edit {editingDoc.name}</h2>
                    <button type="button" className="btn secondary sm" onClick={() => setEditingDoc(null)}>
                      <X size={14} strokeWidth={1.5} />
                      <span>Close</span>
                    </button>
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await request(`/api/doctors/${editingDoc.id}`, {
                        method: 'PUT',
                        body: JSON.stringify({
                          departments: editingDoc.departments,
                          consultation_fee: Number(editingDoc.consultation_fee),
                        }),
                      });
                      setEditingDoc(null);
                      notify('ok', 'Doctor profile updated');
                      loadAll();
                    }}
                  >
                    <div className="field">
                      <label>Departments (select one or more)</label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {AVAILABLE_DEPTS.map((dept) => {
                          const list: string[] = editingDoc.departments || [];
                          const selected = list.includes(dept);
                          return (
                            <button
                              key={dept}
                              type="button"
                              className={`btn sm ${selected ? '' : 'secondary'}`}
                              onClick={() => {
                                if (selected && list.length > 1) {
                                  setEditingDoc({
                                    ...editingDoc,
                                    departments: list.filter((x) => x !== dept),
                                  });
                                } else if (!selected) {
                                  setEditingDoc({
                                    ...editingDoc,
                                    departments: [...list, dept],
                                  });
                                }
                              }}
                            >
                              {dept}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="field">
                      <label>Consultation fee (INR)</label>
                      <input
                        type="number"
                        value={editingDoc.consultation_fee || 500}
                        onChange={(e) => setEditingDoc({ ...editingDoc, consultation_fee: e.target.value })}
                      />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                      <button type="button" className="btn secondary" onClick={() => setEditingDoc(null)}>
                        Cancel
                      </button>
                      <button className="btn" type="submit">Save changes</button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </PortalLayout>
        }
      />

      <Route
        path="patients"
        element={
          <PortalLayout portalName="Hospital admin" pageTitle="Patients directory" sections={SECTIONS}>
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Registered patients ({patients.length})</h2>
                <input
                  style={{ width: 260 }}
                  value={patientQuery}
                  onChange={(e) => setPatientQuery(e.target.value)}
                  placeholder="Search by phone, Patient ID, or name..."
                />
              </div>
              {patients.length === 0 ? (
                <div className="empty-state">No patients registered in this hospital</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Patient ID</th><th>Name</th><th>Phone</th><th>Email</th><th>Registered</th></tr></thead>
                    <tbody>
                      {patients
                        .filter((p) => {
                          const q = patientQuery.toLowerCase().trim();
                          if (!q) return true;
                          return (
                            (p.phone || '').toLowerCase().includes(q) ||
                            p.id.toLowerCase().includes(q) ||
                            p.name.toLowerCase().includes(q)
                          );
                        })
                        .map((p) => (
                        <tr key={p.id}>
                          <td className="mono">{p.id}</td>
                          <td>{p.name}</td>
                          <td className="mono">{p.phone || '—'}</td>
                          <td>{p.email || '—'}</td>
                          <td className="mono">{new Date(p.created_at).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </PortalLayout>
        }
      />

      <Route
        path="audit"
        element={
          <PortalLayout portalName="Hospital admin" pageTitle="Immutable audit log" sections={SECTIONS}>
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Security & compliance events</h2>
              </div>
              {auditLogs.length === 0 ? (
                <div className="empty-state">No audit logs recorded</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Time</th><th>Action</th><th>Actor</th><th>Resource</th></tr></thead>
                    <tbody>
                      {auditLogs.map((a) => (
                        <tr key={a.id}>
                          <td className="mono">{new Date(a.created_at).toLocaleString()}</td>
                          <td className="mono">{a.action}</td>
                          <td>{a.actor_role}</td>
                          <td className="mono">{a.resource_type}:{a.resource_id}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </PortalLayout>
        }
      />

      <Route path="*" element={<Navigate to="/hospital-admin/analytics" replace />} />
    </Routes>
  );
}
