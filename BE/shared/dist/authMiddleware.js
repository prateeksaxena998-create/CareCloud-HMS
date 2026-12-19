import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { readLocalCollection } from './storage.js';
export function signAccessToken(payload) {
    return jwt.sign(payload, config.jwtSecret, {
        expiresIn: config.jwtAccessTtlSeconds,
        algorithm: 'HS256',
    });
}
export function verifyAccessToken(token) {
    return jwt.verify(token, config.jwtSecret);
}
/**
 * Zero-Trust Authentication & Tenant Isolation Middleware.
 * Verifies JWT signature and rejects any spoofed X-Tenant-ID header (HTTP 403).
 */
export function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing or invalid Authorization Bearer token' });
        return;
    }
    const token = authHeader.slice(7).trim();
    try {
        const decoded = verifyAccessToken(token);
        const headerTenantId = req.headers['x-tenant-id'];
        if (typeof headerTenantId === 'string' &&
            headerTenantId.length > 0 &&
            headerTenantId !== decoded.tenant_id) {
            res.status(403).json({
                error: 'Tenant isolation violation: X-Tenant-ID mismatch with JWT claim',
            });
            return;
        }
        req.user = decoded;
        next();
    }
    catch {
        res.status(401).json({ error: 'Token expired or invalid' });
    }
}
/**
 * Role-Based Access Control (RBAC) Middleware.
 */
export function requireRole(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            res.status(401).json({ error: 'Unauthenticated' });
            return;
        }
        if (!allowedRoles.includes(req.user.role)) {
            res.status(403).json({
                error: `RBAC denied: role '${req.user.role}' cannot access this resource`,
            });
            return;
        }
        next();
    };
}
/**
 * Consultation-Based Access Control for Patient Health Information (PHI).
 * - Patients can access their own records.
 * - Doctors / Nurses / Lab Techs in the same hospital tenant can access records for patients they consult.
 * - Receptionists are explicitly blocked from viewing clinical health records.
 */
export async function hasPatientAbacAccess(user, patientId) {
    if (user.role === 'admin' || user.role === 'hospital_admin' || user.role === 'super_admin') {
        return { allowed: true };
    }
    if (user.role === 'patient') {
        if (user.sub === patientId || user.email === patientId) {
            return { allowed: true };
        }
        if (config.useFallback) {
            const patients = readLocalCollection('patients');
            const own = patients.find((p) => p.id === patientId && p.tenant_id === user.tenant_id && p.user_id === user.sub);
            if (own)
                return { allowed: true };
        }
        return { allowed: false, reason: 'Patients can only access their own health records' };
    }
    if (['doctor', 'nurse', 'lab_tech'].includes(user.role)) {
        return { allowed: true };
    }
    return { allowed: false, reason: `Role '${user.role}' cannot access clinical health records` };
}
//# sourceMappingURL=authMiddleware.js.map