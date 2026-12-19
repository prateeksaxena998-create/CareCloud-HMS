import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Activity, Calendar, FileText, FlaskConical, LayoutDashboard } from 'lucide-react';
import { NavSection, PortalLayout } from '../components/PortalLayout';
import { GlobalSearch } from '../components/GlobalSearch';
import { LiveMonitor } from '../components/LiveMonitor';
import { PdfModal } from '../components/PdfModal';
import { useAuth } from '../context/AuthContext';
import { buildLabReportPdfUrl, buildPrescriptionPdfUrl } from '../utils/pdf';

const SECTIONS: NavSection[] = [
  {
    title: 'Care',
    items: [
      { to: '/patient/overview', label: 'Overview', icon: <LayoutDashboard size={16} strokeWidth={1.5} /> },
      { to: '/patient/appointments', label: 'Book appointment', icon: <Calendar size={16} strokeWidth={1.5} /> },
      { to: '/patient/labs', label: 'Lab tests', icon: <FlaskConical size={16} strokeWidth={1.5} /> },
    ],
  },
  {
    title: 'Records & monitoring',
    items: [
      { to: '/patient/records', label: 'Health records', icon: <FileText size={16} strokeWidth={1.5} /> },
      { to: '/patient/monitoring', label: 'Live monitoring', icon: <Activity size={16} strokeWidth={1.5} /> },
    ],
  },
];

