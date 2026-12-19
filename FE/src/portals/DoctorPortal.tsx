import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { LayoutDashboard, Plus, Settings, Trash2, Users } from 'lucide-react';
import { NavSection, PortalLayout } from '../components/PortalLayout';
import { LiveMonitor } from '../components/LiveMonitor';
import { PdfModal } from '../components/PdfModal';
import { useAuth } from '../context/AuthContext';
import { buildLabReportPdfUrl, buildPrescriptionPdfUrl } from '../utils/pdf';

const SECTIONS: NavSection[] = [
  {
    title: 'Clinical',
    items: [
      { to: '/doctor/dashboard', label: 'Dashboard & queue', icon: <LayoutDashboard size={16} strokeWidth={1.5} /> },
      { to: '/doctor/patients', label: 'Patients & live monitor', icon: <Users size={16} strokeWidth={1.5} /> },
    ],
  },
  {
    title: 'Practice',
    items: [
      { to: '/doctor/config', label: 'Schedule & fees', icon: <Settings size={16} strokeWidth={1.5} /> },
    ],
  },
];

const AVAILABLE_DEPTS = [
  'Cardiology', 'Neurology', 'Orthopedics', 'Pediatrics',
  'Endocrinology', 'Dermatology', 'Gastroenterology', 'General Medicine',
];

