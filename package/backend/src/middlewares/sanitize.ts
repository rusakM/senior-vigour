import { NextFunction, Request, Response } from 'express';
import { sanitizeNoSqlPayload } from '../shared/piiSanitizer';

/**
 * Strips MongoDB `$`-prefixed operators and dotted keys from request body and query payloads.
 */
export function sanitizeNoSqlMiddleware(req: Request, _res: Response, next: NextFunction): void {
    if (req.body && typeof req.body === 'object') {
        sanitizeNoSqlPayload(req.body);
    }
    if (req.query && typeof req.query === 'object') {
        sanitizeNoSqlPayload(req.query);
    }
    next();
}