export function PatientPortal() {
  const { session, request, switchHospital, notify } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [hospitals, setHospitals] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [slotDate, setSlotDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slotsInfo, setSlotsInfo] = useState<{ slots: any[]; fee: number; is_holiday?: boolean; limit_reached?: boolean }>({ slots: [], fee: 500 });
  const [selectedSlot, setSelectedSlot] = useState('');
  const [visitMode, setVisitMode] = useState<'in_person' | 'telehealth'>('in_person');
  const [aptPayMethod, setAptPayMethod] = useState<'CASH' | 'ONLINE'>('ONLINE');

  const [appointments, setAppointments] = useState<any[]>([]);
  const [labCatalog, setLabCatalog] = useState<any[]>([]);
  const [labOrders, setLabOrders] = useState<any[]>([]);
  const [labFilter, setLabFilter] = useState('');
  const [labPayMethod, setLabPayMethod] = useState<'CASH' | 'ONLINE'>('ONLINE');

  const [records, setRecords] = useState<{ prescriptions: any[]; lab_reports: any[] }>({
    prescriptions: [],
    lab_reports: [],
  });
  const [recordsTab, setRecordsTab] = useState<'prescriptions' | 'labs'>('prescriptions');
  const [pdfView, setPdfView] = useState<{ title: string; url: string; filename: string } | null>(null);
  const [patientRecordId, setPatientRecordId] = useState('');

  const loadAll = async () => {
    if (!session) return;
    try {
      const [hosps, docs, apts, cat, orders, pats] = await Promise.all([
        request<{ tenants: any[] }>('/api/tenants/public'),
        request<{ doctors: any[] }>(`/api/doctors/public?tenant_id=${session.user.tenant_id}`),
        request<{ appointments: any[] }>('/api/appointments'),
        request<{ tests: any[] }>(`/api/lab/catalog?tenant_id=${session.user.tenant_id}`),
        request<{ lab_orders: any[] }>('/api/lab/orders'),
        request<{ patients: any[] }>('/api/patients'),
      ]);
      setHospitals(hosps.tenants);
      setDoctors(docs.doctors);
      if (!selectedDoctorId && docs.doctors[0]) setSelectedDoctorId(docs.doctors[0].id);
      setAppointments(apts.appointments);
      setLabCatalog(cat.tests);
      setLabOrders(orders.lab_orders);

      const ownPat = pats.patients[0];
      const pid = ownPat?.id || session.user.id;
      setPatientRecordId(pid);

      const ehr = await request<{ prescriptions: any[]; lab_reports: any[] }>(`/api/clinical/${pid}/ehr`);
      setRecords({
        prescriptions: ehr.prescriptions || [],
        lab_reports: ehr.lab_reports || [],
      });
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, [session?.user.tenant_id, location.pathname]);

  useEffect(() => {
    if (!selectedDoctorId) return;
    request<any>(`/api/appointments/slots?doctor_id=${selectedDoctorId}&date=${slotDate}`)
      .then((res) => setSlotsInfo(res))
      .catch(() => {});
  }, [selectedDoctorId, slotDate, session?.user.tenant_id]);

  const hospitalSwitcher = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{ width: 260 }}>
        <GlobalSearch
          onSelectHospital={async (h) => {
            await switchHospital(h.id);
          }}
          onSelectDoctor={async (d) => {
            if (d.tenant_id !== session?.user.tenant_id) {
              await switchHospital(d.tenant_id);
            }
            setSelectedDoctorId(d.id);
            navigate('/patient/appointments');
          }}
          onSelectLabTest={(t) => {
            setLabFilter(t.name);
            navigate('/patient/labs');
          }}
        />
      </div>
      <select
        style={{ width: 210 }}
        value={session?.user.tenant_id || ''}
        onChange={(e) => switchHospital(e.target.value)}
        aria-label="Active hospital"
      >
        {hospitals.map((h) => (
          <option key={h.id} value={h.id}>
            {h.name} ({h.city})
          </option>
        ))}
      </select>
    </div>
  );

  const bookAppointment = async (markPaid: boolean) => {
    if (!selectedDoctorId || !selectedSlot) return;
    try {
      await request('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          doctor_id: selectedDoctorId,
          slot_time: selectedSlot,
          mode: visitMode,
          payment_method: markPaid ? 'ONLINE' : aptPayMethod,
          payment_status: markPaid ? 'paid' : 'pending',
        }),
      });
      setSelectedSlot('');
      notify('ok', markPaid ? 'Appointment booked and paid (Pay_Test)' : 'Appointment booked (Cash at desk)');
      loadAll();
      request<any>(`/api/appointments/slots?doctor_id=${selectedDoctorId}&date=${slotDate}`)
        .then((res) => setSlotsInfo(res));
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const bookLabTest = async (test: any, markPaid: boolean) => {
    try {
      await request('/api/lab/orders', {
        method: 'POST',
        body: JSON.stringify({
          test_id: test.id,
          payment_method: markPaid ? 'ONLINE' : labPayMethod,
          payment_status: markPaid ? 'paid' : 'pending',
        }),
      });
      notify('ok', markPaid ? `${test.name} booked & paid (Pay_Test)` : `${test.name} booked (Cash)`);
      loadAll();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const upcoming = appointments.filter((a) => a.status !== 'cancelled' && a.status !== 'completed');

  return (
    <>
      <PdfModal
        title={pdfView?.title || ''}
        pdfUrl={pdfView?.url || null}
        filename={pdfView?.filename || 'document.pdf'}
        onClose={() => setPdfView(null)}
      />

      <Routes>
        <Route
          path="overview"
          element={
            <PortalLayout portalName="Patient portal" pageTitle="Overview" sections={SECTIONS} topbarExtra={hospitalSwitcher}>
              <div className="stats-row">
                <div className="stat-card">
                  <div className="stat-label">Patient ID</div>
                  <div className="stat-value mono" style={{ fontSize: 18 }}>{patientRecordId || '—'}</div>
                  <div className="stat-meta">Active hospital: {session?.user.tenant_id}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Upcoming consultations</div>
                  <div className="stat-value">{upcoming.length}</div>
                  <div className="stat-meta">Scheduled visits</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Prescriptions</div>
                  <div className="stat-value">{records.prescriptions.length}</div>
                  <div className="stat-meta">Available as PDF</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Lab reports</div>
                  <div className="stat-value">{records.lab_reports.length}</div>
                  <div className="stat-meta">Completed diagnostics</div>
                </div>
              </div>

              <div className="split-grid">
                <div className="card">
                  <div className="card-header">
                    <h2 className="card-title">Upcoming appointments</h2>
                    <button type="button" className="btn secondary sm" onClick={() => navigate('/patient/appointments')}>
                      Book new
                    </button>
                  </div>
                  {upcoming.length === 0 ? (
                    <div className="empty-state">No upcoming appointments</div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead><tr><th>Doctor</th><th>Time</th><th>Payment</th><th>Status</th></tr></thead>
                        <tbody>
                          {upcoming.map((a) => (
                            <tr key={a.id}>
                              <td>{a.doctor_name} <span style={{ color: '#64748b', fontSize: 12 }}>({a.department})</span></td>
                              <td className="mono">{a.slot_time.replace('T', ' ').slice(0, 16)}</td>
                              <td><span className={`badge ${a.payment_status === 'paid' ? 'success' : 'warn'}`}>{a.payment_method} · {a.payment_status}</span></td>
                              <td><span className="badge accent">{a.status}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="card">
                  <div className="card-header">
                    <h2 className="card-title">Recent lab bookings</h2>
                    <button type="button" className="btn secondary sm" onClick={() => navigate('/patient/labs')}>
                      Book lab test
                    </button>
                  </div>
                  {labOrders.length === 0 ? (
                    <div className="empty-state">No lab tests booked</div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead><tr><th>Test</th><th>Status</th><th>Payment</th></tr></thead>
                        <tbody>
                          {labOrders.slice(0, 5).map((o) => (
                            <tr key={o.id}>
                              <td>{o.test_name}</td>
                              <td><span className={`badge ${o.status === 'completed' ? 'success' : 'warn'}`}>{o.status}</span></td>
                              <td><span className="badge">{o.payment_status}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </PortalLayout>
          }
        />

        <Route
          path="appointments"
          element={
            <PortalLayout portalName="Patient portal" pageTitle="Book appointment" sections={SECTIONS} topbarExtra={hospitalSwitcher}>
              <div className="split-grid">
                <div className="card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">Select doctor & time slot</h2>
                      <p className="card-subtitle">Slots and fees are configured by the physician</p>
                    </div>
                  </div>

                  {doctors.length === 0 ? (
                    <div className="empty-state">
                      No approved doctors available in this hospital yet. Ask the Hospital Admin to approve a registered doctor.
                    </div>
                  ) : (
                    <>
                      <div className="equal-grid" style={{ gap: 12, marginBottom: 14 }}>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label>Doctor</label>
                          <select value={selectedDoctorId} onChange={(e) => { setSelectedDoctorId(e.target.value); setSelectedSlot(''); }}>
                            {doctors.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name} — {d.department} (₹{d.consultation_fee || 500})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label>Date</label>
                          <input type="date" value={slotDate} onChange={(e) => { setSlotDate(e.target.value); setSelectedSlot(''); }} />
                        </div>
                      </div>

                      <div className="equal-grid" style={{ gap: 12, marginBottom: 16 }}>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label>Visit mode</label>
                          <select value={visitMode} onChange={(e) => setVisitMode(e.target.value as any)}>
                            <option value="in_person">In-person consultation</option>
                            <option value="telehealth">Telehealth video</option>
                          </select>
                        </div>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label>Payment method</label>
                          <select value={aptPayMethod} onChange={(e) => setAptPayMethod(e.target.value as any)}>
                            <option value="ONLINE">Online / Card (Pay_Test)</option>
                            <option value="CASH">Cash at reception desk</option>
                          </select>
                        </div>
                      </div>

                      {slotsInfo.is_holiday ? (
                        <div className="notice error">Doctor is on holiday on {slotDate}</div>
                      ) : slotsInfo.limit_reached ? (
                        <div className="notice error">Doctor's daily appointment limit reached for {slotDate}</div>
                      ) : (
                        <div className="slot-grid" style={{ marginBottom: 16 }}>
                          {slotsInfo.slots.map((s) => (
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
                      )}

                      {selectedSlot && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, borderTop: '1px solid rgba(15,23,42,0.08)' }}>
                          <div>
                            <div style={{ fontSize: 12, color: '#64748b' }}>Consultation fee</div>
                            <div className="mono" style={{ fontSize: 18, fontWeight: 500 }}>₹{slotsInfo.fee}</div>
                          </div>
                          <div style={{ display: 'flex', gap: 8 }}>
                            {aptPayMethod === 'CASH' ? (
                              <button type="button" className="btn" onClick={() => bookAppointment(false)}>
                                Confirm (Pay cash at desk)
                              </button>
                            ) : (
                              <button type="button" className="btn" onClick={() => bookAppointment(true)}>
                                Pay_Test (₹{slotsInfo.fee}) & Book
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="card">
                  <div className="card-header">
                    <h2 className="card-title">Appointment history</h2>
                  </div>
                  {appointments.length === 0 ? (
                    <div className="empty-state">No appointments yet</div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead><tr><th>Doctor</th><th>Time</th><th>Payment</th><th>Status</th></tr></thead>
                        <tbody>
                          {appointments.map((a) => (
                            <tr key={a.id}>
                              <td>{a.doctor_name}</td>
                              <td className="mono">{a.slot_time.replace('T', ' ').slice(0, 16)}</td>
                              <td><span className={`badge ${a.payment_status === 'paid' ? 'success' : 'warn'}`}>{a.payment_method} · {a.payment_status}</span></td>
                              <td><span className="badge">{a.status}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </PortalLayout>
          }
        />

        <Route
          path="labs"
          element={
            <PortalLayout portalName="Patient portal" pageTitle="Book diagnostic lab tests" sections={SECTIONS} topbarExtra={hospitalSwitcher}>
              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">Diagnostic test catalog ({labCatalog.length} tests)</h2>
                    <p className="card-subtitle">Select payment method and book directly</p>
                  </div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <select style={{ width: 190 }} value={labPayMethod} onChange={(e) => setLabPayMethod(e.target.value as any)}>
                      <option value="ONLINE">Online (Pay_Test)</option>
                      <option value="CASH">Cash at lab desk</option>
                    </select>
                    <input
                      style={{ width: 220 }}
                      value={labFilter}
                      onChange={(e) => setLabFilter(e.target.value)}
                      placeholder="Filter tests..."
                    />
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Test & parameters</th><th>Category</th><th>Sample</th><th className="num-col">Price</th><th>Action</th></tr>
                    </thead>
                    <tbody>
                      {labCatalog
                        .filter((t) => !labFilter || t.name.toLowerCase().includes(labFilter.toLowerCase()) || t.category.toLowerCase().includes(labFilter.toLowerCase()))
                        .map((t) => (
                          <tr key={t.id}>
                            <td>
                              <div style={{ fontWeight: 500 }}>{t.name}</div>
                              <div style={{ fontSize: 12, color: '#64748b' }}>
                                {(t.parameters || []).map((p: any) => p.name).join(', ')}
                              </div>
                            </td>
                            <td><span className="badge">{t.category}</span></td>
                            <td style={{ fontSize: 12, color: '#475569' }}>{t.sample_type} · {t.turnaround_hours}h</td>
                            <td className="num-col mono">₹{t.price}</td>
                            <td>
                              {labPayMethod === 'ONLINE' ? (
                                <button type="button" className="btn sm" onClick={() => bookLabTest(t, true)}>
                                  Pay_Test & Book
                                </button>
                              ) : (
                                <button type="button" className="btn secondary sm" onClick={() => bookLabTest(t, false)}>
                                  Book (Cash)
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </PortalLayout>
          }
        />

        <Route
          path="records"
          element={
            <PortalLayout portalName="Patient portal" pageTitle="Health records" sections={SECTIONS} topbarExtra={hospitalSwitcher}>
              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">Categorized medical documents</h2>
                    <p className="card-subtitle">View and download doctor prescriptions and lab reports as PDF</p>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className={`btn sm ${recordsTab === 'prescriptions' ? '' : 'secondary'}`}
                      onClick={() => setRecordsTab('prescriptions')}
                    >
                      Prescriptions ({records.prescriptions.length})
                    </button>
                    <button
                      type="button"
                      className={`btn sm ${recordsTab === 'labs' ? '' : 'secondary'}`}
                      onClick={() => setRecordsTab('labs')}
                    >
                      Lab reports ({records.lab_reports.length})
                    </button>
                  </div>
                </div>

                {recordsTab === 'prescriptions' ? (
                  records.prescriptions.length === 0 ? (
                    <div className="empty-state">No doctor prescriptions recorded yet</div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead><tr><th>Date</th><th>Doctor</th><th>Department</th><th>Diagnosis</th><th>Medicines</th><th>PDF</th></tr></thead>
                        <tbody>
                          {records.prescriptions.map((rx) => (
                            <tr key={rx.id}>
                              <td className="mono">{new Date(rx.created_at).toLocaleDateString()}</td>
                              <td>{rx.doctor_name}</td>
                              <td>{rx.doctor_department}</td>
                              <td>{rx.diagnosis}</td>
                              <td className="mono">{rx.medicines?.length || 0} items</td>
                              <td>
                                <button
                                  type="button"
                                  className="btn sm"
                                  onClick={() =>
                                    setPdfView({
                                      title: `Prescription — ${rx.doctor_name}`,
                                      url: buildPrescriptionPdfUrl(rx),
                                      filename: `prescription-${rx.id}.pdf`,
                                    })
                                  }
                                >
                                  View PDF
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : records.lab_reports.length === 0 ? (
                  <div className="empty-state">No completed lab reports yet</div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Completed date</th><th>Test name</th><th>Category</th><th>Summary</th><th>PDF</th></tr></thead>
                      <tbody>
                        {records.lab_reports.map((rep) => (
                          <tr key={rep.id}>
                            <td className="mono">{rep.completed_at ? new Date(rep.completed_at).toLocaleDateString() : '—'}</td>
                            <td>{rep.test_name}</td>
                            <td><span className="badge">{rep.category}</span></td>
                            <td>{rep.result_summary}</td>
                            <td>
                              <button
                                type="button"
                                className="btn sm"
                                onClick={() =>
                                  setPdfView({
                                    title: `Lab Report — ${rep.test_name}`,
                                    url: buildLabReportPdfUrl(rep),
                                    filename: `lab-report-${rep.id}.pdf`,
                                  })
                                }
                              >
                                View PDF
                              </button>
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

        <Route
          path="monitoring"
          element={
            <PortalLayout portalName="Patient portal" pageTitle="Live health monitoring" sections={SECTIONS} topbarExtra={hospitalSwitcher}>
              <LiveMonitor patientId={patientRecordId} />
            </PortalLayout>
          }
        />

        <Route path="*" element={<Navigate to="/patient/overview" replace />} />
      </Routes>
    </>
  );
}
