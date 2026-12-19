import { Request, Response, NextFunction } from 'express';
export interface RouteTarget {
    prefix: string;
    targetUrl: string;
    publicPaths?: string[];
}
export declare const SERVICE_ROUTES: RouteTarget[];
export declare function rateLimiter(req: Request, res: Response, next: NextFunction): void;
export declare function createGatewayApp(onBroadcast?: (tenantId: string, event: unknown) => void): import("express-serve-static-core").Express;
