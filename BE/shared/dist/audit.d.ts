import { AuditEvent, UserRole } from './types.js';
export declare function recordAudit(params: {
    tenant_id: string;
    actor_id: string;
    actor_role: UserRole | 'system';
    action: string;
    resource_type: string;
    resource_id: string;
    ip_address?: string;
    metadata?: Record<string, unknown>;
}): Promise<AuditEvent>;
export declare function listAuditLogs(tenantId: string, limit?: number): Promise<AuditEvent[]>;
