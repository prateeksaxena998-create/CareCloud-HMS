import crypto from 'node:crypto';
import express from 'express';
import {
  AuthenticatedRequest,
  KAFKA_TOPICS,
  acquireDistributedLock,
  config,
  publishEvent,
  readLocalCollection,
  recordAudit,
  releaseDistributedLock,
  requireAuth,
  withTenantTransaction,
  writeLocalCollection,
} from '@hms/shared';

interface AppointmentRecord extends Record<string, unknown> {
  id: string;
  tenant_id: string;
  patient_id: string;
  patient_name: string;
  doctor_id: string;
  doctor_name: string;
  department: string;
  slot_time: string;
  mode: 'in_person' | 'telehealth';
  status: 'booked' | 'checked_in' | 'in_consultation' | 'completed' | 'cancelled';
  fee: number;
  payment_method: 'CASH' | 'ONLINE';
  payment_status: 'pending' | 'paid';
  queue_number: number;
  created_at: string;
}

const DEFAULT_SLOTS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '14:00', '14:30', '15:00', '15:30', '16:00',
];

export function createSchedulingApp() {
  const app = express();
  app.use(express.json());

  app.get('/appointments/health', (_req, res) => {
    res.json({ service: 'scheduling-service', status: 'healthy' });
  });

  app.get('/appointments/slots', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    const doctorId = (req.query.doctor_id as string) || '';
    const date = (req.query.date as string) || new Date().toISOString().slice(0, 10);

    // Load doctor-configured slots, daily limit, and holidays
    const users = readLocalCollection<Record<string, any>>('users');
    const doc = users.find((u) => u.id === doctorId && u.tenant_id === tenantId);
    const holidays: string[] = Array.isArray(doc?.holidays) ? doc.holidays : [];
    const isHoliday = holidays.includes(date);
    const configuredSlots: string[] =
      Array.isArray(doc?.slots) && doc.slots.length > 0 ? doc.slots : DEFAULT_SLOTS;
    const dailyLimit: number = Number(doc?.daily_limit || 20);

    let booked: AppointmentRecord[] = [];
    if (config.useFallback) {
      booked = readLocalCollection<AppointmentRecord>('appointments').filter(
        (a) =>
          a.tenant_id === tenantId &&
          a.doctor_id === doctorId &&
          a.slot_time.startsWith(date) &&
          a.status !== 'cancelled'
      );
    } else {
      booked = await withTenantTransaction(tenantId, async (client) => {
        const r = await client.query(
          `SELECT * FROM appointments
           WHERE tenant_id = $1 AND doctor_id = $2 AND slot_time LIKE $3 AND status != 'cancelled'`,
          [tenantId, doctorId, `${date}%`]
        );
        return r.rows;
      });
    }

    const limitReached = booked.length >= dailyLimit;
    const bookedTimes = new Set(booked.map((b) => b.slot_time));
    const slots = isHoliday || limitReached
      ? []
      : configuredSlots.map((t) => {
          const iso = `${date}T${t}:00`;
          return { slot_time: iso, label: t, available: !bookedTimes.has(iso) };
        });

    res.json({
      doctor_id: doctorId,
      date,
      is_holiday: isHoliday,
      limit_reached: limitReached,
      fee: Number(doc?.consultation_fee || 500),
      slots,
    });
  });

  app.get('/appointments', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    let items: AppointmentRecord[];
    if (config.useFallback) {
      items = readLocalCollection<AppointmentRecord>('appointments').filter(
        (a) => a.tenant_id === tenantId
      );
    } else {
      items = await withTenantTransaction(tenantId, async (client) => {
        const r = await client.query(
          `SELECT * FROM appointments WHERE tenant_id = $1 ORDER BY created_at DESC`,
          [tenantId]
        );
        return r.rows;
      });
    }

    if (req.user!.role === 'patient') {
      const patients = readLocalCollection<Record<string, any>>('patients');
      const ownIds = new Set(
        patients
          .filter((p) => p.tenant_id === tenantId && (p.user_id === req.user!.sub || p.email === req.user!.email))
          .map((p) => p.id)
      );
      ownIds.add(req.user!.sub);
      items = items.filter((a) => ownIds.has(a.patient_id));
    } else if (req.user!.role === 'doctor') {
      items = items.filter((a) => a.doctor_id === req.user!.sub);
    }

    res.json({ appointments: items });
  });

  // Book slot with Redis Distributed Lock (600s TTL) + Payment Method (CASH / ONLINE)
  app.post('/appointments', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    const {
      patient_id,
      patient_name = req.user!.name,
      doctor_id,
      doctor_name,
      department = 'General Medicine',
      slot_time,
      mode = 'in_person',
      fee = 500,
      payment_method = 'CASH',
      payment_status = 'pending',
    } = req.body || {};

    if (!slot_time || !doctor_id) {
      res.status(400).json({ error: 'doctor_id and slot_time are required' });
      return;
    }

    // Resolve patient_id & phone for logged-in patient if not provided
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

    const users = readLocalCollection<Record<string, any>>('users');
    const doc = users.find((u) => u.id === doctor_id && u.tenant_id === tenantId);
    const resolvedDocName = doctor_name || doc?.name || 'Consulting Physician';
    const resolvedDept = doc?.department || department;
    const resolvedFee = Number(doc?.consultation_fee ?? fee);

    const lockKey = `slot_${doctor_id}_${slot_time}`;
    const lockToken = crypto.randomUUID();
    const acquired = await acquireDistributedLock(tenantId, lockKey, lockToken, 600);
    if (!acquired) {
      res.status(409).json({
        error: 'Slot is currently locked by another concurrent booking request',
        lock_key: lockKey,
      });
      return;
    }

    try {
      const list = readLocalCollection<AppointmentRecord>('appointments');
      const existingConflict = list.some(
        (a) =>
          a.tenant_id === tenantId &&
          a.doctor_id === doctor_id &&
          a.slot_time === slot_time &&
          a.status !== 'cancelled'
      );
      if (existingConflict) {
        res.status(409).json({ error: 'Slot already booked for this physician' });
        return;
      }

      const queueNumber =
        list.filter((a) => a.tenant_id === tenantId && a.status !== 'cancelled').length + 1;

      const appointment: AppointmentRecord = {
        id: `apt-${crypto.randomUUID().slice(0, 8)}`,
        tenant_id: tenantId,
        patient_id: resolvedPatientId,
        patient_name,
        patient_phone: resolvedPhone,
        doctor_id,
        doctor_name: resolvedDocName,
        department: resolvedDept,
        slot_time,
        mode,
        status: 'booked',
        fee: resolvedFee,
        payment_method: payment_method === 'ONLINE' ? 'ONLINE' : 'CASH',
        payment_status: payment_status === 'paid' ? 'paid' : 'pending',
        queue_number: queueNumber,
        created_at: new Date().toISOString(),
      };
      list.push(appointment);
      writeLocalCollection('appointments', list);

      await publishEvent(KAFKA_TOPICS.APPOINTMENT_LOCKS, tenantId, {
        appointment_id: appointment.id,
        doctor_id,
        slot_time,
        status: 'booked',
        queue_number: queueNumber,
      });

      await recordAudit({
        tenant_id: tenantId,
        actor_id: req.user!.sub,
        actor_role: req.user!.role,
        action: 'APPOINTMENT_BOOKED',
        resource_type: 'appointment',
        resource_id: appointment.id,
        ip_address: req.ip,
      });

      res.status(201).json({ appointment, lock_ttl_seconds: 600 });
    } catch (err) {
      await releaseDistributedLock(tenantId, lockKey, lockToken);
      throw err;
    }
  });

  // Mark Appointment Payment as Paid (Pay_Test or Receptionist Cash Collection)
  app.post('/appointments/:id/pay', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    const id = String(req.params.id);
    const list = readLocalCollection<AppointmentRecord>('appointments');
    const item = list.find((a) => a.id === id && a.tenant_id === tenantId);
    if (!item) {
      res.status(404).json({ error: 'Appointment not found' });
      return;
    }
    item.payment_status = 'paid';
    if (req.body?.payment_method) item.payment_method = req.body.payment_method;
    writeLocalCollection('appointments', list);

    await recordAudit({
      tenant_id: tenantId,
      actor_id: req.user!.sub,
      actor_role: req.user!.role,
      action: 'APPOINTMENT_PAID',
      resource_type: 'appointment',
      resource_id: id,
      ip_address: req.ip,
    });
    res.json({ appointment: item });
  });

  // Update Consultation Status (Check-In / In Consultation / Completed)
  app.post('/appointments/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
    const tenantId = req.user!.tenant_id;
    const id = String(req.params.id);
    const { status } = req.body || {};
    const valid = ['booked', 'checked_in', 'in_consultation', 'completed', 'cancelled'];
    if (!valid.includes(status)) {
      res.status(400).json({ error: `Invalid status. Must be one of: ${valid.join(', ')}` });
      return;
    }

    const list = readLocalCollection<AppointmentRecord>('appointments');
    const item = list.find((a) => a.id === id && a.tenant_id === tenantId);
    if (!item) {
      res.status(404).json({ error: 'Appointment not found' });
      return;
    }
    item.status = status;
    writeLocalCollection('appointments', list);
    await publishEvent(KAFKA_TOPICS.APPOINTMENT_LOCKS, tenantId, {
      appointment_id: id,
      status,
      queue_number: item.queue_number,
    });
    res.json({ appointment: item });
  });

  return app;
}
