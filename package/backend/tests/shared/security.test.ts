import { describe, it, expect, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { emptyBody, security } from '../../src/shared/security';
import { ConstantsEnv } from '../../src/core/constants';
import { Request, Response } from 'express';
import { Types } from 'mongoose';

describe('security module', () => {
    describe('emptyBody', () => {
        it('should clear request body to empty object', () => {
            const req = { body: { foo: 'bar' } } as Request;
            const result = emptyBody(req);
            expect(result.body).toEqual({});
        });
    });

    describe('validateParams', () => {
        it('should pass next() when path params ending with Id are valid Mongo ObjectIds', () => {
            const validId = new Types.ObjectId().toString();
            const req = {
                params: {
                    userId: validId,
                    otherParam: 'string-value',
                },
            } as unknown as Request;

            let nextCalled = false;
            const next = () => {
                nextCalled = true;
            };

            security.validateParams(req, {}, next);
            expect(nextCalled).toBe(true);
        });

        it('should throw validation error when path param ending with Id is invalid', () => {
            const req = {
                params: {
                    userId: 'invalid-object-id',
                },
            } as unknown as Request;

            expect(() => security.validateParams(req, {}, () => {})).toThrow();
        });
    });

    describe('validateRefreshRequest', () => {
        it('allows refresh for token expired within 7-day grace period', () => {
            const nowSec = Math.floor(Date.now() / 1000);
            const expiredWithinGrace = jwt.sign(
                { id: 'user123', role: 'SENIOR', exp: nowSec - 60 * 60 },
                ConstantsEnv.Main.JWT_SECRET
            );
            const req = {
                headers: { authorization: `Bearer ${expiredWithinGrace}` },
                params: {},
            } as unknown as Request;
            const jsonMock = vi.fn();
            const statusMock = vi.fn().mockReturnValue({ json: jsonMock });
            const res = { status: statusMock, json: jsonMock } as unknown as Response;
            const next = vi.fn();

            security.validateRefreshRequest(req, res, next);

            expect(next).toHaveBeenCalledTimes(1);
            expect(req.params.userId).toBe('user123');
        });

        it('rejects refresh with 403 when token expired beyond 7-day grace period', () => {
            const nowSec = Math.floor(Date.now() / 1000);
            const expiredTooLongAgo = jwt.sign(
                { id: 'user123', role: 'SENIOR', exp: nowSec - 8 * 24 * 60 * 60 },
                ConstantsEnv.Main.JWT_SECRET
            );
            const req = {
                headers: { authorization: `Bearer ${expiredTooLongAgo}` },
                params: {},
            } as unknown as Request;
            const jsonMock = vi.fn();
            const statusMock = vi.fn();
            const res = { status: statusMock, json: jsonMock } as unknown as Response;
            const next = vi.fn();

            security.validateRefreshRequest(req, res, next);

            expect(next).not.toHaveBeenCalled();
            expect(statusMock).toHaveBeenCalledWith(403);
        });
    });
});
