import express from 'express';
import cors from 'cors';
import { config, verifyAccessToken } from '@hms/shared';
export const SERVICE_ROUTES = [
    {
        prefix: '/api/auth',
        targetUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:4001',
        publicPaths: ['/login', '/register', '/refresh', '/health'],
    },
    {
        prefix: '/api/tenants',
        targetUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:4001',
        publicPaths: ['/public'],
    },
    {
        prefix: '/api/doctors',
        targetUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:4001',
        publicPaths: ['/public'],
    },
    {
        prefix: '/api/search',
        targetUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:4001',
        publicPaths: ['/'],
    },
    {
        prefix: '/api/audit',
        targetUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:4001',
    },
    {
        prefix: '/api/patients',
        targetUrl: process.env.PATIENT_SERVICE_URL || 'http://localhost:4002',
    },
    {
        prefix: '/api/appointments',
        targetUrl: process.env.SCHEDULING_SERVICE_URL || 'http://localhost:4003',
    },
    {
        prefix: '/api/clinical',
        targetUrl: process.env.CLINICAL_SERVICE_URL || 'http://localhost:4004',
    },
    {
        prefix: '/api/lab',
        targetUrl: process.env.PHARMACY_LAB_SERVICE_URL || 'http://localhost:4005',
        publicPaths: ['/catalog', '/health'],
    },
    {
        prefix: '/api/billing',
        targetUrl: process.env.BILLING_SERVICE_URL || 'http://localhost:4006',
    },
    {
        prefix: '/api/telemetry',
        targetUrl: process.env.TELEMETRY_WORKER_URL || 'http://localhost:4007',
        publicPaths: ['/stream', '/health'],
    },
];
// Token-bucket rate limiter per client IP
const buckets = new Map();
const MAX_TOKENS = 120;
const REFILL_PER_SEC = 10;
export function rateLimiter(req, res, next) {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const bucket = buckets.get(key) || { tokens: MAX_TOKENS, lastRefill: now };
    const elapsedSec = (now - bucket.lastRefill) / 1000;
    bucket.tokens = Math.min(MAX_TOKENS, bucket.tokens + elapsedSec * REFILL_PER_SEC);
    bucket.lastRefill = now;
    if (bucket.tokens < 1) {
        res.status(429).json({ error: 'Rate limit exceeded at API Gateway' });
        return;
    }
    bucket.tokens -= 1;
    buckets.set(key, bucket);
    next();
}
export function createGatewayApp(onBroadcast) {
    const app = express();
    const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:3000')
        .split(',')
        .map((o) => o.trim());
    app.use(cors({
        origin: (origin, cb) => {
            if (!origin || allowedOrigins.includes(origin))
                cb(null, true);
            else
                cb(new Error('CORS blocked by API Gateway'));
        },
        credentials: true,
    }));
    app.use(express.json({ limit: '5mb' }));
    app.use(rateLimiter);
    app.get('/health', (_req, res) => {
        res.json({
            service: 'kong-compatible-api-gateway',
            status: 'healthy',
            timestamp: new Date().toISOString(),
        });
    });
    // Internal endpoint for microservices/Kafka to push real-time WebSocket events
    app.post('/internal/events', (req, res) => {
        if (req.headers['x-internal-secret'] !== config.internalServiceSecret) {
            res.status(403).json({ error: 'Forbidden internal call' });
            return;
        }
        const { tenant_id } = req.body || {};
        if (onBroadcast && tenant_id) {
            onBroadcast(tenant_id, req.body);
        }
        res.json({ ok: true });
    });
    // Proxy routes with JWT verification & Tenant Isolation
    for (const route of SERVICE_ROUTES) {
        app.use(route.prefix, async (req, res) => {
            const subPath = req.path || '/';
            const isPublic = route.publicPaths?.some((p) => subPath.startsWith(p));
            let verifiedUser = null;
            if (!isPublic) {
                const authHeader = req.headers.authorization;
                if (!authHeader || !authHeader.startsWith('Bearer ')) {
                    res.status(401).json({ error: 'Gateway: Missing Bearer JWT' });
                    return;
                }
                try {
                    verifiedUser = verifyAccessToken(authHeader.slice(7).trim());
                }
                catch {
                    res.status(401).json({ error: 'Gateway: Invalid or expired JWT' });
                    return;
                }
                const reqTenant = req.headers['x-tenant-id'];
                if (typeof reqTenant === 'string' &&
                    reqTenant.length > 0 &&
                    reqTenant !== verifiedUser.tenant_id) {
                    res.status(403).json({
                        error: 'Gateway: Spoofed X-Tenant-ID rejected',
                    });
                    return;
                }
            }
            const forwardPath = `${route.prefix.replace('/api', '')}${req.url}`;
            const target = `${route.targetUrl}${forwardPath}`;
            try {
                const headers = {
                    'content-type': 'application/json',
                };
                if (req.headers.authorization) {
                    headers['authorization'] = req.headers.authorization;
                }
                if (req.headers['x-internal-secret']) {
                    headers['x-internal-secret'] = String(req.headers['x-internal-secret']);
                }
                if (verifiedUser) {
                    headers['x-tenant-id'] = verifiedUser.tenant_id;
                    headers['x-user-id'] = verifiedUser.sub;
                    headers['x-user-role'] = verifiedUser.role;
                }
                else if (typeof req.headers['x-tenant-id'] === 'string') {
                    headers['x-tenant-id'] = req.headers['x-tenant-id'];
                }
                const upstream = await fetch(target, {
                    method: req.method,
                    headers,
                    body: ['GET', 'HEAD'].includes(req.method)
                        ? undefined
                        : JSON.stringify(req.body),
                });
                const text = await upstream.text();
                res.status(upstream.status);
                res.setHeader('content-type', upstream.headers.get('content-type') || 'application/json');
                res.send(text);
            }
            catch (err) {
                res.status(502).json({
                    error: 'Upstream microservice unavailable',
                    target,
                    detail: err instanceof Error ? err.message : String(err),
                });
            }
        });
    }
    return app;
}
//# sourceMappingURL=app.js.map