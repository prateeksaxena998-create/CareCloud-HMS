import React from 'react';
import { X, Download } from 'lucide-react';

export function PdfModal({
  title,
  pdfUrl,
  filename,
  onClose,
}: {
  title: string;
  pdfUrl: string | null;
  filename: string;
  onClose: () => void;
}) {
  if (!pdfUrl) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.55)',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: 12,
          width: '100%',
          maxWidth: 900,
          height: '88vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          border: '1px solid rgba(15, 23, 42, 0.14)',
        }}
      >
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid rgba(15, 23, 42, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ fontWeight: 500, fontSize: 15 }}>{title}</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <a
              href={pdfUrl}
              download={filename}
              className="btn secondary sm"
              style={{ textDecoration: 'none' }}
            >
              <Download size={14} strokeWidth={1.5} />
              <span>Download PDF</span>
            </a>
            <button type="button" className="btn secondary sm" onClick={onClose}>
              <X size={14} strokeWidth={1.5} />
              <span>Close</span>
            </button>
          </div>
        </div>
        <iframe
          src={pdfUrl}
          title={title}
          style={{ flex: 1, width: '100%', border: 'none' }}
        />
      </div>
    </div>
  );
}
