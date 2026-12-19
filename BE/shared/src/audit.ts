import crypto from 'node:crypto';
import { config } from './config.js';
import { AuditEvent, KAFKA_TOPICS, UserRole } from './types.js';
import { appendLocalJsonl, readLocalJsonl, withTenantTransaction } from './storage.js';
import { publishEvent } from './eventBus.js';

export async function recordAudit(params: {
  tenant_id: string;
  actor_id: string;
  actor_role: UserRole | 'system';
  action: string;
  resource_type: string;
  resource_id: string;
  ip_address?: string;
  metadata?: Record<string, unknown>;
}): Promise<AuditEvent> {
  const event: AuditEvent = {
    id: crypto.randomUUID(),
    tenant_id: params.tenant_id,
    actor_id: params.actor_id,
    actor_role: params.actor_role,
    action: params.action,
    resource_type: params.resource_type,
    resource_id: params.resource_id,
    ip_address: params.ip_address || '127.0.0.1',
    metadata: params.metadata || {},
    created_at: new Date().toISOString(),
  };

  if (config.useFallback) {
    appendLocalJsonl('audit_logs', event);
  } else {
    await withTenantTransaction(params.tenant_id, async (client) => {
      await client.query(
        `INSERT INTO audit_logs
          (id, tenant_id, actor_id, actor_role, action, resource_type, resource_id, ip_address, metadata, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          event.id,
          event.tenant_id,
          event.actor_id,
          event.actor_role,
          event.action,
          event.resource_type,
          event.resource_id,
          event.ip_address,
          JSON.stringify(event.metadata),
          event.created_at,
        ]
      );
    });
  }

  await publishEvent(KAFKA_TOPICS.AUDIT_EVENTS, params.tenant_id, event as unknown as Record<string, unknown>);
  return event;
}

export async function listAuditLogs(tenantId: string, limit = 100): Promise<AuditEvent[]> {
  if (config.useFallback) {
    const all = readLocalJsonl<AuditEvent>('audit_logs');
    return all
      .filter((e) => e.tenant_id === tenantId)
      .slice(-limit)
      .reverse();
  }
  return withTenantTransaction(tenantId, async (client) => {
    const res = await client.query(
      `SELECT id, tenant_id, actor_id, actor_role, action, resource_type, resource_id, ip_address, metadata, created_at
       FROM audit_logs
       WHERE tenant_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [tenantId, limit]
    );
    return res.rows;
  });
}
