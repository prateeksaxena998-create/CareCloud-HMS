import { describe, it, expect } from 'vitest';
import { signAccessToken } from '@hms/shared';
import { createPharmacyLabApp } from './app.js';
describe('Lab Catalog & Orders Service', () => {
    it('returns the real-world lab catalog and lets a patient book a lab test', async () => {
        const app = createPharmacyLabApp();
        const server = app.listen(0);
        const addr = server.address();
        const token = signAccessToken({
            sub: 'pat-test-1',
            email: 'p@hospa.org',
            name: 'Test Patient',
            role: 'patient',
            tenant_id: 'hosp_A',
        });
        try {
            const catRes = await fetch(`http://127.0.0.1:${addr.port}/lab/catalog?tenant_id=hosp_A`);
            expect(catRes.status).toBe(200);
            const cat = (await catRes.json());
            expect(cat.tests.length).toBeGreaterThanOrEqual(20);
            const orderRes = await fetch(`http://127.0.0.1:${addr.port}/lab/orders`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ test_id: 'test-cbc', payment_method: 'ONLINE', payment_status: 'paid' }),
            });
            expect(orderRes.status).toBe(201);
        }
        finally {
            server.close();
        }
    });
});
//# sourceMappingURL=app.test.js.map