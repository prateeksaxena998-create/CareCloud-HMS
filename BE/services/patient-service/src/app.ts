import crypto from 'node:crypto';
import express from 'express';
import {
  AuthenticatedRequest,
  FhirPatient,
  KAFKA_TOPICS,
  config,
  getMongoCollection,
  publishEvent,
  readLocalCollection,
  recordAudit,
  requireAuth,
  requireRole,
  withTenantTransaction,
  writeLocalCollection,
} from '@hms/shared';

interface PatientRecord extends Record<string, unknown> {
  id: string;
  user_id?: string;
  tenant_id: string;
  name: string;
  gender: 'male' | 'female' | 'other' | 'unknown';
  birth_date: string;
  phone?: string;
  email?: string;
  abha_id?: string;
  insurance_provider?: string;
  insurance_policy_no?: string;
  created_at: string;
}

export function toFhirPatient(p: PatientRecord): FhirPatient {
  return {
    resourceType: 'Patient',
    id: p.id,
    meta: {
      lastUpdated: p.created_at,
      tag: [{ system: 'https://hms.cloud/tenant', code: p.tenant_id }],
    },
    identifier: [
      { system: 'https://healthid.ndhm.gov.in', value: p.abha_id || `ABHA-${p.id.slice(0, 8)}` },
      { system: 'https://hms.cloud/patient-id', value: p.id },
    ],
    active: true,
    name: [{ use: 'official', text: p.name }],
    gender: p.gender,
    birthDate: p.birth_date,
    telecom: [
      ...(p.phone ? [{ system: 'phone' as const, value: p.phone }] : []),
      ...(p.email ? [{ system: 'email' as const, value: p.email }] : []),
    ],
  };
}

export function createPatientApp() {
  const app = express();
  app.use(express.json());

  app.get('/patients/health', (_req, res) => {
    res.json({ service: 'patient-service', status: 'healthy' });
  });

  app.get('/patients', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    let patients: PatientRecord[];
    if (config.useFallback) {
      patients = readLocalCollection<PatientRecord>('patients').filter(
        (p) => p.tenant_id === tenantId
      );
    } else {
      patients = await withTenantTransaction(tenantId, async (client) => {
        const r = await client.query(
          `SELECT * FROM patients WHERE tenant_id = $1 ORDER BY created_at DESC`,
          [tenantId]
        );
        return r.rows;
      });
    }
    if (req.user!.role === 'patient') {
      patients = patients.filter(
        (p) => p.id === req.user!.sub || p.user_id === req.user!.sub || p.email === req.user!.email
      );
    }
    res.json({ patients });
  });

  app.post(
    '/patients',
    requireAuth,
    requireRole('receptionist', 'admin', 'hospital_admin', 'super_admin', 'doctor'),
    async (req: AuthenticatedRequest, res) => {
      const tenantId = req.user!.tenant_id;
      const {
        name,
        gender = 'unknown',
        birth_date = '1990-01-01',
        phone,
        email,
        abha_id,
        insurance_provider,
        insurance_policy_no,
      } = req.body || {};

      if (!name) {
        res.status(400).json({ error: 'Patient name is required' });
        return;
      }

      const id = `pat-${crypto.randomUUID().slice(0, 8)}`;
      const patient: PatientRecord = {
        id,
        tenant_id: tenantId,
        name,
        gender,
        birth_date,
        phone,
        email,
        abha_id: abha_id || `14-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}-0001`,
        insurance_provider,
        insurance_policy_no,
        created_at: new Date().toISOString(),
      };

      const fhirResource = toFhirPatient(patient);

      if (config.useFallback) {
        const list = readLocalCollection<PatientRecord>('patients');
        if (phone && list.some((p) => p.tenant_id === tenantId && p.phone === phone)) {
          res.status(409).json({ error: 'A patient with this phone number already exists in this hospital' });
          return;
        }
        list.push(patient);
        writeLocalCollection('patients', list);
        const fhirList = readLocalCollection<FhirPatient & Record<string, unknown>>('fhir_patients');
        fhirList.push({ ...fhirResource, tenant_id: tenantId } as FhirPatient & Record<string, unknown>);
        writeLocalCollection('fhir_patients', fhirList);
      } else {
        await withTenantTransaction(tenantId, async (client) => {
          await client.query(
            `INSERT INTO patients (id, tenant_id, name, gender, birth_date, phone, email, abha_id, insurance_provider, insurance_policy_no, created_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
            [
              patient.id,
              patient.tenant_id,
              patient.name,
              patient.gender,
              patient.birth_date,
              patient.phone || null,
              patient.email || null,
              patient.abha_id || null,
              patient.insurance_provider || null,
              patient.insurance_policy_no || null,
              patient.created_at,
            ]
          );
        });
        const col = await getMongoCollection('fhir_patients');
        await col.insertOne({ ...fhirResource, tenant_id: tenantId });
      }

      await publishEvent(KAFKA_TOPICS.PATIENT_ADMITTED, tenantId, {
        patient_id: patient.id,
        name: patient.name,
        abha_id: patient.abha_id,
      });

      await recordAudit({
        tenant_id: tenantId,
        actor_id: req.user!.sub,
        actor_role: req.user!.role,
        action: 'PATIENT_REGISTERED',
        resource_type: 'fhir_patient',
        resource_id: patient.id,
        ip_address: req.ip,
      });

      res.status(201).json({ patient, fhir: fhirResource });
    }
  );

  app.get('/patients/:id/fhir', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    const id = String(req.params.id);
    let patient: PatientRecord | undefined;

    if (config.useFallback) {
      patient = readLocalCollection<PatientRecord>('patients').find(
        (p) => p.id === id && p.tenant_id === tenantId
      );
    } else {
      patient = await withTenantTransaction(tenantId, async (client) => {
        const r = await client.query(
          `SELECT * FROM patients WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
          [id, tenantId]
        );
        return r.rows[0];
      });
    }

    if (!patient) {
      res.status(404).json({ error: 'Patient not found in tenant' });
      return;
    }

    res.json(toFhirPatient(patient));
  });

  return app;
}
