import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { CheckCircle2, ClipboardList, FlaskConical } from 'lucide-react';
import { NavSection, PortalLayout } from '../components/PortalLayout';
import { PdfModal } from '../components/PdfModal';
import { useAuth } from '../context/AuthContext';
import { buildLabReportPdfUrl } from '../utils/pdf';

const SECTIONS: NavSection[] = [
  {
    title: 'Orders',
    items: [
      { to: '/lab/pending', label: 'Pending orders', icon: <ClipboardList size={16} strokeWidth={1.5} /> },
      { to: '/lab/completed', label: 'Completed orders', icon: <CheckCircle2 size={16} strokeWidth={1.5} /> },
    ],
  },
  {
    title: 'Catalog & billing',
    items: [
      { to: '/lab/catalog', label: 'Lab tests & pricing', icon: <FlaskConical size={16} strokeWidth={1.5} /> },
    ],
  },
];

export function LabPortal() {
  const { session, request, notify } = useAuth();
  const location = useLocation();
  const [orders, setOrders] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState('');
  const [presignInfo, setPresignInfo] = useState<any | null>(null);
  const [pdfView, setPdfView] = useState<{ title: string; url: string; filename: string } | null>(null);
  const [orderQuery, setOrderQuery] = useState('');

  // Add / Edit test state
  const [editingTest, setEditingTest] = useState<any | null>(null);
  const [testForm, setTestForm] = useState({
    name: '',
    category: 'Biochemistry',
    price: 500,
    sample_type: 'Serum',
    turnaround_hours: 6,
    description: '',
    parametersText: 'Parameter 1 | unit | normal range',
  });

  const loadAll = async () => {
    try {
      const [ord, cat] = await Promise.all([
        request<{ lab_orders: any[] }>('/api/lab/orders'),
        request<{ tests: any[] }>(`/api/lab/catalog?tenant_id=${session?.user.tenant_id || 'hosp_A'}`),
      ]);
      setOrders(ord.lab_orders);
      setCatalog(cat.tests);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, [location.pathname]);

  const matchesOrder = (o: any) => {
    const q = orderQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      (o.patient_phone || '').toLowerCase().includes(q) ||
      (o.patient_id || '').toLowerCase().includes(q) ||
      (o.patient_name || '').toLowerCase().includes(q) ||
      (o.test_name || '').toLowerCase().includes(q)
    );
  };
  const pendingOrders = orders.filter((o) => o.status === 'ordered' && matchesOrder(o));
  const completedOrders = orders.filter((o) => o.status === 'completed' && matchesOrder(o));
  const totalLabBilling = orders.reduce((s, o) => s + Number(o.price || 0), 0);

  const selectOrderForEntry = (order: any) => {
    setSelectedOrder(order);
    setSummary('');
    setPresignInfo(null);
    const testDef = catalog.find((t) => t.id === order.test_id || t.name === order.test_name);
    const initial: Record<string, string> = {};
    for (const p of testDef?.parameters || []) {
      initial[p.name] = '';
    }
    setParamValues(initial);
  };

  const selectedTestDef = selectedOrder
    ? catalog.find((t) => t.id === selectedOrder.test_id || t.name === selectedOrder.test_name)
    : null;

  return (
    <>
      <PdfModal
        title={pdfView?.title || ''}
        pdfUrl={pdfView?.url || null}
        filename={pdfView?.filename || 'lab-report.pdf'}
        onClose={() => setPdfView(null)}
      />

      <Routes>
        <Route
          path="pending"
          element={
            <PortalLayout portalName="Diagnostics lab" pageTitle="Pending lab orders" sections={SECTIONS}>
              <div className="stats-row">
                <div className="stat-card">
                  <div className="stat-label">Pending orders</div>
                  <div className="stat-value">{pendingOrders.length}</div>
                  <div className="stat-meta">Awaiting results</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Completed orders</div>
                  <div className="stat-value">{completedOrders.length}</div>
                  <div className="stat-meta">Reports published</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Total lab billing</div>
                  <div className="stat-value">₹{totalLabBilling.toLocaleString()}</div>
                  <div className="stat-meta">Across all orders</div>
                </div>
              </div>

              <div className="split-grid">
                <div className="card">
                  <div className="card-header">
                    <h2 className="card-title">Pending worklist ({pendingOrders.length})</h2>
                    <input
                      style={{ width: 240 }}
                      value={orderQuery}
                      onChange={(e) => setOrderQuery(e.target.value)}
                      placeholder="Search phone, Patient ID, or test..."
                    />
                  </div>
                  {pendingOrders.length === 0 ? (
                    <div className="empty-state">No pending lab orders</div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr><th>Order</th><th>Patient</th><th>Test</th><th className="num-col">Price</th><th>Payment</th><th></th></tr>
                        </thead>
                        <tbody>
                          {pendingOrders.map((o) => (
                            <tr key={o.id}>
                              <td className="mono">{o.id}</td>
                              <td>{o.patient_name}</td>
                              <td style={{ fontWeight: 500 }}>{o.test_name}</td>
                              <td className="num-col mono">₹{o.price}</td>
                              <td>
                                {o.payment_status === 'paid' ? (
                                  <span className="badge success">Paid</span>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn secondary sm"
                                    onClick={async () => {
                                      await request(`/api/lab/orders/${o.id}/pay`, { method: 'POST' });
                                      notify('ok', 'Lab order marked paid (Pay_Test)');
                                      loadAll();
                                    }}
                                  >
                                    Pay_Test
                                  </button>
                                )}
                              </td>
                              <td>
                                <button type="button" className="btn sm" onClick={() => selectOrderForEntry(o)}>
                                  Enter result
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
                      {selectedOrder ? `Upload report · ${selectedOrder.test_name}` : 'Select a pending order'}
                    </h2>
                  </div>
                  {!selectedOrder ? (
                    <div className="empty-state">Click "Enter result" on any pending order to record parameters and mark complete</div>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const parameter_results = (selectedTestDef?.parameters || []).map((p: any) => ({
                          name: p.name,
                          value: paramValues[p.name] || '—',
                          unit: p.unit,
                          normal_range: p.normal_range,
                        }));
                        await request(`/api/lab/orders/${selectedOrder.id}/result`, {
                          method: 'POST',
                          body: JSON.stringify({
                            result_summary: summary,
                            parameter_results,
                            attachment_url: presignInfo?.objectKey,
                          }),
                        });
                        setSelectedOrder(null);
                        notify('ok', 'Report uploaded and marked complete');
                        loadAll();
                      }}
                    >
                      {(selectedTestDef?.parameters || []).map((p: any) => (
                        <div className="field" key={p.name}>
                          <label>
                            {p.name} ({p.unit}) — <span style={{ color: '#64748b' }}>Normal: {p.normal_range}</span>
                          </label>
                          <input
                            value={paramValues[p.name] || ''}
                            onChange={(e) => setParamValues({ ...paramValues, [p.name]: e.target.value })}
                            placeholder={`Enter ${p.name}`}
                            required
                          />
                        </div>
                      ))}

                      <div className="field">
                        <label>Clinical summary & impression</label>
                        <textarea
                          rows={3}
                          value={summary}
                          onChange={(e) => setSummary(e.target.value)}
                          placeholder="All parameters within reference limits"
                          required
                        />
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn secondary"
                          onClick={async () => {
                            const res = await request('/api/clinical/attachments/presign', {
                              method: 'POST',
                              body: JSON.stringify({ file_name: `${selectedOrder.id}.pdf`, content_type: 'application/pdf' }),
                            });
                            setPresignInfo(res);
                            notify('ok', 'S3 AES-256 KMS attachment link ready');
                          }}
                        >
                          Attach scan (S3 KMS)
                        </button>
                        <button className="btn" type="submit">
                          Complete & publish report
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </PortalLayout>
          }
        />

        <Route
          path="completed"
          element={
            <PortalLayout portalName="Diagnostics lab" pageTitle="Completed lab orders" sections={SECTIONS}>
              <div className="card">
                <div className="card-header">
                  <h2 className="card-title">Published diagnostic reports ({completedOrders.length})</h2>
                  <input
                    style={{ width: 240 }}
                    value={orderQuery}
                    onChange={(e) => setOrderQuery(e.target.value)}
                    placeholder="Search phone, Patient ID, or test..."
                  />
                </div>
                {completedOrders.length === 0 ? (
                  <div className="empty-state">No completed lab reports yet</div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Order</th><th>Patient</th><th>Test</th><th>Summary</th><th>Completed</th><th>PDF</th></tr></thead>
                      <tbody>
                        {completedOrders.map((o) => (
                          <tr key={o.id}>
                            <td className="mono">{o.id}</td>
                            <td>{o.patient_name}</td>
                            <td>{o.test_name}</td>
                            <td>{o.result_summary}</td>
                            <td className="mono">{o.completed_at ? new Date(o.completed_at).toLocaleString() : '—'}</td>
                            <td>
                              <button
                                type="button"
                                className="btn sm"
                                onClick={() =>
                                  setPdfView({
                                    title: `Lab Report — ${o.test_name}`,
                                    url: buildLabReportPdfUrl(o),
                                    filename: `lab-report-${o.id}.pdf`,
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
          path="catalog"
          element={
            <PortalLayout portalName="Diagnostics lab" pageTitle="Lab tests & pricing" sections={SECTIONS}>
              <div className="split-grid">
                <div className="card">
                  <div className="card-header">
                    <h2 className="card-title">Test catalog ({catalog.length})</h2>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Test</th><th>Category</th><th className="num-col">Price</th><th></th></tr></thead>
                      <tbody>
                        {catalog.map((t) => (
                          <tr key={t.id}>
                            <td>
                              <div style={{ fontWeight: 500 }}>{t.name}</div>
                              <div style={{ fontSize: 12, color: '#64748b' }}>{t.parameters?.length || 0} parameters · {t.sample_type}</div>
                            </td>
                            <td><span className="badge">{t.category}</span></td>
                            <td className="num-col mono">₹{t.price}</td>
                            <td>
                              <button
                                type="button"
                                className="btn secondary sm"
                                onClick={() => {
                                  setEditingTest(t);
                                  setTestForm({
                                    name: t.name,
                                    category: t.category,
                                    price: t.price,
                                    sample_type: t.sample_type,
                                    turnaround_hours: t.turnaround_hours,
                                    description: t.description || '',
                                    parametersText: (t.parameters || [])
                                      .map((p: any) => `${p.name} | ${p.unit} | ${p.normal_range}`)
                                      .join('\n'),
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
                    <h2 className="card-title">{editingTest ? `Edit ${editingTest.name}` : 'Add new lab test'}</h2>
                    {editingTest && (
                      <button type="button" className="btn secondary sm" onClick={() => setEditingTest(null)}>
                        Cancel
                      </button>
                    )}
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const parameters = testForm.parametersText
                        .split('\n')
                        .map((l) => l.split('|').map((s) => s.trim()))
                        .filter((parts) => parts[0])
                        .map(([name, unit = '', normal_range = '']) => ({ name, unit, normal_range }));

                      const payload = {
                        name: testForm.name,
                        category: testForm.category,
                        price: Number(testForm.price),
                        sample_type: testForm.sample_type,
                        turnaround_hours: Number(testForm.turnaround_hours),
                        description: testForm.description,
                        parameters,
                      };

                      if (editingTest) {
                        await request(`/api/lab/catalog/${editingTest.id}`, {
                          method: 'PUT',
                          body: JSON.stringify(payload),
                        });
                        notify('ok', 'Lab test updated');
                        setEditingTest(null);
                      } else {
                        await request('/api/lab/catalog', {
                          method: 'POST',
                          body: JSON.stringify(payload),
                        });
                        notify('ok', 'New lab test added');
                      }
                      loadAll();
                    }}
                  >
                    <div className="field">
                      <label>Test name</label>
                      <input value={testForm.name} onChange={(e) => setTestForm({ ...testForm, name: e.target.value })} required />
                    </div>
                    <div className="equal-grid" style={{ gap: 12, marginBottom: 0 }}>
                      <div className="field">
                        <label>Category</label>
                        <input value={testForm.category} onChange={(e) => setTestForm({ ...testForm, category: e.target.value })} />
                      </div>
                      <div className="field">
                        <label>Price (INR)</label>
                        <input type="number" value={testForm.price} onChange={(e) => setTestForm({ ...testForm, price: Number(e.target.value) })} />
                      </div>
                    </div>
                    <div className="equal-grid" style={{ gap: 12, marginBottom: 0 }}>
                      <div className="field">
                        <label>Sample type</label>
                        <input value={testForm.sample_type} onChange={(e) => setTestForm({ ...testForm, sample_type: e.target.value })} />
                      </div>
                      <div className="field">
                        <label>Turnaround (hours)</label>
                        <input type="number" value={testForm.turnaround_hours} onChange={(e) => setTestForm({ ...testForm, turnaround_hours: Number(e.target.value) })} />
                      </div>
                    </div>
                    <div className="field">
                      <label>Parameters (one per line: Name | Unit | Normal Range)</label>
                      <textarea
                        rows={4}
                        className="mono"
                        value={testForm.parametersText}
                        onChange={(e) => setTestForm({ ...testForm, parametersText: e.target.value })}
                      />
                    </div>
                    <button className="btn" type="submit">
                      {editingTest ? 'Save test changes' : 'Add to catalog'}
                    </button>
                  </form>
                </div>
              </div>
            </PortalLayout>
          }
        />

        <Route path="*" element={<Navigate to="/lab/pending" replace />} />
      </Routes>
    </>
  );
}
