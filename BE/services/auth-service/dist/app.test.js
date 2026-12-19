import { describe, it, expect } from 'vitest';
import { createAuthApp } from './app.js';
import { hashPasswordArgon2id, verifyPasswordArgon2id } from './seed.js';
async function post(server, path, body) {
    const addr = server.address();
    const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) };
}
describe('Auth & IAM Service (Argon2id + Rotating Refresh Tokens)', () => {
    it('hashes and verifies passwords using Argon2id with unique salts', () => {
        const h1 = hashPasswordArgon2id('Secret@123');
        const h2 = hashPasswordArgon2id('Secret@123');
        expect(h1).not.toBe(h2);
        expect(h1.startsWith('argon2id$')).toBe(true);
        expect(verifyPasswordArgon2id('Secret@123', h1)).toBe(true);
        expect(verifyPasswordArgon2id('WrongPass', h1)).toBe(false);
    });
    it('registers a patient with phone (optional email), issues 15-min JWT, and rotates refresh tokens', async () => {
        const app = createAuthApp();
        const server = app.listen(0);
        const phone = `+91-98${String(Date.now()).slice(-8)}`;
        try {
            const reg = await post(server, '/auth/register', {
                phone,
                password: 'Password@123',
                name: 'Test Patient',
                role: 'patient',
                tenant_id: 'hosp_A',
            });
            expect(reg.status).toBe(201);
            const login = await post(server, '/auth/login', {
                phone,
                password: 'Password@123',
                tenant_id: 'hosp_A',
            });
            expect(login.status).toBe(200);
            expect(login.body.access_token).toBeTruthy();
            expect(login.body.refresh_token).toBeTruthy();
            const firstRefresh = await post(server, '/auth/refresh', {
                refresh_token: login.body.refresh_token,
                tenant_id: 'hosp_A',
            });
            expect(firstRefresh.status).toBe(200);
            expect(firstRefresh.body.refresh_token).not.toBe(login.body.refresh_token);
            const replay = await post(server, '/auth/refresh', {
                refresh_token: login.body.refresh_token,
                tenant_id: 'hosp_A',
            });
            expect(replay.status).toBe(401);
        }
        finally {
            server.close();
        }
    });
});
//# sourceMappingURL=app.test.js.map