import { jsPDF } from 'jspdf';

export function buildPrescriptionPdfUrl(rx: any): string {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  let y = 48;

  // Doctor & Hospital Letterhead
  doc.setFillColor(15, 118, 110);
  doc.rect(40, y, w - 80, 4, 'F');
  y += 22;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(rx.hospital_name || 'CareCloud Hospital', 40, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  if (rx.hospital_address) {
    y += 14;
    doc.text(`${rx.hospital_address}${rx.hospital_phone ? `  |  ${rx.hospital_phone}` : ''}`, 40, y);
  }

  // Doctor details on right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(rx.doctor_name || 'Consulting Physician', w - 40, 70, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${rx.doctor_department || 'General Medicine'}  ·  Reg: ${rx.doctor_license || 'MCI-REG'}`,
    w - 40,
    84,
    { align: 'right' }
  );

  y += 24;
  doc.setDrawColor(226, 232, 240);
  doc.line(40, y, w - 40, y);
  y += 22;

  // Patient & Rx Meta
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Patient: ${rx.patient_name || rx.patient_id}`, 40, y);
  doc.text(`Date: ${new Date(rx.created_at).toLocaleDateString()}`, w - 40, y, { align: 'right' });
  y += 16;
  doc.setTextColor(100, 116, 139);
  doc.text(`Patient ID: ${rx.patient_id}   |   Rx ID: ${rx.id}`, 40, y);
  y += 24;

  // Diagnosis
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Diagnosis', 40, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(rx.diagnosis || '—', 40, y);
  y += 22;

  // Clinical Notes
  if (rx.clinical_notes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Clinical notes', 40, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const lines = doc.splitTextToSize(rx.clinical_notes, w - 80);
    doc.text(lines, 40, y);
    y += lines.length * 14 + 14;
  }

  // Medicines Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Rx — Prescribed medications', 40, y);
  y += 14;

  doc.setFillColor(241, 245, 249);
  doc.rect(40, y, w - 80, 22, 'F');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Medicine', 48, y + 14);
  doc.text('Dosage', 210, y + 14);
  doc.text('Frequency', 290, y + 14);
  doc.text('Duration', 385, y + 14);
  doc.text('Instructions', 455, y + 14);
  y += 28;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  const meds = Array.isArray(rx.medicines) ? rx.medicines : [];
  for (const m of meds) {
    doc.text(String(m.name || '—').slice(0, 26), 48, y);
    doc.text(String(m.dosage || '—').slice(0, 14), 210, y);
    doc.text(String(m.frequency || '—').slice(0, 16), 290, y);
    doc.text(String(m.duration || '—').slice(0, 12), 385, y);
    doc.text(String(m.instructions || '—').slice(0, 20), 455, y);
    y += 18;
    doc.setDrawColor(241, 245, 249);
    doc.line(40, y - 6, w - 40, y - 6);
  }

  // Signature Footer
  y = Math.max(y + 40, 720);
  doc.setDrawColor(203, 213, 225);
  doc.line(w - 200, y, w - 40, y);
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`${rx.doctor_name} (Digitally Signed)`, w - 40, y + 14, { align: 'right' });

  return doc.output('bloburl').toString();
}

export function buildLabReportPdfUrl(order: any): string {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  let y = 48;

  doc.setFillColor(15, 118, 110);
  doc.rect(40, y, w - 80, 4, 'F');
  y += 24;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Diagnostic Laboratory Report', 40, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`Order ID: ${order.id}`, w - 40, y, { align: 'right' });
  y += 24;

  doc.setDrawColor(226, 232, 240);
  doc.line(40, y, w - 40, y);
  y += 20;

  doc.setTextColor(15, 23, 42);
  doc.text(`Patient: ${order.patient_name || order.patient_id}`, 40, y);
  doc.text(`Completed: ${order.completed_at ? new Date(order.completed_at).toLocaleString() : '—'}`, w - 40, y, { align: 'right' });
  y += 16;
  doc.text(`Test: ${order.test_name} (${order.category || 'Diagnostics'})`, 40, y);
  y += 26;

  const params = Array.isArray(order.parameter_results) ? order.parameter_results : [];
  if (params.length > 0) {
    doc.setFillColor(241, 245, 249);
    doc.rect(40, y, w - 80, 22, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text('Parameter', 48, y + 14);
    doc.text('Observed value', 250, y + 14);
    doc.text('Unit', 360, y + 14);
    doc.text('Reference range', 435, y + 14);
    y += 28;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    for (const p of params) {
      doc.text(String(p.name || ''), 48, y);
      doc.text(String(p.value || '—'), 250, y);
      doc.text(String(p.unit || ''), 360, y);
      doc.text(String(p.normal_range || ''), 435, y);
      y += 18;
    }
    y += 14;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Clinical summary & interpretation', 40, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const lines = doc.splitTextToSize(order.result_summary || '—', w - 80);
  doc.text(lines, 40, y);

  y = Math.max(y + 80, 720);
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Verified by: ${order.completed_by || 'Diagnostic Lab'}`, w - 40, y, { align: 'right' });

  return doc.output('bloburl').toString();
}
