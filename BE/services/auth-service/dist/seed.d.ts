export declare function hashPasswordArgon2id(password: string): string;
export declare function verifyPasswordArgon2id(password: string, stored: string): boolean;
export declare function ensureSeedData(): Promise<void>;
export declare function saveRefreshToken(tenantId: string, userId: string, token: string, ttlSeconds: number): Promise<void>;
