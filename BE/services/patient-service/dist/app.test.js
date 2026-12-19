import { describe, it, expect } from 'vitest';
import { signAccessToken } from '@hms/shared';
import { createPatientApp } from './app.js';
describe('Patient Service (HL7 FHIR R4B)', () => {
    it('registers a patient and returns an HL7 FHIR R4B Patient resource', async () => {
        const app = createPatientApp();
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
            const res = await fetch(`http://127.0.0.1:${addr.port}/patients`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ name: 'Test FHIR Patient', gender: 'female' }),
            });
            expect(res.status).toBe(201);
            const data = (await res.json());
            expect(data.fhir.resourceType).toBe('Patient');
            expect(data.fhir.name[0].text).toBe('Test FHIR Patient');
        }
        finally {
            server.close();
        }
    });
});
//# sourceMappingURL=app.test.js.map