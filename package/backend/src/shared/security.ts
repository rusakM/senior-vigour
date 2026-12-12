import jwt from 'jsonwebtoken';
import { Request } from 'express';
import { Types } from 'mongoose';
import * as ErrorAdapter from '../core/errorAdapter';
import { IDecodedToken } from '../shared/defs';
import { ConstantsEnv, ConstantsGlobal } from '../core/constants';
import { correlationContext } from './correlation.context';

const MAX_REFRESH_GRACE_SECONDS = 7 * 24 * 60 * 60;

interface TokenVerifyOptions extends jwt.VerifyOptions {
    maxGracePeriodSeconds?: number;
}

function validateToken(token: string) {
    validateTokenAndGetPayload(token);
}

function validateTokenAndGetPayload(token: string, options?: TokenVerifyOptions): any {
    const secret = ConstantsEnv.Main.JWT_SECRET;
    let response: any;
    const { maxGracePeriodSeconds, ...jwtOptions } = options || {};

    jwt.verify(token, secret, jwtOptions, (error, data) => {
        if (error) throw error;
        response = data;
    });

    if (jwtOptions.ignoreExpiration && typeof maxGracePeriodSeconds === 'number') {
        if (!response || typeof response.exp !== 'number') {
            throw new Error('Refresh token expiration is missing.');
        }
        const nowSeconds = Math.floor(Date.now() / 1000);
        if (nowSeconds - response.exp > maxGracePeriodSeconds) {
            throw new Error('Refresh token grace period exceeded.');
        }
    }

    return response;
}

function retractRequestToken(request: any): string {
    let token = '';

    if (request.headers['authorization']) {
        const auth = request.headers['authorization'];
        const elements = auth.split(' ');
        if (elements.length == 2 && elements[0].toLowerCase() == 'bearer') {
            token = elements[1];
        } else {
            throw Error('Incorrect authentication type.');
        }
    } else {
        throw Error('Not authenticated.');
    }

    return token;
}

function processValidateAuthenticatedRequest(errorCode: number, request: any, response: any, next: any, options?: TokenVerifyOptions) {
    request.params.userId = undefined;
    request.params.role = undefined;

    try {
        const payload = validateTokenAndGetPayload(retractRequestToken(request), options);
        if (!payload?.id) {
            throw new Error('Invalid token payload.');
        }
        request.params.userId = payload.id;
        request.params.role = payload.role;

        correlationContext.setUserId(request.params.userId);

        next();
    } catch (error) {
        response.status(errorCode);
        response.json({ error: error.message });
        return;
    }
}

export function emptyBody(req: Request) {
    req.body = {};
    return req;
}

export namespace security {
    export function generateGeneralToken(): string {
        //just temporary
        return generateSpecificToken({}, '1h');
    }

    export function generateSpecificToken(payload: IDecodedToken, expiration: jwt.SignOptions['expiresIn']): string {
        const secret = ConstantsEnv.Main.JWT_SECRET;

        return jwt.sign(payload, secret, { expiresIn: expiration });
    }

    export function emptyValidator(request: any, response: any, next: any) {
        next();
    }

    export function validateParams(request: Request, response: any, next: any) {
        for (const param in request.params) {
            if (/Id$/.test(param)) {
                if (!Types.ObjectId.isValid(request.params?.[param]?.toString())) throw ErrorAdapter.Core.createError(ErrorAdapter.Core.ErrorsEnum.VALIDATION_ERROR, { details: 'Invalid path params.' });
            }
        }

        next();
    }

    export function validateRequest(request: any, response: any, next: any) {
        try {
            validateToken(retractRequestToken(request));
            next();
        } catch (error) {
            response.status(401);
            response.json({ error: error.message });
            return;
        }
    }

    export function validateAuthenticatedRequest(request: any, response: any, next: any) {
        processValidateAuthenticatedRequest(401, request, response, next);
    }

    export function validateRefreshRequest(request: any, response: any, next: any) {
        processValidateAuthenticatedRequest(403, request, response, next, {
            ignoreExpiration: true,
            maxGracePeriodSeconds: MAX_REFRESH_GRACE_SECONDS,
        });
    }

    export function validateSeniorRequest(request: any, response: any, next: any) {
        if (request.params.role === ConstantsGlobal.Account.ROLES_ENUM.SENIOR) {
            next();
        } else {
            response.status(403);
            response.json({ error: 'Insufficient priviledge.' });
        }
    }

    export function validateMentorRequest(request: any, response: any, next: any) {
        if (request.params.role === ConstantsGlobal.Account.ROLES_ENUM.MENTOR) {
            next();
        } else {
            response.status(403);
            response.json({ error: 'Insufficient priviledge.' });
        }
    }
}
