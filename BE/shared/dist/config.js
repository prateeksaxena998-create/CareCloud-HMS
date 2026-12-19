import path from 'node:path';
import fs from 'node:fs';
function loadDotEnv() {
    const candidates = [
        path.resolve(process.cwd(), '.env'),
        path.resolve(process.cwd(), '../.env'),
        path.resolve(process.cwd(), '../../.env'),
    ];
    for (const envPath of candidates) {
        if (fs.existsSync(envPath)) {
            const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed || trimmed.startsWith('#'))
                    continue;
                const eqIdx = trimmed.indexOf('=');
                if (eqIdx === -1)
                    continue;
                const key = trimmed.slice(0, eqIdx).trim();
                const val = trimmed.slice(eqIdx + 1).trim();
                if (!(key in process.env)) {
                    process.env[key] = val;
                }
            }
            break;
        }
    }
}
loadDotEnv();
export const config = {
    useFallback: process.env.USE_IN_MEMORY_FALLBACK !== 'false',
    jwtSecret: process.env.JWT_SECRET ||
        'hms-dev-super-secret-key-change-in-production-min-32-chars',
    jwtAccessTtlSeconds: Number(process.env.JWT_ACCESS_TTL_SECONDS || 900),
    jwtRefreshTtlSeconds: Number(process.env.JWT_REFRESH_TTL_SECONDS || 604800),
    internalServiceSecret: process.env.INTERNAL_SERVICE_SECRET || 'hms-internal-gateway-secret',
    gatewayUrl: process.env.GATEWAY_URL || 'http://localhost:8080',
    databaseUrl: process.env.DATABASE_URL ||
        'postgresql://hms_app:hms_secret_pass@localhost:5432/hms_db',
    mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/hms_clinical',
    redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
    kafkaBrokers: (process.env.KAFKA_BROKERS || 'localhost:9092')
        .split(',')
        .map((b) => b.trim())
        .filter(Boolean),
    kafkaClientId: process.env.KAFKA_CLIENT_ID || 'cloud-hms',
    awsRegion: process.env.AWS_REGION || 'ap-south-1',
    awsS3Bucket: process.env.AWS_S3_BUCKET || 'hms-clinical-attachments-dev',
    awsKmsKeyId: process.env.AWS_KMS_KEY_ID || '',
    awsAccessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    awsSecretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    localDataDir: process.env.LOCAL_DATA_DIR ||
        path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../.local-data'),
};
//# sourceMappingURL=config.js.map