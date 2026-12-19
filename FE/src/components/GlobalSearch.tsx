import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiRequest } from '../api';

interface GlobalSearchProps {
  onSelectHospital?: (hospital: any) => void;
  onSelectDoctor?: (doctor: any) => void;
  onSelectLabTest?: (test: any) => void;
  placeholder?: string;
}

export function GlobalSearch({
  onSelectHospital,
  onSelectDoctor,
  onSelectLabTest,
  placeholder = 'Search hospitals, doctors, departments, illnesses, or lab tests',
}: GlobalSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{
    hospitals: any[];
    doctors: any[];
    lab_tests: any[];
  } | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const data = await apiRequest(`/api/search?q=${encodeURIComponent(q)}`);
        setResults(data);
      } catch {
        setResults(null);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  const hasAny =
    results &&
    (results.hospitals.length > 0 || results.doctors.length > 0 || results.lab_tests.length > 0);

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <Search
          size={16}
          strokeWidth={1.5}
          style={{ position: 'absolute', left: 12, color: '#64748b', pointerEvents: 'none' }}
        />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          style={{ paddingLeft: 36, width: '100%' }}
        />
      </div>

      {results && query.trim().length >= 2 && (
        <div
          style={{
            position: 'absolute',
            top: 42,
            left: 0,
            right: 0,
            background: '#ffffff',
            border: '1px solid rgba(15, 23, 42, 0.14)',
            borderRadius: 10,
            boxShadow: '0 10px 25px rgba(15, 23, 42, 0.08)',
            zIndex: 50,
            maxHeight: 360,
            overflowY: 'auto',
            padding: 8,
          }}
        >
          {!hasAny ? (
            <div style={{ padding: 14, fontSize: 13, color: '#64748b' }}>
              No matching hospitals, doctors, or lab tests found
            </div>
          ) : (
            <>
              {results.hospitals.length > 0 && (
                <div style={{ marginBottom: 8 }}>
                  <div style={{ fontSize: 11, fontWeight: 500, color: '#64748b', padding: '4px 8px' }}>
                    Hospitals
                  </div>
                  {results.hospitals.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      className="nav-item"
                      style={{ width: '100%', border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left' }}
                      onClick={() => {
                        setQuery('');
                        setResults(null);
                        onSelectHospital?.(h);
                      }}
                    >
                      <span>{h.name}</span>
                      <span className="mono" style={{ marginLeft: 'auto', fontSize: 11, color: '#64748b' }}>
                        {h.city}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.doctors.length > 0 && (
                <div style={{ marginBottom: 8 }}>
                  <div style={{ fontSize: 11, fontWeight: 500, color: '#64748b', padding: '4px 8px' }}>
                    Doctors
                  </div>
                  {results.doctors.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className="nav-item"
                      style={{ width: '100%', border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left' }}
                      onClick={() => {
                        setQuery('');
                        setResults(null);
                        onSelectDoctor?.(d);
                      }}
                    >
                      <span>{d.name}</span>
                      <span style={{ marginLeft: 'auto', fontSize: 12, color: '#0f766e' }}>
                        {d.department}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.lab_tests.length > 0 && (
                <div>
                  <div style={{ fontSize: 11, fontWeight: 500, color: '#64748b', padding: '4px 8px' }}>
                    Lab tests
                  </div>
                  {results.lab_tests.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="nav-item"
                      style={{ width: '100%', border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left' }}
                      onClick={() => {
                        setQuery('');
                        setResults(null);
                        onSelectLabTest?.(t);
                      }}
                    >
                      <span>{t.name}</span>
                      <span className="mono" style={{ marginLeft: 'auto', fontSize: 12, color: '#64748b' }}>
                        ₹{t.price}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
