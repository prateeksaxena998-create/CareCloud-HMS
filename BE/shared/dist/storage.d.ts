import { Pool, PoolClient } from 'pg';
import { Collection, Document } from 'mongodb';
import { Redis } from 'ioredis';
export declare function readLocalCollection<T extends Record<string, unknown>>(name: string): T[];
export declare function writeLocalCollection<T extends Record<string, unknown>>(name: string, items: T[]): void;
export declare function appendLocalJsonl(name: string, entry: unknown): void;
export declare function readLocalJsonl<T>(name: string): T[];
export declare function getPgPool(): Pool;
export declare function withTenantTransaction<T>(tenantId: string, fn: (client: PoolClient) => Promise<T>): Promise<T>;
export declare function getMongoCollection<T extends Document = Document>(collectionName: string): Promise<Collection<T>>;
export declare function getRedis(): Redis;
export declare function tenantRedisKey(tenantId: string, ...parts: string[]): string;
export declare function acquireDistributedLock(tenantId: string, resourceKey: string, token: string, ttlSeconds?: number): Promise<boolean>;
export declare function releaseDistributedLock(tenantId: string, resourceKey: string, token: string): Promise<void>;
export declare function createPresignedAttachmentUrl(tenantId: string, fileName: string, contentType: string): Promise<{
    uploadUrl: string;
    objectKey: string;
    encryption: string;
}>;
