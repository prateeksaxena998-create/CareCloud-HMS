import { describe, it, expect } from 'vitest';
import { signAccessToken } from '@hms/shared';
import { createGatewayApp } from './app.js';
async function request(server, path, headers = {}) {
    const addr = server.address();
    const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, { headers });
    const body = (await res.json());
    return { status: res.status, body };
}
describe('API Gateway Security & Tenant Isolation', () => {
    it('returns healthy status on /health', async () => {
        const app = createGatewayApp();
        const server = app.listen(0);
        try {
            const res = await request(server, '/health');
            expect(res.status).toBe(200);
            expect(res.body.status).toBe('healthy');
        }
        finally {
            server.close();
        }
    });
    it('rejects unauthenticated requests to protected routes with 401', async () => {
        const app = createGatewayApp();
        const server = app.listen(0);
        try {
            const res = await request(server, '/api/patients');
            expect(res.status).toBe(401);
        }
        finally {
            server.close();
        }
    });
    it('blocks spoofed X-Tenant-ID header with 403', async () => {
        const app = createGatewayApp();
        const server = app.listen(0);
        try {
            const token = signAccessToken({
                sub: 'u-1',
                email: 'doc@hospa.org',
                name: 'Dr. A',
                role: 'doctor',
                tenant_id: 'hosp_A',
                department: 'Cardiology',
            });
            const res = await request(server, '/api/patients', {
                Authorization: `Bearer ${token}`,
                'X-Tenant-ID': 'hosp_B',
            });
            expect(res.status).toBe(403);
            expect(String(res.body.error)).toContain('X-Tenant-ID');
        }
        finally {
            server.close();
        }
    });
});
//# sourceMappingURL=app.test.js.map