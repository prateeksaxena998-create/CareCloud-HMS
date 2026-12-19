import crypto from 'node:crypto';
import express from 'express';
import {
  AuthenticatedRequest,
  FhirObservation,
  config,
  getMongoCollection,
  readLocalCollection,
  recordAudit,
  requireAuth,
  requireRole,
  withTenantTransaction,
  writeLocalCollection,
} from '@hms/shared';
import { LabTestCatalogItem, REAL_WORLD_LAB_TESTS } from './catalog.js';

interface LabOrderRecord extends Record<string, unknown> {
  id: string;
  tenant_id: string;
  patient_id: string;
  patient_name: string;
  test_id: string;
  test_name: string;
  category: string;
  price: number;
  payment_method: 'CASH' | 'ONLINE';
  payment_status: 'pending' | 'paid';
  status: 'ordered' | 'completed';
  parameter_results?: Array<{ name: string; value: string; unit: string; normal_range: string }>;
  result_summary?: string;
  attachment_url?: string;
  completed_by?: string;
  completed_at?: string;
  created_at: string;
}

function ensureLabCatalog(tenantId: string): LabTestCatalogItem[] {
  const all = readLocalCollection<LabTestCatalogItem>('lab_catalog');
  const existing = all.filter((t) => t.tenant_id === tenantId);
  if (existing.length > 0) return existing;

  const seeded: LabTestCatalogItem[] = REAL_WORLD_LAB_TESTS.map((t) => ({
    ...t,
    tenant_id: tenantId,
  })) as LabTestCatalogItem[];
  writeLocalCollection('lab_catalog', [...all, ...seeded]);
  return seeded;
}

