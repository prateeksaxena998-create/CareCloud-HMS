import { describe, it, expect } from 'vitest';
import { signAccessToken } from '@hms/shared';
import { createBillingApp } from './app.js';
describe('Billing & Sandbox Payment Service', () => {
    it('generates an invoice and supports simulated payment rollback', async () => {
        const app = createBillingApp();
        const server = app.listen(0);
        const addr = server.address();
        const token = signAccessToken({
            sub: 'user-rec-a',
            email: 'reception@hospa.org',
            name: 'Reception',
            role: 'receptionist',
            tenant_id: 'hosp_A',
        });
        try {
            const invRes = await fetch(`http://127.0.0.1:${addr.port}/billing/invoices`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    patient_id: 'pat-a-101',
                    items: [{ description: 'Consultation', category: 'consultation', amount: 1000 }],
                }),
            });
            expect(invRes.status).toBe(201);
            const inv = (await invRes.json());
            expect(inv.invoice.total_amount).toBe(1050);
            const failRes = await fetch(`http://127.0.0.1:${addr.port}/billing/invoices/${inv.invoice.id}/pay`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ simulate_failure: true }),
            });
            expect(failRes.status).toBe(402);
        }
        finally {
            server.close();
        }
    });
});
//# sourceMappingURL=app.test.js.map