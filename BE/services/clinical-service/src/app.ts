import crypto from 'node:crypto';
import express from 'express';
import {
  AuthenticatedRequest,
  FhirCondition,
  FhirObservation,
  KAFKA_TOPICS,
  config,
  createPresignedAttachmentUrl,
  getMongoCollection,
  hasPatientAbacAccess,
  publishEvent,
  readLocalCollection,
  recordAudit,
  requireAuth,
  requireRole,
  writeLocalCollection,
} from '@hms/shared';

export interface StructuredPrescription extends Record<string, unknown> {
  id: string;
  tenant_id: string;
  appointment_id?: string;
  version: number;
  patient_id: string;
  patient_name: string;
  doctor_id: string;
  doctor_name: string;
  doctor_department: string;
  doctor_license: string;
  hospital_name: string;
  hospital_address: string;
  hospital_phone: string;
  diagnosis: string;
  clinical_notes: string;
  medicines: Array<{
    name: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions: string;
  }>;
  created_at: string;
}

export function createClinicalApp() {
  const app = express();
  app.use(express.json());

  app.get('/clinical/health', (_req, res) => {
    res.json({ service: 'clinical-service', status: 'healthy' });
  });

  // Get Patient Health Records (Prescriptions, Lab Reports, Conditions, Observations)
  app.get('/clinical/:patientId/ehr', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const patientId = String(req.params.patientId);

    const abac = await hasPatientAbacAccess(user, patientId);
    if (!abac.allowed) {
      res.status(403).json({ error: abac.reason });
      return;
    }

    // Match both pat-xxx and user-id if linked
    const patients = readLocalCollection<Record<string, any>>('patients');
    const matchedIds = new Set<string>([patientId]);
    for (const p of patients) {
      if (p.tenant_id === user.tenant_id && (p.id === patientId || p.user_id === patientId)) {
        matchedIds.add(p.id);
        if (p.user_id) matchedIds.add(p.user_id);
      }
    }

    const conditions = readLocalCollection<FhirCondition & Record<string, unknown>>('fhir_conditions').filter(
      (c) =>
        c.tenant_id === user.tenant_id &&
        Array.from(matchedIds).some((id) => c.subject?.reference === `Patient/${id}`)
    );
    const observations = readLocalCollection<FhirObservation & Record<string, unknown>>('fhir_observations').filter(
      (o) =>
        o.tenant_id === user.tenant_id &&
        Array.from(matchedIds).some((id) => o.subject?.reference === `Patient/${id}`)
    );
    const prescriptions = readLocalCollection<StructuredPrescription>('clinical_prescriptions').filter(
      (rx) => rx.tenant_id === user.tenant_id && matchedIds.has(rx.patient_id)
    );
    const labReports = readLocalCollection<Record<string, any>>('lab_orders').filter(
      (l) => l.tenant_id === user.tenant_id && matchedIds.has(l.patient_id) && l.status === 'completed'
    );

    await recordAudit({
      tenant_id: user.tenant_id,
      actor_id: user.sub,
      actor_role: user.role,
      action: 'PHI_RECORDS_VIEWED',
      resource_type: 'fhir_ehr',
      resource_id: patientId,
      ip_address: req.ip,
    });

    res.json({
      resourceType: 'Bundle',
      type: 'collection',
      patient_id: patientId,
      conditions,
      observations,
      prescriptions: prescriptions.reverse(),
      lab_reports: labReports.reverse(),
    });
  });

  // Upsert / Versioned Prescription (Auto-saved on checkout; creates v2+ if editing completed appointment)
  app.post(
    '/clinical/prescriptions/upsert',
    requireAuth,
    requireRole('doctor', 'admin', 'hospital_admin'),
    async (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const {
        patient_id,
        patient_name,
        appointment_id,
        diagnosis,
        clinical_notes = '',
        medicines = [],
        create_new_version = false,
      } = req.body || {};

      if (!patient_id || (!diagnosis && !clinical_notes && (!Array.isArray(medicines) || medicines.length === 0))) {
        res.status(400).json({ error: 'patient_id and prescription content are required' });
        return;
      }

      const list = readLocalCollection<StructuredPrescription>('clinical_prescriptions');
      const existingForApt = appointment_id
        ? list.filter((p) => p.tenant_id === user.tenant_id && p.appointment_id === appointment_id)
        : [];

      // If not creating a new version and an active draft exists for this appointment, update it in place
      if (!create_new_version && existingForApt.length > 0) {
        const latest = existingForApt[existingForApt.length - 1];
        latest.diagnosis = diagnosis || latest.diagnosis;
        latest.clinical_notes = clinical_notes;
        latest.medicines = Array.isArray(medicines) ? medicines : [];
        latest.updated_at = new Date().toISOString();
        writeLocalCollection('clinical_prescriptions', list);
        res.json({ prescription: latest, updated: true });
        return;
      }

      const maxVer = existingForApt.reduce((m, p) => Math.max(m, Number(p.version || 1)), 0);
      const nextVersion = maxVer + 1;

      const tenants = readLocalCollection<Record<string, any>>('tenants');
      const hosp = tenants.find((t) => t.id === user.tenant_id);
      const users = readLocalCollection<Record<string, any>>('users');
      const doc = users.find((u) => u.id === user.sub);
      const patients = readLocalCollection<Record<string, any>>('patients');
      const pat = patients.find((p) => p.id === patient_id || p.user_id === patient_id);

      const rx: StructuredPrescription = {
        id: `rx-${crypto.randomUUID().slice(0, 8)}`,
        tenant_id: user.tenant_id,
        appointment_id,
        version: nextVersion,
        patient_id,
        patient_name: patient_name || pat?.name || 'Patient',
        doctor_id: user.sub,
        doctor_name: doc?.name || user.name,
        doctor_department: doc?.department || user.department || 'General Medicine',
        doctor_license: doc?.license_no || 'MCI-REG-2026',
        hospital_name: hosp?.name || 'CareCloud Hospital',
        hospital_address: hosp?.address || '',
        hospital_phone: hosp?.phone || '',
        diagnosis: diagnosis || 'General consultation',
        clinical_notes,
        medicines: Array.isArray(medicines) ? medicines : [],
        created_at: new Date().toISOString(),
      };

      list.push(rx);
      writeLocalCollection('clinical_prescriptions', list);

      await publishEvent(KAFKA_TOPICS.PRESCRIPTION_SIGNED, user.tenant_id, {
        prescription_id: rx.id,
        version: nextVersion,
        patient_id,
        diagnosis: rx.diagnosis,
        doctor_id: user.sub,
      });

      await recordAudit({
        tenant_id: user.tenant_id,
        actor_id: user.sub,
        actor_role: user.role,
        action: nextVersion > 1 ? 'PRESCRIPTION_VERSION_CREATED' : 'PRESCRIPTION_SIGNED',
        resource_type: 'prescription',
        resource_id: rx.id,
        ip_address: req.ip,
      });

      res.status(201).json({ prescription: rx });
    }
  );

  // Create Structured Prescription with Doctor Letterhead
  app.post(
    '/clinical/prescriptions',
    requireAuth,
    requireRole('doctor', 'admin', 'hospital_admin'),
    async (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const {
        patient_id,
        patient_name,
        appointment_id,
        diagnosis,
        clinical_notes = '',
        medicines = [],
      } = req.body || {};

      if (!patient_id || !diagnosis) {
        res.status(400).json({ error: 'patient_id and diagnosis are required' });
        return;
      }

      const tenants = readLocalCollection<Record<string, any>>('tenants');
      const hosp = tenants.find((t) => t.id === user.tenant_id);
      const users = readLocalCollection<Record<string, any>>('users');
      const doc = users.find((u) => u.id === user.sub);
      const patients = readLocalCollection<Record<string, any>>('patients');
      const pat = patients.find((p) => p.id === patient_id || p.user_id === patient_id);

      const rx: StructuredPrescription = {
        id: `rx-${crypto.randomUUID().slice(0, 8)}`,
        tenant_id: user.tenant_id,
        appointment_id,
        version: 1,
        patient_id,
        patient_name: patient_name || pat?.name || 'Patient',
        doctor_id: user.sub,
        doctor_name: doc?.name || user.name,
        doctor_department: doc?.department || user.department || 'General Medicine',
        doctor_license: doc?.license_no || 'MCI-REG-2026',
        hospital_name: hosp?.name || 'CareCloud Hospital',
        hospital_address: hosp?.address || '',
        hospital_phone: hosp?.phone || '',
        diagnosis,
        clinical_notes,
        medicines: Array.isArray(medicines) ? medicines : [],
        created_at: new Date().toISOString(),
      };

      const list = readLocalCollection<StructuredPrescription>('clinical_prescriptions');
      list.push(rx);
      writeLocalCollection('clinical_prescriptions', list);

      // Also record FHIR Condition
      const condition: FhirCondition = {
        resourceType: 'Condition',
        id: `cond-${crypto.randomUUID().slice(0, 8)}`,
        tenant_id: user.tenant_id,
        clinicalStatus: {
          coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }],
        },
        code: { text: diagnosis },
        subject: { reference: `Patient/${patient_id}` },
        asserter: { reference: `Practitioner/${user.sub}` },
        recordedDate: rx.created_at,
        ...(clinical_notes ? { note: [{ text: clinical_notes }] } : {}),
      };
      const conds = readLocalCollection<FhirCondition & Record<string, unknown>>('fhir_conditions');
      conds.push(condition as FhirCondition & Record<string, unknown>);
      writeLocalCollection('fhir_conditions', conds);

      await publishEvent(KAFKA_TOPICS.PRESCRIPTION_SIGNED, user.tenant_id, {
        prescription_id: rx.id,
        patient_id,
        diagnosis,
        doctor_id: user.sub,
      });

      await recordAudit({
        tenant_id: user.tenant_id,
        actor_id: user.sub,
        actor_role: user.role,
        action: 'PRESCRIPTION_SIGNED',
        resource_type: 'prescription',
        resource_id: rx.id,
        ip_address: req.ip,
      });

      res.status(201).json({ prescription: rx });
    }
  );

  // Log Diagnosis as HL7 FHIR R4B Condition
  app.post(
    '/clinical/conditions',
    requireAuth,
    requireRole('doctor', 'admin', 'hospital_admin'),
    async (req: AuthenticatedRequest, res) => {
      const user = req.user!;
      const { patient_id, diagnosis, icd10_code = 'I10', notes } = req.body || {};
      if (!patient_id || !diagnosis) {
        res.status(400).json({ error: 'patient_id and diagnosis are required' });
        return;
      }

      const condition: FhirCondition = {
        resourceType: 'Condition',
        id: `cond-${crypto.randomUUID().slice(0, 8)}`,
        tenant_id: user.tenant_id,
        clinicalStatus: {
          coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }],
        },
        code: {
          text: diagnosis,
          coding: [{ system: 'http://hl7.org/fhir/sid/icd-10', code: icd10_code, display: diagnosis }],
        },
        subject: { reference: `Patient/${patient_id}` },
        asserter: { reference: `Practitioner/${user.sub}` },
        recordedDate: new Date().toISOString(),
        ...(notes ? { note: [{ text: notes }] } : {}),
      };

      if (config.useFallback) {
        const list = readLocalCollection<FhirCondition & Record<string, unknown>>('fhir_conditions');
        list.push(condition as FhirCondition & Record<string, unknown>);
        writeLocalCollection('fhir_conditions', list);
      } else {
        const col = await getMongoCollection<FhirCondition>('fhir_conditions');
        await col.insertOne(condition);
      }

      await publishEvent(KAFKA_TOPICS.ENCOUNTER_SIGNED, user.tenant_id, {
        condition_id: condition.id,
        patient_id,
        diagnosis,
        doctor_id: user.sub,
      });

      res.status(201).json({ condition });
    }
  );

  // AWS S3 + KMS AES-256 Pre-signed Upload URL
  app.post(
    '/clinical/attachments/presign',
    requireAuth,
    requireRole('doctor', 'lab_tech', 'nurse', 'admin', 'hospital_admin'),
    async (req: AuthenticatedRequest, res) => {
      const { file_name = 'scan.pdf', content_type = 'application/pdf' } = req.body || {};
      const presigned = await createPresignedAttachmentUrl(
        req.user!.tenant_id,
        file_name,
        content_type
      );
      res.json(presigned);
    }
  );

  return app;
}
