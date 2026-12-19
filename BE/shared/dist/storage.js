import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { MongoClient } from 'mongodb';
import { Redis } from 'ioredis';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { config } from './config.js';
let pgPool = null;
let mongoClient = null;
let mongoDb = null;
let redisClient = null;
function ensureLocalDir() {
    if (!fs.existsSync(config.localDataDir)) {
        fs.mkdirSync(config.localDataDir, { recursive: true });
    }
}
export function readLocalCollection(name) {
    ensureLocalDir();
    const filePath = path.join(config.localDataDir, `${name}.json`);
    if (!fs.existsSync(filePath))
        return [];
    try {
        const raw = fs.readFileSync(filePath, 'utf-8');
        return JSON.parse(raw);
    }
    catch {
        return [];
    }
}
export function writeLocalCollection(name, items) {
    ensureLocalDir();
    const filePath = path.join(config.localDataDir, `${name}.json`);
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(items, null, 2), 'utf-8');
    fs.renameSync(tmpPath, filePath);
}
export function appendLocalJsonl(name, entry) {
    ensureLocalDir();
    const filePath = path.join(config.localDataDir, `${name}.jsonl`);
    fs.appendFileSync(filePath, JSON.stringify(entry) + '\n', 'utf-8');
}
export function readLocalJsonl(name) {
    ensureLocalDir();
    const filePath = path.join(config.localDataDir, `${name}.jsonl`);
    if (!fs.existsSync(filePath))
        return [];
    const lines = fs.readFileSync(filePath, 'utf-8').trim().split('\n').filter(Boolean);
    return lines.map((l) => JSON.parse(l));
}
// --- PostgreSQL (with Row-Level Security tenant context) ---
export function getPgPool() {
    if (!pgPool) {
        pgPool = new Pool({ connectionString: config.databaseUrl });
    }
    return pgPool;
}
export async function withTenantTransaction(tenantId, fn) {
    const pool = getPgPool();
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    }
    catch (err) {
        await client.query('ROLLBACK');
        throw err;
    }
    finally {
        client.release();
    }
}
// --- MongoDB (HL7 FHIR R4B Document Store) ---
export async function getMongoCollection(collectionName) {
    if (!mongoDb) {
        mongoClient = new MongoClient(config.mongoUri);
        await mongoClient.connect();
        mongoDb = mongoClient.db();
    }
    return mongoDb.collection(collectionName);
}
// --- Redis (Sessions & Distributed Slot Locks with Tenant Namespacing) ---
export function getRedis() {
    if (!redisClient) {
        redisClient = new Redis(config.redisUrl, { maxRetriesPerRequest: 2 });
    }
    return redisClient;
}
export function tenantRedisKey(tenantId, ...parts) {
    return `tenant:${tenantId}:${parts.join(':')}`;
}
export async function acquireDistributedLock(tenantId, resourceKey, token, ttlSeconds = 600) {
    const fullKey = tenantRedisKey(tenantId, 'lock', resourceKey);
    if (config.useFallback) {
        const now = Date.now();
        const locks = readLocalCollection('redis_locks').filter((l) => l.expiresAt > now);
        const existing = locks.find((l) => l.key === fullKey);
        if (existing && existing.token !== token) {
            writeLocalCollection('redis_locks', locks);
            return false;
        }
        const updated = locks.filter((l) => l.key !== fullKey);
        updated.push({ key: fullKey, token, expiresAt: now + ttlSeconds * 1000 });
        writeLocalCollection('redis_locks', updated);
        return true;
    }
    const redis = getRedis();
    const res = await redis.set(fullKey, token, 'EX', ttlSeconds, 'NX');
    return res === 'OK';
}
export async function releaseDistributedLock(tenantId, resourceKey, token) {
    const fullKey = tenantRedisKey(tenantId, 'lock', resourceKey);
    if (config.useFallback) {
        const locks = readLocalCollection('redis_locks').filter((l) => !(l.key === fullKey && l.token === token));
        writeLocalCollection('redis_locks', locks);
        return;
    }
    const redis = getRedis();
    const current = await redis.get(fullKey);
    if (current === token) {
        await redis.del(fullKey);
    }
}
// --- AWS S3 + KMS Pre-Signed Upload URL ---
export async function createPresignedAttachmentUrl(tenantId, fileName, contentType) {
    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectKey = `hms/${tenantId}/scans/${Date.now()}-${safeName}`;
    if (config.useFallback || !config.awsAccessKeyId || !config.awsSecretAccessKey) {
        return {
            uploadUrl: `https://${config.awsS3Bucket}.s3.${config.awsRegion}.amazonaws.com/${objectKey}?mock-presigned=true&sse=aws:kms`,
            objectKey,
            encryption: 'AES-256 (AWS KMS)',
        };
    }
    const s3 = new S3Client({
        region: config.awsRegion,
        credentials: {
            accessKeyId: config.awsAccessKeyId,
            secretAccessKey: config.awsSecretAccessKey,
        },
    });
    const command = new PutObjectCommand({
        Bucket: config.awsS3Bucket,
        Key: objectKey,
        ContentType: contentType,
        ServerSideEncryption: 'aws:kms',
        ...(config.awsKmsKeyId ? { SSEKMSKeyId: config.awsKmsKeyId } : {}),
    });
    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });
    return {
        uploadUrl,
        objectKey,
        encryption: 'AES-256 (AWS KMS)',
    };
}
//# sourceMappingURL=storage.js.map