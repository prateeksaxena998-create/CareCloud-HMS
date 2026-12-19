import { describe, it, expect } from 'vitest';
import { signAccessToken } from '@hms/shared';
import { createClinicalApp } from './app.js';
describe('Clinical Service (Consultation Access Control)', () => {
    it('blocks receptionist from viewing patient health records', async () => {
        const app = createClinicalApp();
        const server = app.listen(0);
        const addr = server.address();
        const token = signAccessToken({
            sub: 'rec-1',
            email: 'rec@hospa.org',
            name: 'Receptionist',
            role: 'receptionist',
            tenant_id: 'hosp_A',
        });
        try {
            const res = await fetch(`http://127.0.0.1:${addr.port}/clinical/pat-101/ehr`, {
                headers: { authorization: `Bearer ${token}` },
            });
            expect(res.status).toBe(403);
        }
        finally {
            server.close();
        }
    });
});
//# sourceMappingURL=app.test.js.map