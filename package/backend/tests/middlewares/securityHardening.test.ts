import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { sanitizeNoSqlMiddleware } from '../../src/middlewares/sanitize';
import { errorHandler } from '../../src/middlewares/error.handler';
import { createRateLimiter } from '../../src/middlewares/rateLimit';
import { redactPiiValue, sanitizeSentryEvent } from '../../src/shared/piiSanitizer';
import * as errorsAdapter from '../../src/core/errorAdapter';

describe('RODO & OWASP Security Hardening (#46)', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    describe('PII & sensitive field sanitization', () => {
        it('redacts sensitive keys and inline emails/Bearer tokens recursively', () => {
            const payload = {
                email: 'jan.kowalski@example.com',
                firstName: 'Jan',
                answers: [{ questionNumber: 1, response: 'Yes' }],
                token: 'secret-jwt-token',
                nested: {
                    note: 'Contact senior@example.org with Bearer aaa.bbb.ccc',
                },
            };

            const redacted = redactPiiValue(payload) as Record<string, unknown>;
            expect(redacted.email).toBe('[REDACTED]');
            expect(redacted.firstName).toBe('[REDACTED]');
            expect(redacted.answers).toBe('[REDACTED]');
            expect(redacted.token).toBe('[REDACTED]');
            expect((redacted.nested as Record<string, unknown>).note).toBe(
                'Contact [REDACTED_EMAIL] with Bearer [REDACTED_TOKEN]'
            );
        });

        it('scrubs PII from ApiError data and omits stacks in errorHandler response', () => {
            const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
            const jsonMock = vi.fn();
            const statusMock = vi.fn().mockReturnValue({ json: jsonMock });
            const req = { path: '/api/user/auth/login', originalUrl: '/api/user/auth/login?email=a@b.pl' } as Request;
            const res = { status: statusMock } as unknown as Response;

            const apiError = errorsAdapter.Global.createError(
                errorsAdapter.Global.ErrorsEnum.USER_WITH_EMAIL_NOT_FOUND,
                { email: 'secret@example.com', detail: 'bad token Bearer x.y.z' }
            );

            errorHandler(apiError, req, res, vi.fn() as NextFunction);

            expect(statusMock).toHaveBeenCalledWith(404);
            expect(jsonMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    route: '/api/user/auth/login',
                    data: {
                        email: '[REDACTED]',
                        detail: 'bad token Bearer [REDACTED_TOKEN]',
                    },
                })
            );
            expect(consoleSpy).toHaveBeenCalledWith(expect.not.stringContaining('secret@example.com'));
        });

        it('scrubs Sentry user identity, authorization headers, cookies and emails in beforeSend', () => {
            const scrubbed = sanitizeSentryEvent({
                message: 'Failure for user test@senior.pl',
                user: { id: 'u1', email: 'test@senior.pl', ip_address: '1.2.3.4', username: 'jan' },
                request: {
                    headers: {
                        authorization: 'Bearer header.payload.sig',
                        cookie: 'cf_clearance=xyz',
                        'content-type': 'application/json',
                    },
                    data: { email: 'test@senior.pl', verificationCode: '123456' },
                },
            });

            expect(scrubbed.message).toBe('Failure for user [REDACTED_EMAIL]');
            expect(scrubbed.user?.email).toBeUndefined();
            expect(scrubbed.user?.ip_address).toBeUndefined();
            expect(scrubbed.request?.headers?.authorization).toBe('[REDACTED]');
            expect(scrubbed.request?.headers?.cookie).toBe('[REDACTED]');
            expect(scrubbed.request?.headers?.['content-type']).toBe('application/json');
            expect(scrubbed.request?.data).toEqual({
                email: '[REDACTED]',
                verificationCode: '[REDACTED]',
            });
        });
    });

    describe('sanitizeNoSqlMiddleware', () => {
        it('strips $-prefixed and dotted keys from body and query objects in place', () => {
            const req = {
                body: {
                    email: 'senior@example.com',
                    $ne: '',
                    nested: { $gt: 0, 'a.b': 'x', safe: 'ok' },
                },
                query: {
                    $where: '1==1',
                    lang: 'pl',
                },
            } as unknown as Request;
            const next = vi.fn();

            sanitizeNoSqlMiddleware(req, {} as Response, next);

            expect(next).toHaveBeenCalledTimes(1);
            expect(req.body).toEqual({
                email: 'senior@example.com',
                nested: { safe: 'ok' },
            });
            expect(req.query).toEqual({ lang: 'pl' });
        });
    });

    describe('rateLimit middleware', () => {
        it('blocks requests exceeding maxRequests with HTTP 429 TOO_MANY_REQUESTS and Retry-After', () => {
            const previousFlag = process.env.DISABLE_RATE_LIMIT;
            delete process.env.DISABLE_RATE_LIMIT;

            const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 2 });
            const req = { ip: '127.0.0.1', path: '/api/user/auth/login', body: { email: 'a@b.pl' } } as Request;
            const setHeader = vi.fn();
            const res = { setHeader } as unknown as Response;
            const next = vi.fn();

            limiter(req, res, next);
            limiter(req, res, next);
            expect(next).toHaveBeenNthCalledWith(1);
            expect(next).toHaveBeenNthCalledWith(2);

            limiter(req, res, next);
            const passedError = next.mock.calls[2][0];
            expect(passedError).toBeInstanceOf(errorsAdapter.ApiError);
            expect(passedError.httpCode).toBe(429);
            expect(passedError.name).toBe('TOO_MANY_REQUESTS');
            expect(setHeader).toHaveBeenCalledWith('Retry-After', expect.any(String));

            if (previousFlag !== undefined) process.env.DISABLE_RATE_LIMIT = previousFlag;
        });
    });
});
