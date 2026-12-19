import { Response, NextFunction } from 'express';
import { AuthenticatedRequest, JwtPayload, UserRole } from './types.js';
export declare function signAccessToken(payload: Omit<JwtPayload, 'iat' | 'exp'>): string;
export declare function verifyAccessToken(token: string): JwtPayload;
/**
 * Zero-Trust Authentication & Tenant Isolation Middleware.
 * Verifies JWT signature and rejects any spoofed X-Tenant-ID header (HTTP 403).
 */
export declare function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void;
/**
 * Role-Based Access Control (RBAC) Middleware.
 */
export declare function requireRole(...allowedRoles: UserRole[]): (req: AuthenticatedRequest, res: Response, next: NextFunction) => void;
/**
 * Consultation-Based Access Control for Patient Health Information (PHI).
 * - Patients can access their own records.
 * - Doctors / Nurses / Lab Techs in the same hospital tenant can access records for patients they consult.
 * - Receptionists are explicitly blocked from viewing clinical health records.
 */
export declare function hasPatientAbacAccess(user: JwtPayload, patientId: string): Promise<{
    allowed: boolean;
    reason?: string;
}>;
