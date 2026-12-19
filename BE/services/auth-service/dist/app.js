import crypto from 'node:crypto';
import express from 'express';
import { config, listAuditLogs, readLocalCollection, recordAudit, requireAuth, requireRole, signAccessToken, withTenantTransaction, writeLocalCollection, } from '@hms/shared';
import { ensureSeedData, hashPasswordArgon2id, saveRefreshToken, verifyPasswordArgon2id, } from './seed.js';
const DEFAULT_DOCTOR_SLOTS = [
    '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
    '14:00', '14:30', '15:00', '15:30', '16:00',
];
const ILLNESS_TO_DEPARTMENT = {
    heart: ['Cardiology'],
    chest: ['Cardiology', 'General Medicine'],
    bp: ['Cardiology', 'General Medicine'],
    hypertension: ['Cardiology'],
    headache: ['Neurology', 'General Medicine'],
    migraine: ['Neurology'],
    stroke: ['Neurology'],
    bone: ['Orthopedics'],
    fracture: ['Orthopedics'],
    joint: ['Orthopedics'],
    knee: ['Orthopedics'],
    fever: ['General Medicine', 'Pediatrics'],
    cold: ['General Medicine'],
    cough: ['General Medicine'],
    diabetes: ['Endocrinology', 'General Medicine'],
    thyroid: ['Endocrinology'],
    skin: ['Dermatology'],
    rash: ['Dermatology'],
    child: ['Pediatrics'],
    stomach: ['Gastroenterology'],
    liver: ['Gastroenterology'],
};
export function createAuthApp() {
    const app = express();
    app.use(express.json());
    app.get('/auth/health', (_req, res) => {
        res.json({ service: 'auth-service', status: 'healthy' });
    });
    // Public hospital list for Landing Page & Signup
    app.get('/tenants/public', async (_req, res) => {
        await ensureSeedData();
        const tenants = readLocalCollection('tenants');
        res.json({ tenants });
    });
    // Public doctor directory (active & approved doctors)
    app.get('/doctors/public', async (req, res) => {
        await ensureSeedData();
        const tenantId = req.query.tenant_id;
        const q = String(req.query.q || '').toLowerCase().trim();
        const users = readLocalCollection('users')
            .filter((u) => u.role === 'doctor' && u.status === 'active')
            .filter((u) => (!tenantId ? true : u.tenant_id === tenantId))
            .filter((u) => {
            if (!q)
                return true;
            const deptList = u.departments || (u.department ? [u.department] : []);
            return (u.name.toLowerCase().includes(q) ||
                deptList.some((d) => d.toLowerCase().includes(q)));
        })
            .map(({ password_hash: _pw, ...safe }) => safe);
        res.json({ doctors: users });
    });
    // Global Search across Hospitals, Doctors, Departments/Illnesses, and Lab Tests
    app.get('/search', async (req, res) => {
        await ensureSeedData();
        const q = String(req.query.q || '').toLowerCase().trim();
        if (!q) {
            res.json({ hospitals: [], doctors: [], lab_tests: [], matched_departments: [] });
            return;
        }
        const tenants = readLocalCollection('tenants');
        const hospitals = tenants.filter((t) => t.name?.toLowerCase().includes(q) ||
            t.city?.toLowerCase().includes(q) ||
            (t.departments || []).some((d) => d.toLowerCase().includes(q)));
        const matchedDepts = new Set();
        for (const [kw, depts] of Object.entries(ILLNESS_TO_DEPARTMENT)) {
            if (q.includes(kw) || kw.includes(q)) {
                depts.forEach((d) => matchedDepts.add(d));
            }
        }
        const doctors = readLocalCollection('users')
            .filter((u) => u.role === 'doctor' && u.status === 'active')
            .filter((u) => {
            const deptList = u.departments || (u.department ? [u.department] : []);
            return (u.name.toLowerCase().includes(q) ||
                deptList.some((d) => d.toLowerCase().includes(q) || matchedDepts.has(d)));
        })
            .map(({ password_hash: _pw, ...safe }) => safe);
        const labTests = readLocalCollection('lab_catalog').filter((t) => t.name?.toLowerCase().includes(q) ||
            t.category?.toLowerCase().includes(q));
        res.json({
            hospitals,
            doctors,
            lab_tests: labTests.slice(0, 10),
            matched_departments: Array.from(matchedDepts),
        });
    });
    // Register (Role-specific fields)
    app.post('/auth/register', async (req, res) => {
        await ensureSeedData();
        const { email, password, name, role = 'patient', tenant_id = 'hosp_A', department, departments, license_no, consultation_fee = 500, phone, birth_date = '1990-01-01', gender = 'unknown', } = req.body || {};
        if (!phone || !password || !name) {
            res.status(400).json({ error: 'phone, password, and name are required' });
            return;
        }
        const resolvedDepts = Array.isArray(departments) && departments.length > 0
            ? departments
            : department
                ? [department]
                : [];
        if (role === 'doctor' && resolvedDepts.length === 0) {
            res.status(400).json({ error: 'At least one department is required for doctor registration' });
            return;
        }
        const passwordHash = hashPasswordArgon2id(password);
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const status = role === 'doctor' ? 'pending_approval' : 'active';
        if (config.useFallback) {
            const users = readLocalCollection('users');
            if (users.some((u) => u.phone === phone && u.tenant_id === tenant_id)) {
                res.status(409).json({ error: 'An account with this phone number already exists in this hospital' });
                return;
            }
            const user = {
                id,
                tenant_id,
                phone,
                email: email || '',
                name,
                role,
                ...(role === 'doctor'
                    ? {
                        department: resolvedDepts.join(', '),
                        departments: resolvedDepts,
                        license_no: license_no || `MCI-${Math.floor(10000 + Math.random() * 90000)}`,
                        consultation_fee: Number(consultation_fee || 500),
                        slots: DEFAULT_DOCTOR_SLOTS,
                        daily_limit: 20,
                        holidays: [],
                    }
                    : {}),
                status,
                last_hospital_id: tenant_id,
                password_hash: passwordHash,
                created_at: now,
            };
            users.push(user);
            writeLocalCollection('users', users);
            if (role === 'patient') {
                const patients = readLocalCollection('patients');
                patients.push({
                    id: `pat-${id.slice(0, 8)}`,
                    user_id: id,
                    tenant_id,
                    name,
                    gender,
                    birth_date,
                    phone: phone || '',
                    email,
                    abha_id: `14-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}-0001`,
                    created_at: now,
                });
                writeLocalCollection('patients', patients);
            }
        }
        else {
            try {
                await withTenantTransaction(tenant_id, async (client) => {
                    await client.query(`INSERT INTO users (id, tenant_id, email, name, role, department, password_hash, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, [id, tenant_id, email, name, role, department || null, passwordHash, now]);
                });
            }
            catch {
                res.status(409).json({ error: 'User already exists in this tenant' });
                return;
            }
        }
        await recordAudit({
            tenant_id,
            actor_id: id,
            actor_role: role,
            action: 'USER_REGISTERED',
            resource_type: 'user',
            resource_id: id,
            ip_address: req.ip,
            metadata: { phone, email: email || undefined, role, status },
        });
        if (status === 'active') {
            const accessToken = signAccessToken({
                sub: id,
                phone,
                email: email || '',
                name,
                role,
                tenant_id,
                department: role === 'doctor' ? resolvedDepts.join(', ') : undefined,
            });
            const refreshToken = crypto.randomBytes(32).toString('hex');
            await saveRefreshToken(tenant_id, id, refreshToken, config.jwtRefreshTtlSeconds);
            res.status(201).json({
                token_type: 'Bearer',
                expires_in: config.jwtAccessTtlSeconds,
                access_token: accessToken,
                refresh_token: refreshToken,
                status,
                user: {
                    id,
                    phone,
                    email: email || undefined,
                    name,
                    role,
                    tenant_id,
                    department: role === 'doctor' ? resolvedDepts.join(', ') : undefined,
                    last_hospital_id: tenant_id,
                },
            });
            return;
        }
        res.status(201).json({
            id,
            phone,
            email: email || undefined,
            name,
            role,
            tenant_id,
            department: role === 'doctor' ? resolvedDepts.join(', ') : undefined,
            departments: role === 'doctor' ? resolvedDepts : undefined,
            status,
        });
    });
    // Login -> 15m JWT + Rotating Refresh Token (via Phone Number + Password)
    app.post('/auth/login', async (req, res) => {
        await ensureSeedData();
        const { phone, email, password, tenant_id } = req.body || {};
        const identifier = phone || email;
        if (!identifier || !password) {
            res.status(400).json({ error: 'phone and password are required' });
            return;
        }
        let user;
        let allMatchingAccounts = [];
        if (config.useFallback) {
            const users = readLocalCollection('users');
            allMatchingAccounts = users.filter((u) => (phone && u.phone === phone) || (email && u.email === email));
            if (tenant_id) {
                user = allMatchingAccounts.find((u) => u.tenant_id === tenant_id);
            }
            if (!user && allMatchingAccounts.length > 0) {
                const lastHosp = allMatchingAccounts[0].last_hospital_id;
                user = allMatchingAccounts.find((u) => u.tenant_id === lastHosp) || allMatchingAccounts[0];
            }
        }
        else {
            const targetTenant = tenant_id || 'hosp_A';
            user = await withTenantTransaction(targetTenant, async (client) => {
                const result = await client.query(`SELECT id, tenant_id, email, name, role, department, password_hash, created_at
           FROM users WHERE email = $1 AND tenant_id = $2 LIMIT 1`, [identifier, targetTenant]);
                return result.rows[0];
            });
        }
        if (!user || !verifyPasswordArgon2id(password, user.password_hash)) {
            res.status(401).json({ error: 'Invalid phone number, password, or hospital selection' });
            return;
        }
        if (user.role === 'doctor' && user.status === 'pending_approval') {
            res.status(403).json({
                error: 'Your doctor account is pending approval from the Hospital Administrator',
            });
            return;
        }
        if (user.status === 'rejected') {
            res.status(403).json({ error: 'Your account has been deactivated by the administrator' });
            return;
        }
        const activeTenant = user.tenant_id;
        const accessToken = signAccessToken({
            sub: user.id,
            phone: user.phone,
            email: user.email,
            name: user.name,
            role: user.role,
            tenant_id: activeTenant,
            department: user.department,
        });
        const refreshToken = crypto.randomBytes(32).toString('hex');
        await saveRefreshToken(activeTenant, user.id, refreshToken, config.jwtRefreshTtlSeconds);
        const patientProfiles = config.useFallback
            ? readLocalCollection('patients').filter((p) => (user.phone && p.phone === user.phone) || p.user_id === user.id)
            : [];
        await recordAudit({
            tenant_id: activeTenant,
            actor_id: user.id,
            actor_role: user.role,
            action: 'OIDC_LOGIN',
            resource_type: 'session',
            resource_id: user.id,
            ip_address: req.ip,
        });
        res.json({
            token_type: 'Bearer',
            expires_in: config.jwtAccessTtlSeconds,
            access_token: accessToken,
            refresh_token: refreshToken,
            user: {
                id: user.id,
                phone: user.phone,
                email: user.email,
                name: user.name,
                role: user.role,
                tenant_id: activeTenant,
                department: user.department,
                last_hospital_id: user.last_hospital_id || activeTenant,
                patient_hospitals: patientProfiles.map((p) => ({
                    tenant_id: p.tenant_id,
                    patient_id: p.id,
                })),
            },
        });
    });
    // Patient joins or switches to another hospital -> creates Patient ID if missing & issues new JWT
    app.post('/auth/switch-hospital', requireAuth, async (req, res) => {
        const { target_tenant_id } = req.body || {};
        if (!target_tenant_id) {
            res.status(400).json({ error: 'target_tenant_id is required' });
            return;
        }
        const users = readLocalCollection('users');
        const sourceUser = users.find((u) => u.id === req.user.sub);
        if (!sourceUser) {
            res.status(404).json({ error: 'User not found' });
            return;
        }
        // Update last_hospital_id across user records with this phone
        users.forEach((u) => {
            if (u.phone === sourceUser.phone || u.id === sourceUser.id) {
                u.last_hospital_id = target_tenant_id;
            }
        });
        writeLocalCollection('users', users);
        // Ensure patient record exists in target hospital
        if (sourceUser.role === 'patient') {
            const patients = readLocalCollection('patients');
            const exists = patients.find((p) => p.tenant_id === target_tenant_id &&
                (p.user_id === sourceUser.id || (sourceUser.phone && p.phone === sourceUser.phone)));
            if (!exists) {
                patients.push({
                    id: `pat-${crypto.randomUUID().slice(0, 8)}`,
                    user_id: sourceUser.id,
                    tenant_id: target_tenant_id,
                    name: sourceUser.name,
                    gender: 'unknown',
                    birth_date: '1990-01-01',
                    phone: sourceUser.phone || '',
                    email: sourceUser.email || '',
                    abha_id: `14-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}-0001`,
                    created_at: new Date().toISOString(),
                });
                writeLocalCollection('patients', patients);
            }
        }
        const newAccess = signAccessToken({
            sub: sourceUser.id,
            phone: sourceUser.phone,
            email: sourceUser.email,
            name: sourceUser.name,
            role: sourceUser.role,
            tenant_id: target_tenant_id,
            department: sourceUser.department,
        });
        const newRefresh = crypto.randomBytes(32).toString('hex');
        await saveRefreshToken(target_tenant_id, sourceUser.id, newRefresh, config.jwtRefreshTtlSeconds);
        const patientProfiles = readLocalCollection('patients').filter((p) => (sourceUser.phone && p.phone === sourceUser.phone) || p.user_id === sourceUser.id);
        res.json({
            access_token: newAccess,
            refresh_token: newRefresh,
            user: {
                id: sourceUser.id,
                phone: sourceUser.phone,
                email: sourceUser.email,
                name: sourceUser.name,
                role: sourceUser.role,
                tenant_id: target_tenant_id,
                department: sourceUser.department,
                last_hospital_id: target_tenant_id,
                patient_hospitals: patientProfiles.map((p) => ({
                    tenant_id: p.tenant_id,
                    patient_id: p.id,
                })),
            },
        });
    });
    // Rotating Refresh Token
    app.post('/auth/refresh', async (req, res) => {
        const { refresh_token, tenant_id = 'hosp_A' } = req.body || {};
        if (!refresh_token) {
            res.status(400).json({ error: 'refresh_token is required' });
            return;
        }
        let userId = null;
        if (config.useFallback) {
            const tokens = readLocalCollection('refresh_tokens');
            const idx = tokens.findIndex((t) => t.token === refresh_token &&
                t.tenant_id === tenant_id &&
                Number(t.expires_at) > Date.now());
            if (idx === -1) {
                res.status(401).json({ error: 'Invalid or already-rotated refresh token' });
                return;
            }
            userId = tokens[idx].user_id;
            tokens.splice(idx, 1);
            writeLocalCollection('refresh_tokens', tokens);
        }
        else {
            userId = await withTenantTransaction(tenant_id, async (client) => {
                const deleted = await client.query(`DELETE FROM refresh_tokens WHERE token = $1 AND tenant_id = $2 AND expires_at > NOW() RETURNING user_id`, [refresh_token, tenant_id]);
                return deleted.rows[0]?.user_id || null;
            });
            if (!userId) {
                res.status(401).json({ error: 'Invalid or already-rotated refresh token' });
                return;
            }
        }
        const user = readLocalCollection('users').find((u) => u.id === userId);
        if (!user) {
            res.status(401).json({ error: 'User not found' });
            return;
        }
        const newAccess = signAccessToken({
            sub: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            tenant_id,
            department: user.department,
        });
        const newRefresh = crypto.randomBytes(32).toString('hex');
        await saveRefreshToken(tenant_id, user.id, newRefresh, config.jwtRefreshTtlSeconds);
        res.json({
            token_type: 'Bearer',
            expires_in: config.jwtAccessTtlSeconds,
            access_token: newAccess,
            refresh_token: newRefresh,
        });
    });
    app.get('/auth/me', requireAuth, (req, res) => {
        res.json({ user: req.user });
    });
    // Doctor Management & Config (Hospital Admin + Doctor Self-Config)
    app.get('/doctors', requireAuth, async (req, res) => {
        const tenantId = req.user.tenant_id;
        const doctors = readLocalCollection('users')
            .filter((u) => u.role === 'doctor' && u.tenant_id === tenantId)
            .map(({ password_hash: _pw, ...safe }) => safe);
        res.json({ doctors });
    });
    app.put('/doctors/:id', requireAuth, async (req, res) => {
        const id = String(req.params.id);
        const tenantId = req.user.tenant_id;
        const isAdmin = ['admin', 'hospital_admin', 'super_admin'].includes(req.user.role);
        const isSelf = req.user.sub === id;
        if (!isAdmin && !isSelf) {
            res.status(403).json({ error: 'Not authorized to update this doctor profile' });
            return;
        }
        const users = readLocalCollection('users');
        const doc = users.find((u) => u.id === id && u.role === 'doctor' && u.tenant_id === tenantId);
        if (!doc) {
            res.status(404).json({ error: 'Doctor not found' });
            return;
        }
        const { status, department, departments, consultation_fee, slots, daily_limit, holidays, name } = req.body || {};
        if (isAdmin && status)
            doc.status = status;
        if (name)
            doc.name = name;
        if (Array.isArray(departments) && departments.length > 0) {
            doc.departments = departments;
            doc.department = departments.join(', ');
        }
        else if (department) {
            doc.department = department;
            doc.departments = department.split(',').map((s) => s.trim()).filter(Boolean);
        }
        if (consultation_fee !== undefined)
            doc.consultation_fee = Number(consultation_fee);
        if (Array.isArray(slots))
            doc.slots = slots;
        if (daily_limit !== undefined)
            doc.daily_limit = Number(daily_limit);
        if (Array.isArray(holidays))
            doc.holidays = holidays;
        writeLocalCollection('users', users);
        await recordAudit({
            tenant_id: tenantId,
            actor_id: req.user.sub,
            actor_role: req.user.role,
            action: status ? `DOCTOR_STATUS_${status.toUpperCase()}` : 'DOCTOR_CONFIG_UPDATED',
            resource_type: 'doctor',
            resource_id: id,
            ip_address: req.ip,
        });
        const { password_hash: _pw, ...safe } = doc;
        res.json({ doctor: safe });
    });
    // Super Admin & Hospital Tenant Onboarding / Editing
    app.get('/tenants', requireAuth, async (_req, res) => {
        await ensureSeedData();
        res.json({ tenants: readLocalCollection('tenants') });
    });
    app.post('/tenants', requireAuth, requireRole('admin', 'super_admin', 'hospital_admin'), async (req, res) => {
        const { id, name, city = '', address = '', phone = '', region = 'ap-south-1', departments = [] } = req.body || {};
        if (!id || !name) {
            res.status(400).json({ error: 'id and name are required' });
            return;
        }
        const tenant = {
            id,
            name,
            city,
            address,
            phone,
            region,
            departments: Array.isArray(departments) && departments.length > 0
                ? departments
                : ['General Medicine', 'Cardiology', 'Pediatrics'],
            status: 'active',
            created_at: new Date().toISOString(),
        };
        const list = readLocalCollection('tenants');
        if (list.some((t) => t.id === id)) {
            res.status(409).json({ error: 'Hospital ID already exists' });
            return;
        }
        list.push(tenant);
        writeLocalCollection('tenants', list);
        await recordAudit({
            tenant_id: req.user.tenant_id,
            actor_id: req.user.sub,
            actor_role: req.user.role,
            action: 'TENANT_ONBOARDED',
            resource_type: 'tenant',
            resource_id: id,
            ip_address: req.ip,
        });
        res.status(201).json({ tenant });
    });
    app.put('/tenants/:id', requireAuth, requireRole('admin', 'super_admin', 'hospital_admin'), async (req, res) => {
        const id = String(req.params.id);
        const list = readLocalCollection('tenants');
        const tenant = list.find((t) => t.id === id);
        if (!tenant) {
            res.status(404).json({ error: 'Hospital not found' });
            return;
        }
        const { name, city, address, phone, region, departments, status } = req.body || {};
        if (name)
            tenant.name = name;
        if (city !== undefined)
            tenant.city = city;
        if (address !== undefined)
            tenant.address = address;
        if (phone !== undefined)
            tenant.phone = phone;
        if (region)
            tenant.region = region;
        if (Array.isArray(departments))
            tenant.departments = departments;
        if (status)
            tenant.status = status;
        writeLocalCollection('tenants', list);
        res.json({ tenant });
    });
    app.get('/audit', requireAuth, requireRole('admin', 'hospital_admin', 'super_admin'), async (req, res) => {
        const logs = await listAuditLogs(req.user.tenant_id, 150);
        res.json({ audit_logs: logs });
    });
    return app;
}
//# sourceMappingURL=app.js.map