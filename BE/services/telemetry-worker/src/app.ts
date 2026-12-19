import crypto from 'node:crypto';
import express from 'express';
import {
  AuthenticatedRequest,
  KAFKA_TOPICS,
  config,
  getMongoCollection,
  publishEvent,
  readLocalCollection,
  requireAuth,
  writeLocalCollection,
} from '@hms/shared';

export interface VitalReading extends Record<string, unknown> {
  id: string;
  tenant_id: string;
  patient_id: string;
  device_id: string;
  heart_rate?: number;
  spo2?: number;
  bp_systolic?: number;
  bp_diastolic?: number;
  temp_c?: number;
  ecg_mv?: number;
  respiratory_rate?: number;
  monitored_metrics: string[];
  alert: boolean;
  alert_reason?: string;
  recorded_at: string;
}

export function evaluateVitalThresholds(v: {
  heart_rate?: number;
  spo2?: number;
  bp_systolic?: number;
  temp_c?: number;
}): { alert: boolean; alert_reason?: string } {
  const reasons: string[] = [];
  if (v.spo2 !== undefined && v.spo2 < 92) reasons.push(`Low SpO2 (${v.spo2}%)`);
  if (v.heart_rate !== undefined && (v.heart_rate > 120 || v.heart_rate < 50)) {
    reasons.push(`Abnormal HR (${v.heart_rate} bpm)`);
  }
  if (v.bp_systolic !== undefined && v.bp_systolic > 160) reasons.push(`High BP (${v.bp_systolic} mmHg)`);
  if (v.temp_c !== undefined && v.temp_c > 38.5) reasons.push(`Fever (${v.temp_c}°C)`);
  return reasons.length > 0 ? { alert: true, alert_reason: reasons.join(', ') } : { alert: false };
}

export async function ingestVitalReading(input: {
  tenant_id: string;
  patient_id: string;
  device_id?: string;
  heart_rate?: number;
  spo2?: number;
  bp_systolic?: number;
  bp_diastolic?: number;
  temp_c?: number;
  ecg_mv?: number;
  respiratory_rate?: number;
}): Promise<VitalReading> {
  const monitored: string[] = [];
  if (input.heart_rate !== undefined) monitored.push('heart_rate');
  if (input.spo2 !== undefined) monitored.push('spo2');
  if (input.bp_systolic !== undefined) monitored.push('bp');
  if (input.temp_c !== undefined) monitored.push('temp_c');
  if (input.ecg_mv !== undefined) monitored.push('ecg_mv');
  if (input.respiratory_rate !== undefined) monitored.push('respiratory_rate');

  const check = evaluateVitalThresholds(input);
  const reading: VitalReading = {
    id: `vit-${crypto.randomUUID().slice(0, 8)}`,
    tenant_id: input.tenant_id,
    patient_id: input.patient_id,
    device_id: input.device_id || 'hospital-monitor-01',
    ...(input.heart_rate !== undefined ? { heart_rate: input.heart_rate } : {}),
    ...(input.spo2 !== undefined ? { spo2: input.spo2 } : {}),
    ...(input.bp_systolic !== undefined ? { bp_systolic: input.bp_systolic } : {}),
    ...(input.bp_diastolic !== undefined ? { bp_diastolic: input.bp_diastolic } : {}),
    ...(input.temp_c !== undefined ? { temp_c: input.temp_c } : {}),
    ...(input.ecg_mv !== undefined ? { ecg_mv: input.ecg_mv } : {}),
    ...(input.respiratory_rate !== undefined ? { respiratory_rate: input.respiratory_rate } : {}),
    monitored_metrics: monitored,
    alert: check.alert,
    ...(check.alert_reason ? { alert_reason: check.alert_reason } : {}),
    recorded_at: new Date().toISOString(),
  };

  if (config.useFallback) {
    const list = readLocalCollection<VitalReading>('telemetry_vitals');
    list.push(reading);
    writeLocalCollection('telemetry_vitals', list.slice(-300));
  } else {
    const col = await getMongoCollection<VitalReading>('telemetry_summaries');
    await col.insertOne(reading);
  }

  await publishEvent(KAFKA_TOPICS.VITALS_TELEMETRY, input.tenant_id, reading);
  return reading;
}

export function createTelemetryApp() {
  const app = express();
  app.use(express.json());

  app.get('/telemetry/health', (_req, res) => {
    res.json({ service: 'telemetry-worker', status: 'healthy' });
  });

  app.get('/telemetry/vitals', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    const patientId = req.query.patient_id as string | undefined;

    let vitals = readLocalCollection<VitalReading>('telemetry_vitals').filter(
      (v) => v.tenant_id === tenantId
    );
    if (patientId) {
      // Match both pat-xxx and linked user_id
      const patients = readLocalCollection<Record<string, any>>('patients');
      const matched = new Set([patientId]);
      for (const p of patients) {
        if (p.tenant_id === tenantId && (p.id === patientId || p.user_id === patientId)) {
          matched.add(p.id);
          if (p.user_id) matched.add(p.user_id);
        }
      }
      vitals = vitals.filter((v) => matched.has(v.patient_id));
    }

    res.json({ vitals: vitals.slice(-40).reverse() });
  });

  // Endpoint for external hospital device simulator script (BE/scripts/emit-vitals.mjs)
  app.post('/telemetry/stream', async (req, res) => {
    const secret = req.headers['x-internal-secret'];
    if (secret !== config.internalServiceSecret) {
      res.status(403).json({ error: 'Invalid device stream secret' });
      return;
    }
    const {
      tenant_id = 'hosp_A',
      patient_id,
      device_id = 'bedside-monitor-01',
      heart_rate,
      spo2,
      bp_systolic,
      bp_diastolic,
      temp_c,
      ecg_mv,
      respiratory_rate,
    } = req.body || {};

    if (!patient_id) {
      res.status(400).json({ error: 'patient_id is required' });
      return;
    }

    const reading = await ingestVitalReading({
      tenant_id,
      patient_id,
      device_id,
      ...(heart_rate !== undefined ? { heart_rate: Number(heart_rate) } : {}),
      ...(spo2 !== undefined ? { spo2: Number(spo2) } : {}),
      ...(bp_systolic !== undefined ? { bp_systolic: Number(bp_systolic) } : {}),
      ...(bp_diastolic !== undefined ? { bp_diastolic: Number(bp_diastolic) } : {}),
      ...(temp_c !== undefined ? { temp_c: Number(temp_c) } : {}),
      ...(ecg_mv !== undefined ? { ecg_mv: Number(ecg_mv) } : {}),
      ...(respiratory_rate !== undefined ? { respiratory_rate: Number(respiratory_rate) } : {}),
    });

    res.status(201).json({ reading });
  });

  app.post('/telemetry/simulate', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    const { patient_id = req.user!.sub, ...metrics } = req.body || {};
    const reading = await ingestVitalReading({
      tenant_id: tenantId,
      patient_id,
      ...metrics,
    });
    res.status(201).json({ reading });
  });

  return app;
}
