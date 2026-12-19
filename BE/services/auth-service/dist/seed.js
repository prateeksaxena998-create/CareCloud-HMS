import crypto from 'node:crypto';
import { argon2id } from '@noble/hashes/argon2';
import { bytesToHex, randomBytes } from '@noble/hashes/utils';
import { config, readLocalCollection, writeLocalCollection, withTenantTransaction, } from '@hms/shared';
export function hashPasswordArgon2id(password) {
    const salt = randomBytes(16);
    const hash = argon2id(password, salt, { t: 2, m: 16384, p: 1 });
    return `argon2id$${bytesToHex(salt)}$${bytesToHex(hash)}`;
}
export function verifyPasswordArgon2id(password, stored) {
    const parts = stored.split('$');
    if (parts.length !== 3 || parts[0] !== 'argon2id')
        return false;
    const salt = Uint8Array.from(Buffer.from(parts[1], 'hex'));
    const expected = parts[2];
    const actual = bytesToHex(argon2id(password, salt, { t: 2, m: 16384, p: 1 }));
    return crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
}
export async function ensureSeedData() {
    if (!config.useFallback)
        return;
    const tenants = readLocalCollection('tenants');
    if (tenants.length === 0) {
        writeLocalCollection('tenants', [
            {
                id: 'hosp_A',
                name: 'Apollo Cloud Hospital',
                city: 'Pune',
                address: 'Baner Road, Pune, Maharashtra 411045',
                phone: '+91-20-6720-4000',
                region: 'ap-south-1',
                departments: ['Cardiology', 'Neurology', 'Orthopedics', 'Pediatrics', 'General Medicine', 'Dermatology'],
                status: 'active',
                created_at: new Date().toISOString(),
            },
            {
                id: 'hosp_B',
                name: 'Manipal Digital Health',
                city: 'Bengaluru',
                address: 'HAL Old Airport Road, Bengaluru 560017',
                phone: '+91-80-2502-4444',
                region: 'ap-south-1',
                departments: ['Cardiology', 'Oncology', 'Endocrinology', 'Gastroenterology', 'General Medicine'],
                status: 'active',
                created_at: new Date().toISOString(),
            },
        ]);
    }
}
export async function saveRefreshToken(tenantId, userId, token, ttlSeconds) {
    if (config.useFallback) {
        const tokens = readLocalCollection('refresh_tokens').filter((t) => Number(t.expires_at) > Date.now());
        tokens.push({
            token,
            tenant_id: tenantId,
            user_id: userId,
            expires_at: Date.now() + ttlSeconds * 1000,
        });
        writeLocalCollection('refresh_tokens', tokens);
        return;
    }
    await withTenantTransaction(tenantId, async (client) => {
        await client.query(`INSERT INTO refresh_tokens (token, tenant_id, user_id, expires_at)
       VALUES ($1, $2, $3, NOW() + ($4 || ' seconds')::INTERVAL)`, [token, tenantId, userId, ttlSeconds]);
    });
}
//# sourceMappingURL=seed.js.map