export function createPharmacyLabApp() {
  const app = express();
  app.use(express.json());

  app.get('/lab/health', (_req, res) => {
    res.json({ service: 'lab-service', status: 'healthy' });
  });

  // Public / Authenticated Lab Test Catalog
  app.get('/lab/catalog', async (req, res) => {
    const tenantId = (req.query.tenant_id as string) || (req.headers['x-tenant-id'] as string) || 'hosp_A';
    const items = ensureLabCatalog(tenantId);
    res.json({ tests: items });
  });

  // Lab Tech / Admin adds a new Lab Test
  app.post(
    '/lab/catalog',
    requireAuth,
    requireRole('lab_tech', 'admin', 'hospital_admin', 'super_admin'),
    async (req: AuthenticatedRequest, res) => {
      const tenantId = req.user!.tenant_id;
      ensureLabCatalog(tenantId);
      const {
        name,
        category = 'Biochemistry',
        price = 500,
        sample_type = 'Serum',
        turnaround_hours = 6,
        description = '',
        parameters = [],
      } = req.body || {};

      if (!name) {
        res.status(400).json({ error: 'Test name is required' });
        return;
      }

      const item: LabTestCatalogItem = {
        id: `test-${crypto.randomUUID().slice(0, 8)}`,
        tenant_id: tenantId,
        name,
        category,
        price: Number(price),
        sample_type,
        turnaround_hours: Number(turnaround_hours),
        description,
        parameters: Array.isArray(parameters) ? parameters : [],
      };
      const all = readLocalCollection<LabTestCatalogItem>('lab_catalog');
      all.push(item);
      writeLocalCollection('lab_catalog', all);
      res.status(201).json({ test: item });
    }
  );

  // Lab Tech / Admin edits a Lab Test
  app.put(
    '/lab/catalog/:id',
    requireAuth,
    requireRole('lab_tech', 'admin', 'hospital_admin', 'super_admin'),
    async (req: AuthenticatedRequest, res) => {
      const tenantId = req.user!.tenant_id;
      const id = String(req.params.id);
      ensureLabCatalog(tenantId);
      const all = readLocalCollection<LabTestCatalogItem>('lab_catalog');
      const item = all.find((t) => t.id === id && t.tenant_id === tenantId);
      if (!item) {
        res.status(404).json({ error: 'Lab test not found' });
        return;
      }
      const { name, category, price, sample_type, turnaround_hours, description, parameters } = req.body || {};
      if (name) item.name = name;
      if (category) item.category = category;
      if (price !== undefined) item.price = Number(price);
      if (sample_type) item.sample_type = sample_type;
      if (turnaround_hours !== undefined) item.turnaround_hours = Number(turnaround_hours);
      if (description !== undefined) item.description = description;
      if (Array.isArray(parameters)) item.parameters = parameters;
      writeLocalCollection('lab_catalog', all);
      res.json({ test: item });
    }
  );

  // List Lab Orders (Patient sees own; Lab/Doctor/Admin sees tenant orders)
  app.get('/lab/orders', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    let orders = readLocalCollection<LabOrderRecord>('lab_orders').filter(
      (o) => o.tenant_id === tenantId
    );
    if (req.user!.role === 'patient') {
      const patients = readLocalCollection<Record<string, any>>('patients');
      const ownIds = new Set(
        patients
          .filter((p) => p.tenant_id === tenantId && (p.user_id === req.user!.sub || p.email === req.user!.email))
          .map((p) => p.id)
      );
      ownIds.add(req.user!.sub);
      orders = orders.filter((o) => ownIds.has(o.patient_id));
    }
    res.json({ lab_orders: orders.reverse() });
  });

  // Patient (or Receptionist/Doctor) books a Lab Test
  app.post(
    '/lab/orders',
    requireAuth,
    requireRole('patient', 'receptionist', 'doctor', 'admin', 'hospital_admin'),
    async (req: AuthenticatedRequest, res) => {
      const tenantId = req.user!.tenant_id;
      const {
        patient_id,
        patient_name = req.user!.name,
        test_id,
        test_name,
        payment_method = 'CASH',
        payment_status = 'pending',
      } = req.body || {};

      const catalog = ensureLabCatalog(tenantId);
      const test = catalog.find((t) => t.id === test_id || t.name === test_name);
      if (!test && !test_name) {
        res.status(400).json({ error: 'test_id or test_name is required' });
        return;
      }

      const patients = readLocalCollection<Record<string, any>>('patients');
      let resolvedPatientId = patient_id;
      let resolvedPhone = '';
      if (!resolvedPatientId) {
        const own = patients.find(
          (p) => p.tenant_id === tenantId && (p.user_id === req.user!.sub || p.email === req.user!.email)
        );
        resolvedPatientId = own?.id || req.user!.sub;
        resolvedPhone = own?.phone || '';
      } else {
        const matchedPat = patients.find((p) => p.tenant_id === tenantId && p.id === resolvedPatientId);
        resolvedPhone = matchedPat?.phone || '';
      }

      const order: LabOrderRecord = {
        id: `lab-${crypto.randomUUID().slice(0, 8)}`,
        tenant_id: tenantId,
        patient_id: resolvedPatientId,
        patient_name,
        patient_phone: resolvedPhone,
        test_id: test?.id || 'custom',
        test_name: test?.name || test_name,
        category: test?.category || 'Diagnostics',
        price: Number(test?.price || 500),
        payment_method: payment_method === 'ONLINE' ? 'ONLINE' : 'CASH',
        payment_status: payment_status === 'paid' ? 'paid' : 'pending',
        status: 'ordered',
        created_at: new Date().toISOString(),
      };

      const list = readLocalCollection<LabOrderRecord>('lab_orders');
      list.push(order);
      writeLocalCollection('lab_orders', list);

      await recordAudit({
        tenant_id: tenantId,
        actor_id: req.user!.sub,
        actor_role: req.user!.role,
        action: 'LAB_TEST_BOOKED',
        resource_type: 'lab_order',
        resource_id: order.id,
        ip_address: req.ip,
      });

      res.status(201).json({ lab_order: order });
    }
  );

  // Pay_Test for Lab Order
  app.post('/lab/orders/:id/pay', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    const id = String(req.params.id);
    const list = readLocalCollection<LabOrderRecord>('lab_orders');
    const order = list.find((o) => o.id === id && o.tenant_id === tenantId);
    if (!order) {
      res.status(404).json({ error: 'Lab order not found' });
      return;
    }
    order.payment_status = 'paid';
    writeLocalCollection('lab_orders', list);
    res.json({ lab_order: order });
  });

  // Lab Tech uploads result & marks completed
  app.post(
    '/lab/orders/:id/result',
    requireAuth,
    requireRole('lab_tech', 'doctor', 'admin', 'hospital_admin'),
    async (req: AuthenticatedRequest, res) => {
      const tenantId = req.user!.tenant_id;
      const id = String(req.params.id);
      const { result_summary, parameter_results = [], attachment_url } = req.body || {};
      if (!result_summary) {
        res.status(400).json({ error: 'result_summary is required' });
        return;
      }

      const list = readLocalCollection<LabOrderRecord>('lab_orders');
      const order = list.find((o) => o.id === id && o.tenant_id === tenantId);
      if (!order) {
        res.status(404).json({ error: 'Lab order not found' });
        return;
      }

      order.status = 'completed';
      order.result_summary = result_summary;
      order.parameter_results = Array.isArray(parameter_results) ? parameter_results : [];
      order.attachment_url = attachment_url;
      order.completed_by = req.user!.name;
      order.completed_at = new Date().toISOString();
      writeLocalCollection('lab_orders', list);

      // Attach to FHIR Observation timeline
      const obsList = readLocalCollection<FhirObservation & Record<string, unknown>>('fhir_observations');
      obsList.push({
        resourceType: 'Observation',
        id: `obs-${crypto.randomUUID().slice(0, 8)}`,
        tenant_id: tenantId,
        status: 'final',
        category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory', display: 'Laboratory' }] }],
        code: { text: order.test_name },
        subject: { reference: `Patient/${order.patient_id}` },
        effectiveDateTime: order.completed_at,
        valueString: result_summary,
        ...(attachment_url ? { attachmentUrl: attachment_url } : {}),
      });
      writeLocalCollection('fhir_observations', obsList);

      await recordAudit({
        tenant_id: tenantId,
        actor_id: req.user!.sub,
        actor_role: req.user!.role,
        action: 'LAB_RESULT_UPLOADED',
        resource_type: 'lab_order',
        resource_id: order.id,
        ip_address: req.ip,
      });

      res.json({ lab_order: order });
    }
  );

  return app;
}
