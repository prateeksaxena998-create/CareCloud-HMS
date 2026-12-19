import crypto from 'node:crypto';
import express from 'express';
import {
  AuthenticatedRequest,
  KAFKA_TOPICS,
  config,
  publishEvent,
  readLocalCollection,
  recordAudit,
  requireAuth,
  requireRole,
  withTenantTransaction,
  writeLocalCollection,
} from '@hms/shared';

interface LineItem {
  description: string;
  category: 'consultation' | 'lab' | 'pharmacy';
  amount: number;
}

interface BillRecord extends Record<string, unknown> {
  id: string;
  tenant_id: string;
  patient_id: string;
  items: LineItem[];
  subtotal: number;
  tax_amount: number;
  insurance_discount: number;
  total_amount: number;
  status: 'pending' | 'paid' | 'failed';
  receipt_id?: string;
  created_at: string;
}

export function createBillingApp() {
  const app = express();
  app.use(express.json());

  app.get('/billing/health', (_req, res) => {
    res.json({ service: 'billing-service', status: 'healthy' });
  });

  app.get('/billing/invoices', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    let bills: BillRecord[];
    if (config.useFallback) {
      bills = readLocalCollection<BillRecord>('bills').filter((b) => b.tenant_id === tenantId);
    } else {
      bills = await withTenantTransaction(tenantId, async (client) => {
        const r = await client.query(
          `SELECT * FROM bills WHERE tenant_id = $1 ORDER BY created_at DESC`,
          [tenantId]
        );
        return r.rows;
      });
    }
    if (req.user!.role === 'patient') {
      bills = bills.filter((b) => b.patient_id === req.user!.sub);
    }
    res.json({ invoices: bills });
  });

  app.post(
    '/billing/invoices',
    requireAuth,
    requireRole('receptionist', 'admin', 'doctor'),
    async (req: AuthenticatedRequest, res) => {
      const tenantId = req.user!.tenant_id;
      const { patient_id, items = [], tax_rate = 0.05, insurance_discount = 0 } = req.body || {};
      if (!patient_id || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'patient_id and items[] are required' });
        return;
      }

      const subtotal = items.reduce((s: number, it: LineItem) => s + Number(it.amount || 0), 0);
      const taxAmount = Number((subtotal * Number(tax_rate)).toFixed(2));
      const discount = Number(insurance_discount || 0);
      const total = Math.max(0, Number((subtotal + taxAmount - discount).toFixed(2)));

      const bill: BillRecord = {
        id: `inv-${crypto.randomUUID().slice(0, 8)}`,
        tenant_id: tenantId,
        patient_id,
        items,
        subtotal,
        tax_amount: taxAmount,
        insurance_discount: discount,
        total_amount: total,
        status: 'pending',
        created_at: new Date().toISOString(),
      };

      if (config.useFallback) {
        const list = readLocalCollection<BillRecord>('bills');
        list.push(bill);
        writeLocalCollection('bills', list);
      } else {
        await withTenantTransaction(tenantId, async (client) => {
          await client.query(
            `INSERT INTO bills (id, tenant_id, patient_id, items, subtotal, tax_amount, insurance_discount, total_amount, status, created_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
            [
              bill.id,
              bill.tenant_id,
              bill.patient_id,
              JSON.stringify(bill.items),
              bill.subtotal,
              bill.tax_amount,
              bill.insurance_discount,
              bill.total_amount,
              bill.status,
              bill.created_at,
            ]
          );
        });
      }

      await publishEvent(KAFKA_TOPICS.BILL_GENERATED, tenantId, {
        invoice_id: bill.id,
        patient_id,
        total_amount: total,
      });

      await recordAudit({
        tenant_id: tenantId,
        actor_id: req.user!.sub,
        actor_role: req.user!.role,
        action: 'BILL_GENERATED',
        resource_type: 'invoice',
        resource_id: bill.id,
        ip_address: req.ip,
      });

      res.status(201).json({ invoice: bill });
    }
  );

  // Sandbox Mock Payment Gateway
  app.post('/billing/invoices/:id/pay', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    const id = String(req.params.id);
    const { simulate_failure = false } = req.body || {};

    if (simulate_failure) {
      await recordAudit({
        tenant_id: tenantId,
        actor_id: req.user!.sub,
        actor_role: req.user!.role,
        action: 'SANDBOX_PAYMENT_FAILED_ROLLBACK',
        resource_type: 'invoice',
        resource_id: id,
        ip_address: req.ip,
      });
      res.status(402).json({
        error: 'Sandbox Payment Gateway: Simulated card decline — transaction rolled back',
      });
      return;
    }

    const receiptId = `rcpt-${crypto.randomUUID().slice(0, 8)}`;

    if (config.useFallback) {
      const list = readLocalCollection<BillRecord>('bills');
      const bill = list.find((b) => b.id === id && b.tenant_id === tenantId);
      if (!bill) {
        res.status(404).json({ error: 'Invoice not found' });
        return;
      }
      bill.status = 'paid';
      bill.receipt_id = receiptId;
      writeLocalCollection('bills', list);
      res.json({ invoice: bill, receipt_id: receiptId, gateway: 'HMS-Sandbox-Pay' });
      return;
    }

    const updated = await withTenantTransaction(tenantId, async (client) => {
      const r = await client.query(
        `UPDATE bills SET status = 'paid', receipt_id = $1 WHERE id = $2 AND tenant_id = $3 RETURNING *`,
        [receiptId, id, tenantId]
      );
      return r.rows[0];
    });
    if (!updated) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }
    res.json({ invoice: updated, receipt_id: receiptId, gateway: 'HMS-Sandbox-Pay' });
  });

  // Export Insurance Claim JSON
  app.get('/billing/invoices/:id/claim', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    const id = String(req.params.id);
    let bill: BillRecord | undefined;

    if (config.useFallback) {
      bill = readLocalCollection<BillRecord>('bills').find(
        (b) => b.id === id && b.tenant_id === tenantId
      );
    } else {
      bill = await withTenantTransaction(tenantId, async (client) => {
        const r = await client.query(
          `SELECT * FROM bills WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
          [id, tenantId]
        );
        return r.rows[0];
      });
    }

    if (!bill) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }

    res.json({
      claim_standard: 'ABDM-NHCX-FHIR-Claim-v1',
      claim_id: `clm-${bill.id}`,
      tenant_id: tenantId,
      patient_id: bill.patient_id,
      bill_reference: bill.id,
      total_claimed: bill.total_amount,
      insurance_discount: bill.insurance_discount,
      items: bill.items,
      generated_at: new Date().toISOString(),
    });
  });

  return app;
}
