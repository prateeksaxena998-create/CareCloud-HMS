import { describe, it, expect } from 'vitest';
import { signAccessToken } from '@hms/shared';
import { createSchedulingApp } from './app.js';
describe('Scheduling Service (Redis Distributed Slot Lock)', () => {
    it('prevents double booking on the same doctor & slot', async () => {
        const app = createSchedulingApp();
        const server = app.listen(0);
        const addr = server.address();
        const token = signAccessToken({
            sub: 'pat-test-1',
            email: 'p@hospa.org',
            name: 'Test Patient',
            role: 'patient',
            tenant_id: 'hosp_A',
        });
        const uniqueSlot = `2026-12-20T${Date.now()}:00`;
        try {
            const first = await fetch(`http://127.0.0.1:${addr.port}/appointments`, {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    doctor_id: 'doc-lock-test',
                    slot_time: uniqueSlot,
                }),
            });
            expect(first.status).toBe(201);
            const second = await fetch(`http://127.0.0.1:${addr.port}/appointments`, {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    doctor_id: 'doc-lock-test',
                    slot_time: uniqueSlot,
                }),
            });
            expect(second.status).toBe(409);
        }
        finally {
            server.close();
        }
    });
});
//# sourceMappingURL=app.test.js.map