#!/usr/bin/env node
/**
 * Hospital Bedside Monitor Simulator Script
 * Usage:
 *   node scripts/emit-vitals.mjs <patient_id> [--tenant hosp_A] [--metrics hr,spo2,bp,temp,ecg] [--interval 2000]
 *
 * Example (only SpO2 and Blood Pressure):
 *   node scripts/emit-vitals.mjs pat-1234abcd --metrics spo2,bp
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

const args = process.argv.slice(2);
const patientId = args.find((a) => !a.startsWith('--'));

if (!patientId) {
  console.error('Usage: node scripts/emit-vitals.mjs <patient_id> [--tenant hosp_A] [--metrics hr,spo2,bp,temp,ecg] [--interval 2000]');
  process.exit(1);
}

function getFlag(name, fallback) {
  const idx = args.indexOf(`--${name}`);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

const tenantId = getFlag('tenant', 'hosp_A');
const metrics = getFlag('metrics', 'hr,spo2,bp,temp')
  .split(',')
  .map((m) => m.trim().toLowerCase());
const intervalMs = Number(getFlag('interval', '500'));
const gatewayUrl = process.env.GATEWAY_URL || 'http://localhost:8080';
const secret = process.env.INTERNAL_SERVICE_SECRET || 'hms-internal-gateway-secret';

console.log(`[Hospital Monitor] Streaming [${metrics.join(', ')}] for patient=${patientId} (tenant=${tenantId}) every ${intervalMs}ms...`);
console.log('Press Ctrl+C to stop.');

async function sendPacket() {
  const payload = {
    tenant_id: tenantId,
    patient_id: patientId,
    device_id: `bedside-${patientId.slice(0, 6)}`,
  };

  if (metrics.includes('hr')) payload.heart_rate = Math.round(68 + Math.random() * 18);
  if (metrics.includes('spo2')) payload.spo2 = Math.round(95 + Math.random() * 4);
  if (metrics.includes('bp')) {
    payload.bp_systolic = Math.round(112 + Math.random() * 16);
    payload.bp_diastolic = Math.round(72 + Math.random() * 10);
  }
  if (metrics.includes('temp')) payload.temp_c = Number((36.4 + Math.random() * 0.7).toFixed(1));
  if (metrics.includes('ecg')) payload.ecg_mv = Number((0.8 + Math.random() * 0.4).toFixed(2));

  try {
    const res = await fetch(`${gatewayUrl}/api/telemetry/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': secret,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error(`[Error ${res.status}] ${text}`);
      return;
    }
    const { reading } = await res.json();
    console.log(`[${new Date(reading.recorded_at).toLocaleTimeString()}] Sent:`, JSON.stringify(payload));
  } catch (err) {
    console.error('[Connection Error]', err.message);
  }
}

sendPacket();
setInterval(sendPacket, intervalMs);