function AppointmentDetailView({
  onPdf,
}: {
  onPdf: (info: { title: string; url: string; filename: string }) => void;
}) {
  const { id } = useParams();
  const { session, request, notify } = useAuth();
  const navigate = useNavigate();

  const [apt, setApt] = useState<any | null>(null);
  const [records, setRecords] = useState<{ prescriptions: any[]; lab_reports: any[] }>({
    prescriptions: [],
    lab_reports: [],
  });
  const [diagnosis, setDiagnosis] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [medicines, setMedicines] = useState([
    { name: '', dosage: '', frequency: '1-0-1', duration: '5 days', instructions: 'After food' },
  ]);

  const load = async () => {
    try {
      const aptRes = await request<{ appointments: any[] }>('/api/appointments');
      const found = aptRes.appointments.find((a) => a.id === id);
      if (!found) return;
      setApt(found);
      const ehr = await request<{ prescriptions: any[]; lab_reports: any[] }>(
        `/api/clinical/${found.patient_id}/ehr`
      );
      const allRx = ehr.prescriptions || [];
      setRecords({
        prescriptions: allRx,
        lab_reports: ehr.lab_reports || [],
      });

      // Pre-fill editor with latest prescription for this appointment if one exists
      const aptRx = allRx.find((rx: any) => rx.appointment_id === found.id);
      if (aptRx) {
        setDiagnosis(aptRx.diagnosis || '');
        setClinicalNotes(aptRx.clinical_notes || '');
        if (Array.isArray(aptRx.medicines) && aptRx.medicines.length > 0) {
          setMedicines(aptRx.medicines);
        }
      }
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  if (!apt) {
    return (
      <PortalLayout portalName="Physician workstation" pageTitle="Consultation" sections={SECTIONS}>
        <div className="empty-state">Loading appointment details...</div>
      </PortalLayout>
    );
  }

  const isCompleted = apt.status === 'completed';

  const savePrescription = async (createNewVersion: boolean) => {
    const cleanMeds = medicines.filter((m) => m.name.trim().length > 0);
    if (!diagnosis.trim() && !clinicalNotes.trim() && cleanMeds.length === 0) {
      return null;
    }
    const res = await request<{ prescription: any }>('/api/clinical/prescriptions/upsert', {
      method: 'POST',
      body: JSON.stringify({
        patient_id: apt.patient_id,
        patient_name: apt.patient_name,
        appointment_id: apt.id,
        diagnosis: diagnosis.trim() || 'General consultation',
        clinical_notes: clinicalNotes,
        medicines: cleanMeds,
        create_new_version: createNewVersion,
      }),
    });
    return res.prescription;
  };

  const handleCheckout = async () => {
    try {
      await savePrescription(false);
      await request(`/api/appointments/${apt.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: 'completed' }),
      });
      notify('ok', 'Checked out and prescription saved');
      load();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  return (
    <PortalLayout
      portalName="Physician workstation"
      pageTitle={`Consultation · ${apt.patient_name}`}
      sections={SECTIONS}
    >
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 500, fontSize: 16 }}>{apt.patient_name}</div>
          <div className="mono" style={{ fontSize: 12, color: '#64748b' }}>
            Patient ID: {apt.patient_id} · {apt.patient_phone ? `Phone: ${apt.patient_phone} · ` : ''}Slot: {apt.slot_time.replace('T', ' ').slice(0, 16)} · Queue #{apt.queue_number}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className={`badge ${isCompleted ? 'success' : 'accent'}`}>{apt.status}</span>
          {apt.status === 'booked' && (
            <button
              type="button"
              className="btn secondary sm"
              onClick={async () => {
                await request(`/api/appointments/${apt.id}/status`, {
                  method: 'POST',
                  body: JSON.stringify({ status: 'checked_in' }),
                });
                load();
              }}
            >
              Check in
            </button>
          )}
          {(apt.status === 'booked' || apt.status === 'checked_in') && (
            <button
              type="button"
              className="btn sm"
              onClick={async () => {
                await request(`/api/appointments/${apt.id}/status`, {
                  method: 'POST',
                  body: JSON.stringify({ status: 'in_consultation' }),
                });
                load();
              }}
            >
              Start consult
            </button>
          )}
          {!isCompleted && (
            <button type="button" className="btn sm" onClick={handleCheckout}>
              Check out & save Rx
            </button>
          )}
          <button type="button" className="btn secondary sm" onClick={() => navigate('/doctor/dashboard')}>
            Back
          </button>
        </div>
      </div>

      {/* Prescription Editor with Doctor Letterhead (auto-saved on checkout; versioned if completed) */}
      <div className="card">
        <div
          style={{
            borderTop: '4px solid #0f766e',
            paddingTop: 16,
            marginBottom: 18,
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>{session?.user.name}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              {session?.user.department || 'Consulting Physician'} · Tenant: {session?.user.tenant_id}
            </div>
          </div>
          <div style={{ textAlign: 'right', fontSize: 12, color: '#64748b' }}>
            <div>Date: {new Date().toLocaleDateString()}</div>
            <div className="mono">Patient: {apt.patient_name}</div>
          </div>
        </div>

        <div className="field">
          <label>Primary diagnosis</label>
          <input
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
            placeholder="e.g. Acute Viral Pharyngitis"
          />
        </div>

        <div className="field">
          <label>Clinical notes & advice</label>
          <textarea
            rows={5}
            value={clinicalNotes}
            onChange={(e) => setClinicalNotes(e.target.value)}
            placeholder="Write detailed clinical findings, vitals summary, diet/lifestyle advice, and follow-up instructions..."
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <label style={{ fontSize: 12, fontWeight: 500, color: '#475569' }}>
              Medicines table
            </label>
            <button
              type="button"
              className="btn secondary sm"
              onClick={() =>
                setMedicines([
                  ...medicines,
                  { name: '', dosage: '', frequency: '1-0-1', duration: '5 days', instructions: 'After food' },
                ])
              }
            >
              <Plus size={14} strokeWidth={1.5} />
              <span>Add medicine row</span>
            </button>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Medicine name</th>
                  <th>Dosage</th>
                  <th>Frequency</th>
                  <th>Duration</th>
                  <th>Instructions</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {medicines.map((m, idx) => (
                  <tr key={idx}>
                    <td>
                      <input
                        value={m.name}
                        onChange={(e) => {
                          const next = [...medicines];
                          next[idx].name = e.target.value;
                          setMedicines(next);
                        }}
                        placeholder="Paracetamol 500mg"
                      />
                    </td>
                    <td>
                      <input
                        value={m.dosage}
                        onChange={(e) => {
                          const next = [...medicines];
                          next[idx].dosage = e.target.value;
                          setMedicines(next);
                        }}
                        placeholder="1 tab"
                      />
                    </td>
                    <td>
                      <input
                        value={m.frequency}
                        onChange={(e) => {
                          const next = [...medicines];
                          next[idx].frequency = e.target.value;
                          setMedicines(next);
                        }}
                        placeholder="1-0-1"
                      />
                    </td>
                    <td>
                      <input
                        value={m.duration}
                        onChange={(e) => {
                          const next = [...medicines];
                          next[idx].duration = e.target.value;
                          setMedicines(next);
                        }}
                        placeholder="5 days"
                      />
                    </td>
                    <td>
                      <input
                        value={m.instructions}
                        onChange={(e) => {
                          const next = [...medicines];
                          next[idx].instructions = e.target.value;
                          setMedicines(next);
                        }}
                        placeholder="After food"
                      />
                    </td>
                    <td>
                      {medicines.length > 1 && (
                        <button
                          type="button"
                          className="btn secondary sm"
                          onClick={() => setMedicines(medicines.filter((_, i) => i !== idx))}
                        >
                          <Trash2 size={14} strokeWidth={1.5} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <span style={{ fontSize: 12, color: '#64748b' }}>
            {isCompleted
              ? 'This appointment is completed. Saving an edit creates a new version in prescription history.'
              : 'Prescription is saved automatically when you click Check out & save Rx above.'}
          </span>
          {isCompleted ? (
            <button
              type="button"
              className="btn"
              onClick={async () => {
                const rx = await savePrescription(true);
                if (rx) {
                  notify('ok', `Saved as prescription version v${rx.version}`);
                  load();
                }
              }}
            >
              Save as new prescription version
            </button>
          ) : (
            <button
              type="button"
              className="btn secondary"
              onClick={async () => {
                const rx = await savePrescription(false);
                if (rx) {
                  notify('ok', 'Prescription draft updated');
                  load();
                }
              }}
            >
              Update draft
            </button>
          )}
        </div>
      </div>

      {/* Patient Prescription History & Lab Reports */}
      <div className="equal-grid">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Prescription history ({records.prescriptions.length})</h2>
          </div>
          {records.prescriptions.length === 0 ? (
            <div className="empty-state">No prescriptions recorded yet</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Ver</th><th>Diagnosis</th><th>PDF</th></tr></thead>
                <tbody>
                  {records.prescriptions.map((rx) => (
                    <tr key={rx.id}>
                      <td className="mono">{new Date(rx.created_at).toLocaleDateString()}</td>
                      <td className="mono">v{rx.version || 1}</td>
                      <td>{rx.diagnosis}</td>
                      <td>
                        <button
                          type="button"
                          className="btn secondary sm"
                          onClick={() =>
                            onPdf({
                              title: `Prescription v${rx.version || 1} — ${rx.patient_name}`,
                              url: buildPrescriptionPdfUrl(rx),
                              filename: `prescription-${rx.id}-v${rx.version || 1}.pdf`,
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

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Lab reports ({records.lab_reports.length})</h2>
          </div>
          {records.lab_reports.length === 0 ? (
            <div className="empty-state">No completed lab reports</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Test</th><th>Summary</th><th>PDF</th></tr></thead>
                <tbody>
                  {records.lab_reports.map((rep) => (
                    <tr key={rep.id}>
                      <td>{rep.test_name}</td>
                      <td>{rep.result_summary}</td>
                      <td>
                        <button
                          type="button"
                          className="btn secondary sm"
                          onClick={() =>
                            onPdf({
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
      </div>
    </PortalLayout>
  );
}

export function DoctorPortal() {
  const { session, request, notify } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [appointments, setAppointments] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [patientQuery, setPatientQuery] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<any | null>(null);
  const [patientRecords, setPatientRecords] = useState<{ prescriptions: any[]; lab_reports: any[] }>({
    prescriptions: [],
    lab_reports: [],
  });
  const [pdfView, setPdfView] = useState<{ title: string; url: string; filename: string } | null>(null);

  // Doctor config state
  const [departments, setDepartments] = useState<string[]>(['Cardiology']);
  const [fee, setFee] = useState(500);
  const [dailyLimit, setDailyLimit] = useState(20);
  const [slotsText, setSlotsText] = useState('09:00, 09:30, 10:00, 10:30, 11:00, 14:00, 14:30, 15:00');
  const [holidaysText, setHolidaysText] = useState('');

  const loadBase = async () => {
    try {
      const [apts, pats, docs] = await Promise.all([
        request<{ appointments: any[] }>('/api/appointments'),
        request<{ patients: any[] }>('/api/patients'),
        request<{ doctors: any[] }>('/api/doctors'),
      ]);
      setAppointments(apts.appointments);
      setPatients(pats.patients);
      const self = docs.doctors.find((d) => d.id === session?.user.id);
      if (self) {
        setFee(self.consultation_fee || 500);
        setDailyLimit(self.daily_limit || 20);
        if (Array.isArray(self.departments) && self.departments.length > 0) {
          setDepartments(self.departments);
        } else if (self.department) {
          setDepartments(self.department.split(',').map((s: string) => s.trim()).filter(Boolean));
        }
        if (Array.isArray(self.slots)) setSlotsText(self.slots.join(', '));
        if (Array.isArray(self.holidays)) setHolidaysText(self.holidays.join(', '));
      }
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    loadBase();
  }, [location.pathname]);

  const openPatient = async (p: any) => {
    setSelectedPatient(p);
    try {
      const ehr = await request<{ prescriptions: any[]; lab_reports: any[] }>(`/api/clinical/${p.id}/ehr`);
      setPatientRecords({
        prescriptions: ehr.prescriptions || [],
        lab_reports: ehr.lab_reports || [],
      });
    } catch {
      setPatientRecords({ prescriptions: [], lab_reports: [] });
    }
  };

  const pendingApts = appointments.filter((a) => a.status !== 'completed' && a.status !== 'cancelled');
  const completedApts = appointments.filter((a) => a.status === 'completed');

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
          path="dashboard"
          element={
            <PortalLayout portalName="Physician workstation" pageTitle="Doctor dashboard" sections={SECTIONS}>
              <div className="stats-row">
                <div className="stat-card">
                  <div className="stat-label">Pending / active</div>
                  <div className="stat-value">{pendingApts.length}</div>
                  <div className="stat-meta">Awaiting consultation</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Checked in / in consult</div>
                  <div className="stat-value">
                    {pendingApts.filter((a) => a.status === 'checked_in' || a.status === 'in_consultation').length}
                  </div>
                  <div className="stat-meta">Active now</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Completed</div>
                  <div className="stat-value">{completedApts.length}</div>
                  <div className="stat-meta">Checked out</div>
                </div>
              </div>

              {/* Pending Appointments Table */}
              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">Pending appointments ({pendingApts.length})</h2>
                    <p className="card-subtitle">Click any row to open consultation, check in, and check out</p>
                  </div>
                </div>
                {pendingApts.length === 0 ? (
                  <div className="empty-state">No pending appointments</div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>Queue</th><th>Patient</th><th>Phone</th><th>Slot</th><th>Payment</th><th>Status</th><th></th></tr>
                      </thead>
                      <tbody>
                        {pendingApts.map((a) => (
                          <tr
                            key={a.id}
                            style={{ cursor: 'pointer' }}
                            onClick={() => navigate(`/doctor/appointments/${a.id}`)}
                          >
                            <td className="mono">#{a.queue_number}</td>
                            <td style={{ fontWeight: 500 }}>{a.patient_name}</td>
                            <td className="mono">{a.patient_phone || '—'}</td>
                            <td className="mono">{a.slot_time.replace('T', ' ').slice(0, 16)}</td>
                            <td><span className={`badge ${a.payment_status === 'paid' ? 'success' : 'warn'}`}>{a.payment_status}</span></td>
                            <td><span className="badge accent">{a.status}</span></td>
                            <td>
                              <button type="button" className="btn secondary sm">Open</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Completed Appointments Table (Separate) */}
              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">Completed appointments ({completedApts.length})</h2>
                    <p className="card-subtitle">Open to review or edit prescription (saves as next version in history)</p>
                  </div>
                </div>
                {completedApts.length === 0 ? (
                  <div className="empty-state">No completed appointments yet</div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>Queue</th><th>Patient</th><th>Phone</th><th>Slot</th><th>Status</th><th></th></tr>
                      </thead>
                      <tbody>
                        {completedApts.map((a) => (
                          <tr
                            key={a.id}
                            style={{ cursor: 'pointer' }}
                            onClick={() => navigate(`/doctor/appointments/${a.id}`)}
                          >
                            <td className="mono">#{a.queue_number}</td>
                            <td style={{ fontWeight: 500 }}>{a.patient_name}</td>
                            <td className="mono">{a.patient_phone || '—'}</td>
                            <td className="mono">{a.slot_time.replace('T', ' ').slice(0, 16)}</td>
                            <td><span className="badge success">{a.status}</span></td>
                            <td>
                              <button type="button" className="btn secondary sm">View / edit Rx</button>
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
          path="appointments/:id"
          element={<AppointmentDetailView onPdf={(info) => setPdfView(info)} />}
        />

        <Route
          path="patients"
          element={
            <PortalLayout portalName="Physician workstation" pageTitle="Patients & live health monitoring" sections={SECTIONS}>
              <div className="split-grid">
                <div className="card">
                  <div className="card-header">
                    <h2 className="card-title">Search patients</h2>
                    <input
                      style={{ width: 250 }}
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
                        <thead><tr><th>Patient ID</th><th>Name</th><th>Phone</th><th></th></tr></thead>
                        <tbody>
                          {patients
                            .filter((p) =>
                              !patientQuery ||
                              (p.phone || '').toLowerCase().includes(patientQuery.toLowerCase()) ||
                              p.id.toLowerCase().includes(patientQuery.toLowerCase()) ||
                              p.name.toLowerCase().includes(patientQuery.toLowerCase())
                            )
                            .map((p) => (
                              <tr key={p.id}>
                                <td className="mono">{p.id}</td>
                                <td>{p.name}</td>
                                <td className="mono">{p.phone || '—'}</td>
                                <td>
                                  <button type="button" className="btn secondary sm" onClick={() => openPatient(p)}>
                                    Open profile
                                  </button>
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
                    <h2 className="card-title">
                      {selectedPatient ? `${selectedPatient.name} — Documents` : 'Select a patient'}
                    </h2>
                  </div>
                  {!selectedPatient ? (
                    <div className="empty-state">Select a patient from the directory to view reports and live vitals</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 500, color: '#475569', marginBottom: 8 }}>
                          Prescriptions ({patientRecords.prescriptions.length})
                        </div>
                        {patientRecords.prescriptions.length === 0 ? (
                          <div className="empty-state" style={{ padding: 16 }}>No prescriptions recorded</div>
                        ) : (
                          <div className="table-wrap">
                            <table>
                              <thead>
                                <tr><th>Date</th><th>Ver</th><th>Diagnosis</th><th>PDF</th></tr>
                              </thead>
                              <tbody>
                                {patientRecords.prescriptions.map((rx) => (
                                  <tr key={rx.id}>
                                    <td className="mono">{new Date(rx.created_at).toLocaleDateString()}</td>
                                    <td className="mono">v{rx.version || 1}</td>
                                    <td>{rx.diagnosis}</td>
                                    <td>
                                      <button
                                        type="button"
                                        className="btn secondary sm"
                                        onClick={() =>
                                          setPdfView({
                                            title: `Prescription v${rx.version || 1} — ${selectedPatient.name}`,
                                            url: buildPrescriptionPdfUrl(rx),
                                            filename: `rx-${rx.id}.pdf`,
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

                      <div>
                        <div style={{ fontSize: 12, fontWeight: 500, color: '#475569', marginBottom: 8 }}>
                          Lab reports ({patientRecords.lab_reports.length})
                        </div>
                        {patientRecords.lab_reports.length === 0 ? (
                          <div className="empty-state" style={{ padding: 16 }}>No completed lab reports</div>
                        ) : (
                          <div className="table-wrap">
                            <table>
                              <thead>
                                <tr><th>Test</th><th>Summary</th><th>PDF</th></tr>
                              </thead>
                              <tbody>
                                {patientRecords.lab_reports.map((rep) => (
                                  <tr key={rep.id}>
                                    <td>{rep.test_name}</td>
                                    <td>{rep.result_summary}</td>
                                    <td>
                                      <button
                                        type="button"
                                        className="btn secondary sm"
                                        onClick={() =>
                                          setPdfView({
                                            title: `Lab Report — ${rep.test_name}`,
                                            url: buildLabReportPdfUrl(rep),
                                            filename: `lab-${rep.id}.pdf`,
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
                    </div>
                  )}
                </div>
              </div>

              {selectedPatient && <LiveMonitor patientId={selectedPatient.id} />}
            </PortalLayout>
          }
        />

        <Route
          path="config"
          element={
            <PortalLayout portalName="Physician workstation" pageTitle="Schedule & fee configuration" sections={SECTIONS}>
              <div className="card" style={{ maxWidth: 640 }}>
                <div className="card-header">
                  <div>
                    <h2 className="card-title">Consultation settings</h2>
                    <p className="card-subtitle">Patients see these departments, slots, and fees when booking</p>
                  </div>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await request(`/api/doctors/${session?.user.id}`, {
                      method: 'PUT',
                      body: JSON.stringify({
                        departments,
                        consultation_fee: Number(fee),
                        daily_limit: Number(dailyLimit),
                        slots: slotsText.split(',').map((s) => s.trim()).filter(Boolean),
                        holidays: holidaysText.split(',').map((s) => s.trim()).filter(Boolean),
                      }),
                    });
                    notify('ok', 'Doctor schedule & departments saved');
                  }}
                >
                  <div className="field">
                    <label>Departments (select one or more)</label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {AVAILABLE_DEPTS.map((dept) => {
                        const selected = departments.includes(dept);
                        return (
                          <button
                            key={dept}
                            type="button"
                            className={`btn sm ${selected ? '' : 'secondary'}`}
                            onClick={() => {
                              if (selected && departments.length > 1) {
                                setDepartments(departments.filter((d) => d !== dept));
                              } else if (!selected) {
                                setDepartments([...departments, dept]);
                              }
                            }}
                          >
                            {dept}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="equal-grid" style={{ gap: 12, marginBottom: 0 }}>
                    <div className="field">
                      <label>Consultation fee (INR)</label>
                      <input type="number" min={100} value={fee} onChange={(e) => setFee(Number(e.target.value))} />
                    </div>
                    <div className="field">
                      <label>Max appointments per day</label>
                      <input type="number" min={1} max={100} value={dailyLimit} onChange={(e) => setDailyLimit(Number(e.target.value))} />
                    </div>
                  </div>
                  <div className="field">
                    <label>Available time slots (comma-separated HH:MM)</label>
                    <input className="mono" value={slotsText} onChange={(e) => setSlotsText(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Holidays / leave dates (comma-separated YYYY-MM-DD)</label>
                    <input className="mono" value={holidaysText} onChange={(e) => setHolidaysText(e.target.value)} placeholder="2026-12-25, 2026-12-31" />
                  </div>
                  <button className="btn" type="submit">Save configuration</button>
                </form>
              </div>
            </PortalLayout>
          }
        />

        <Route path="*" element={<Navigate to="/doctor/dashboard" replace />} />
      </Routes>
    </>
  );
}
