import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface VitalPoint {
  id: string;
  heart_rate?: number;
  spo2?: number;
  bp_systolic?: number;
  bp_diastolic?: number;
  temp_c?: number;
  ecg_mv?: number;
  recorded_at: string;
  alert?: boolean;
}

interface SeriesConfig {
  key: keyof VitalPoint;
  label: string;
  unit: string;
  color: string;
}

const ALL_SERIES: SeriesConfig[] = [
  { key: 'heart_rate', label: 'Heart rate', unit: 'bpm', color: '#0f766e' },
  { key: 'spo2', label: 'SpO2', unit: '%', color: '#0284c7' },
  { key: 'bp_systolic', label: 'BP systolic', unit: 'mmHg', color: '#7c3aed' },
  { key: 'bp_diastolic', label: 'BP diastolic', unit: 'mmHg', color: '#64748b' },
  { key: 'temp_c', label: 'Temperature', unit: '°C', color: '#d97706' },
  { key: 'ecg_mv', label: 'ECG', unit: 'mV', color: '#dc2626' },
];

export function VitalsChart({ data }: { data: VitalPoint[] }) {
  const availableSeries = useMemo(
    () => ALL_SERIES.filter((s) => data.some((d) => d[s.key] !== undefined)),
    [data]
  );

  const [hidden, setHidden] = useState<Record<string, boolean>>({});

  const chartData = useMemo(
    () =>
      [...data]
        .slice(0, 30)
        .reverse()
        .map((d) => ({
          ...d,
          timeLabel: new Date(d.recorded_at).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        })),
    [data]
  );

  if (chartData.length < 2 || availableSeries.length === 0) {
    return (
      <div className="empty-state">
        Waiting for at least 2 vital readings to plot the clinical telemetry trend
      </div>
    );
  }

  const toggleSeries = (key: string) => {
    setHidden((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div>
      {/* Interactive Legend Toggle */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {availableSeries.map((s) => {
          const isHidden = Boolean(hidden[s.key]);
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => toggleSeries(s.key)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '5px 10px',
                borderRadius: 6,
                border: '1px solid rgba(15, 23, 42, 0.12)',
                background: isHidden ? '#f8fafc' : '#ffffff',
                color: isHidden ? '#94a3b8' : '#0f172a',
                fontSize: 12,
                fontWeight: 500,
                cursor: 'pointer',
                opacity: isHidden ? 0.65 : 1,
                transition: 'opacity 150ms ease, background-color 150ms ease',
              }}
            >
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 2,
                  background: isHidden ? '#cbd5e1' : s.color,
                  display: 'inline-block',
                }}
              />
              <span>{s.label}</span>
              <span className="mono" style={{ fontSize: 11, color: '#64748b' }}>
                ({s.unit})
              </span>
            </button>
          );
        })}
      </div>

      <div style={{ width: '100%', height: 280 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
            <defs>
              {availableSeries.map((s) => (
                <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={s.color} stopOpacity={0.14} />
                  <stop offset="95%" stopColor={s.color} stopOpacity={0.0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(15, 23, 42, 0.06)" vertical={false} />
            <XAxis
              dataKey="timeLabel"
              tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'JetBrains Mono, monospace' }}
              tickLine={false}
              axisLine={{ stroke: 'rgba(15, 23, 42, 0.08)' }}
              minTickGap={24}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'JetBrains Mono, monospace' }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#ffffff',
                border: '1px solid rgba(15, 23, 42, 0.12)',
                borderRadius: 8,
                boxShadow: '0 8px 20px rgba(15, 23, 42, 0.08)',
                fontSize: 12,
                fontFamily: 'Inter, sans-serif',
              }}
              labelStyle={{
                fontFamily: 'JetBrains Mono, monospace',
                fontSize: 11,
                color: '#64748b',
                marginBottom: 6,
              }}
              formatter={(value: any, name: any) => {
                const meta = ALL_SERIES.find((s) => s.label === name);
                return [`${value} ${meta?.unit || ''}`, name];
              }}
            />
            {availableSeries.map((s) =>
              hidden[s.key] ? null : (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  strokeWidth={2}
                  fill={`url(#grad-${s.key})`}
                  dot={{ r: 2.5, fill: s.color, strokeWidth: 0 }}
                  activeDot={{ r: 5, strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              )
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
