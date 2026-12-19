import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { VitalsChart } from './VitalsChart';

export function LiveMonitor({ patientId }: { patientId: string }) {
  const { request, liveEvents } = useAuth();
  const [vitals, setVitals] = useState<any[]>([]);

  const loadVitals = async () => {
    if (!patientId) return;
    try {
      const res = await request<{ vitals: any[] }>(
        `/api/telemetry/vitals?patient_id=${encodeURIComponent(patientId)}`
      );
      setVitals(res.vitals);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadVitals();
  }, [patientId]);

  useEffect(() => {
    const latest = liveEvents[0];
    if (latest?.topic === 'vitals.telemetry') {
      loadVitals();
    }
  }, [liveEvents]);

  const latest = vitals[0];
  const hasHr = vitals.some((v) => v.heart_rate !== undefined);
  const hasSpo2 = vitals.some((v) => v.spo2 !== undefined);
  const hasBp = vitals.some((v) => v.bp_systolic !== undefined);
  const hasTemp = vitals.some((v) => v.temp_c !== undefined);
  const hasEcg = vitals.some((v) => v.ecg_mv !== undefined);

  if (vitals.length === 0) {
    return (
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Live health monitoring</h2>
            <p className="card-subtitle">
              No active bedside monitor stream for patient <span className="mono">{patientId}</span>
            </p>
          </div>
          <button type="button" className="btn secondary sm" onClick={loadVitals}>
            Refresh
          </button>
        </div>
        <div className="empty-state">
          Start the hospital telemetry script for patient ID <span className="mono">{patientId}</span> to view real-time vitals here:
          <div className="mono" style={{ marginTop: 10, fontSize: 12, color: '#0f172a' }}>
            node scripts/emit-vitals.mjs {patientId} --metrics spo2,bp,hr,temp
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="stats-row">
        {hasHr && (
          <div className="stat-card">
            <div className="stat-label">Heart rate</div>
            <div className="stat-value">{latest?.heart_rate ?? '—'} bpm</div>
            <div className="stat-meta">Monitored</div>
          </div>
        )}
        {hasSpo2 && (
          <div className="stat-card">
            <div className="stat-label">Oxygen saturation (SpO2)</div>
            <div className="stat-value">{latest?.spo2 ?? '—'}%</div>
            <div className="stat-meta">Monitored</div>
          </div>
        )}
        {hasBp && (
          <div className="stat-card">
            <div className="stat-label">Blood pressure</div>
            <div className="stat-value">
              {latest?.bp_systolic !== undefined ? `${latest.bp_systolic}/${latest.bp_diastolic}` : '—'}
            </div>
            <div className="stat-meta">mmHg</div>
          </div>
        )}
        {hasTemp && (
          <div className="stat-card">
            <div className="stat-label">Body temperature</div>
            <div className="stat-value">{latest?.temp_c ?? '—'}°C</div>
            <div className="stat-meta">Monitored</div>
          </div>
        )}
        {hasEcg && (
          <div className="stat-card">
            <div className="stat-label">ECG amplitude</div>
            <div className="stat-value">{latest?.ecg_mv ?? '—'} mV</div>
            <div className="stat-meta">Lead II</div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Real-time telemetry waveform</h2>
            <p className="card-subtitle">
              Device: <span className="mono">{latest?.device_id}</span> · Click any metric legend to toggle
            </p>
          </div>
          <button type="button" className="btn secondary sm" onClick={loadVitals}>
            Refresh
          </button>
        </div>
        <VitalsChart data={vitals} />
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Recent readings ({vitals.length})</h2>
            <p className="card-subtitle">Scrollable telemetry log</p>
          </div>
        </div>
        <div
          className="table-wrap"
          style={{
            maxHeight: vitals.length > 10 ? 380 : 'none',
            overflowY: vitals.length > 10 ? 'auto' : 'visible',
          }}
        >
          <table>
            <thead style={{ position: 'sticky', top: 0, background: '#ffffff', zIndex: 1 }}>
              <tr>
                <th>Time</th>
                {hasHr && <th>HR</th>}
                {hasSpo2 && <th>SpO2</th>}
                {hasBp && <th>BP</th>}
                {hasTemp && <th>Temp</th>}
                {hasEcg && <th>ECG</th>}
              </tr>
            </thead>
            <tbody>
              {vitals.map((v) => (
                <tr key={v.id}>
                  <td className="mono">{new Date(v.recorded_at).toLocaleTimeString()}</td>
                  {hasHr && <td className="mono">{v.heart_rate !== undefined ? `${v.heart_rate} bpm` : '—'}</td>}
                  {hasSpo2 && <td className="mono">{v.spo2 !== undefined ? `${v.spo2}%` : '—'}</td>}
                  {hasBp && (
                    <td className="mono">
                      {v.bp_systolic !== undefined ? `${v.bp_systolic}/${v.bp_diastolic}` : '—'}
                    </td>
                  )}
                  {hasTemp && <td className="mono">{v.temp_c !== undefined ? `${v.temp_c}°C` : '—'}</td>}
                  {hasEcg && <td className="mono">{v.ecg_mv !== undefined ? `${v.ecg_mv} mV` : '—'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
