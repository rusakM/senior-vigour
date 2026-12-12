import { NextFunction, Request, Response } from 'express';
import * as errorsAdapter from '../core/errorAdapter';

export interface RateLimiterOptions {
    windowMs: number;
    maxRequests: number;
    keyGenerator?: (req: Request) => string;
}

interface RateLimitBucket {
    count: number;
    resetAt: number;
}

const MAX_BUCKETS = 10_000;

export function createRateLimiter(options: RateLimiterOptions) {
    const store = new Map<string, RateLimitBucket>();

    const cleanupExpired = (now: number) => {
        if (store.size < MAX_BUCKETS) return;
        for (const [key, bucket] of store.entries()) {
            if (bucket.resetAt <= now) {
                store.delete(key);
            }
        }
        if (store.size >= MAX_BUCKETS) {
            const firstKey = store.keys().next().value;
            if (firstKey !== undefined) store.delete(firstKey);
        }
    };

    const middleware = (req: Request, res: Response, next: NextFunction): void => {
        if (process.env.DISABLE_RATE_LIMIT === 'true') {
            next();
            return;
        }

        const now = Date.now();
        cleanupExpired(now);

        const defaultKey = `${req.ip || 'unknown'}:${req.path}`;
        const key = options.keyGenerator ? options.keyGenerator(req) : defaultKey;
        const current = store.get(key);

        if (!current || current.resetAt <= now) {
            store.set(key, { count: 1, resetAt: now + options.windowMs });
            res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
            res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.maxRequests - 1)));
            next();
            return;
        }

        current.count += 1;
        const remaining = Math.max(0, options.maxRequests - current.count);
        res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
        res.setHeader('X-RateLimit-Remaining', String(remaining));

        if (current.count > options.maxRequests) {
            const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
            res.setHeader('Retry-After', String(retryAfterSeconds));
            next(
                errorsAdapter.Global.createError(errorsAdapter.Global.ErrorsEnum.TOO_MANY_REQUESTS, {
                    retryAfterSeconds,
                })
            );
            return;
        }

        next();
    };

    return Object.assign(middleware, {
        reset: () => store.clear(),
    });
}

export const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 15,
    keyGenerator: (req: Request) => {
        const email =
            typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        return `${req.ip || 'unknown'}:${req.path}:${email}`;
    },
});
