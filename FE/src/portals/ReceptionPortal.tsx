import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Calendar, UserPlus } from 'lucide-react';
import { NavSection, PortalLayout } from '../components/PortalLayout';
import { useAuth } from '../context/AuthContext';

// Strictly 2 pages for Receptionist: Appointments Helpdesk & Patient Registration/Booking
const SECTIONS: NavSection[] = [
  {
    title: 'Front desk',
    items: [
      { to: '/reception/appointments', label: 'Appointments helpdesk', icon: <Calendar size={16} strokeWidth={1.5} /> },
      { to: '/reception/register', label: 'Register & book patient', icon: <UserPlus size={16} strokeWidth={1.5} /> },
    ],
  },
];

export function ReceptionPortal() {
  const { session, request, notify } = useAuth();
  const location = useLocation();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [search, setSearch] = useState('');

  // Patient registration & booking state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('male');
  const [birthDate, setBirthDate] = useState('1995-01-01');

  const [bookPatientId, setBookPatientId] = useState('');
  const [bookDoctorId, setBookDoctorId] = useState('');
  const [slotDate, setSlotDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slots, setSlots] = useState<any[]>([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [payMethod, setPayMethod] = useState<'CASH' | 'ONLINE'>('CASH');

  const loadAll = async () => {
    try {
      const [a, p, d] = await Promise.all([
        request<{ appointments: any[] }>('/api/appointments'),
        request<{ patients: any[] }>('/api/patients'),
        request<{ doctors: any[] }>(`/api/doctors/public?tenant_id=${session?.user.tenant_id}`),
      ]);
      setAppointments(a.appointments);
      setPatients(p.patients);
      if (!bookPatientId && p.patients[0]) setBookPatientId(p.patients[0].id);
      setDoctors(d.doctors);
      if (!bookDoctorId && d.doctors[0]) setBookDoctorId(d.doctors[0].id);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, [location.pathname]);

  useEffect(() => {
    if (!bookDoctorId) return;
    request<{ slots: any[] }>(`/api/appointments/slots?doctor_id=${bookDoctorId}&date=${slotDate}`)
      .then((res) => setSlots(res.slots))
      .catch(() => {});
  }, [bookDoctorId, slotDate]);

  const filteredApts = appointments.filter((a) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      (a.patient_phone || '').toLowerCase().includes(q) ||
      (a.patient_id || '').toLowerCase().includes(q) ||
      a.patient_name?.toLowerCase().includes(q) ||
      a.doctor_name?.toLowerCase().includes(q) ||
      a.id?.toLowerCase().includes(q) ||
      a.department?.toLowerCase().includes(q)
    );
  });

  return (
    <Routes>
      {/* Page 1: Appointments Helpdesk */}
      <Route
        path="appointments"
        element={
          <PortalLayout portalName="Front desk" pageTitle="Appointments helpdesk" sections={SECTIONS}>
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">All hospital appointments ({filteredApts.length})</h2>
                  <p className="card-subtitle">
                    Collect cash payments and mark appointments ready; online-paid visits require no payment action
                  </p>
                </div>
                <input
                  style={{ width: 280 }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search phone, Patient ID, name, or doctor..."
                />
              </div>

              {filteredApts.length === 0 ? (
                <div className="empty-state">No matching appointments found</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Queue</th>
                        <th>Patient</th>
                        <th>Doctor & dept</th>
                        <th>Slot</th>
                        <th className="num-col">Fee</th>
                        <th>Payment</th>
                        <th>Visit status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredApts.map((a) => (
                        <tr key={a.id}>
                          <td className="mono">#{a.queue_number}</td>
                          <td style={{ fontWeight: 500 }}>{a.patient_name}</td>
                          <td>
                            {a.doctor_name}
                            <div style={{ fontSize: 12, color: '#64748b' }}>{a.department}</div>
                          </td>
                          <td className="mono">{a.slot_time.replace('T', ' ').slice(0, 16)}</td>
                          <td className="num-col mono">₹{a.fee || 500}</td>
                          <td>
                            <span className={`badge ${a.payment_status === 'paid' ? 'success' : 'warn'}`}>
                              {a.payment_method} · {a.payment_status}
                            </span>
                          </td>
                          <td><span className="badge accent">{a.status}</span></td>
                          <td>
                            {a.payment_method === 'CASH' && a.payment_status !== 'paid' ? (
                              <button
                                type="button"
                                className="btn sm"
                                onClick={async () => {
                                  await request(`/api/appointments/${a.id}/pay`, {
                                    method: 'POST',
                                    body: JSON.stringify({ payment_method: 'CASH' }),
                                  });
                                  notify('ok', 'Cash payment marked paid');
                                  loadAll();
                                }}
                              >
                                Mark bill paid
                              </button>
                            ) : (
                              <span style={{ fontSize: 12, color: '#64748b' }}>
                                {a.payment_status === 'paid' ? 'Paid' : '—'}
                              </span>
                            )}
                          </td>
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

      {/* Page 2: Patient Registration & Appointment Booking */}
      <Route
        path="register"
        element={
          <PortalLayout portalName="Front desk" pageTitle="Register patient & book visit" sections={SECTIONS}>
            <div className="split-grid">
              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">Register patient account</h2>
                    <p className="card-subtitle">Creates a Patient ID and login account for this hospital</p>
                  </div>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await request('/api/auth/register', {
                        method: 'POST',
                        body: JSON.stringify({
                          name,
                          email,
                          password,
                          phone,
                          gender,
                          birth_date: birthDate,
                          role: 'patient',
                          tenant_id: session?.user.tenant_id,
                        }),
                      });
                      setName('');
                      setEmail('');
                      setPassword('');
                      setPhone('');
                      notify('ok', 'Patient account & Patient ID created');
                      loadAll();
                    } catch (err: any) {
                      notify('error', err.message);
                    }
                  }}
                >
                  <div className="field">
                    <label>Full name</label>
                    <input value={name} onChange={(e) => setName(e.target.value)} required />
                  </div>
                  <div className="equal-grid" style={{ gap: 12, marginBottom: 0 }}>
                    <div className="field">
                      <label>Phone number</label>
                      <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91-9876543210" required />
                    </div>
                    <div className="field">
                      <label>Temporary password</label>
                      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                    </div>
                  </div>
                  <div className="equal-grid" style={{ gap: 12, marginBottom: 0 }}>
                    <div className="field">
                      <label>Email (optional)</label>
                      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                    <div className="field">
                      <label>Gender</label>
                      <select value={gender} onChange={(e) => setGender(e.target.value)}>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                  </div>
                  <div className="field">
                    <label>Date of birth</label>
                    <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
                  </div>
                  <button className="btn" type="submit">Create patient account</button>
                </form>
              </div>

              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">Book doctor appointment for patient</h2>
                    <p className="card-subtitle">Receptionist cannot view clinical health records</p>
                  </div>
                </div>
                <div className="field">
                  <label>Select patient</label>
                  <select value={bookPatientId} onChange={(e) => setBookPatientId(e.target.value)}>
                    <option value="">Choose patient</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.phone || 'No phone'} ({p.id})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="equal-grid" style={{ gap: 12, marginBottom: 0 }}>
                  <div className="field">
                    <label>Doctor</label>
                    <select value={bookDoctorId} onChange={(e) => { setBookDoctorId(e.target.value); setSelectedSlot(''); }}>
                      <option value="">Choose doctor</option>
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>{d.name} ({d.department})</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Date</label>
                    <input type="date" value={slotDate} onChange={(e) => setSlotDate(e.target.value)} />
                  </div>
                </div>
                <div className="field">
                  <label>Payment method</label>
                  <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as any)}>
                    <option value="CASH">Cash</option>
                    <option value="ONLINE">Online (Pay_Test)</option>
                  </select>
                </div>

                <div className="slot-grid" style={{ marginBottom: 16 }}>
                  {slots.map((s) => (
                    <button
                      key={s.slot_time}
                      type="button"
                      disabled={!s.available}
                      className={`btn sm ${selectedSlot === s.slot_time ? '' : 'secondary'}`}
                      onClick={() => setSelectedSlot(s.slot_time)}
                    >
                      <span className="mono">{s.label}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="btn"
                  disabled={!bookPatientId || !bookDoctorId || !selectedSlot}
                  onClick={async () => {
                    const pat = patients.find((p) => p.id === bookPatientId);
                    await request('/api/appointments', {
                      method: 'POST',
                      body: JSON.stringify({
                        patient_id: bookPatientId,
                        patient_name: pat?.name,
                        doctor_id: bookDoctorId,
                        slot_time: selectedSlot,
                        payment_method: payMethod,
                        payment_status: payMethod === 'ONLINE' ? 'paid' : 'pending',
                      }),
                    });
                    setSelectedSlot('');
                    notify('ok', 'Appointment booked for patient');
                    loadAll();
                  }}
                >
                  {payMethod === 'ONLINE' ? 'Pay_Test & Book appointment' : 'Book appointment (Cash)'}
                </button>
              </div>
            </div>
          </PortalLayout>
        }
      />

      <Route path="*" element={<Navigate to="/reception/appointments" replace />} />
    </Routes>
  );
}
