import { NextFunction, Request, Response } from 'express';
import { ApiError } from '../core/errorAdapter';
import { redactPiiValue } from '../shared/piiSanitizer';

export function errorHandler(error: Error, request: Request, response: Response, _next: NextFunction): void {
    const safePath = request.path;
    if (error instanceof ApiError) {
        const sanitizedData = (error.data ? redactPiiValue(error.data) : {}) as Record<string, unknown>;
        const message = `Error: [Message: ${String(redactPiiValue(error.message))}] [Route: ${safePath}] [Details: ${JSON.stringify(sanitizedData)}]`;
        console.error(message);

        if (error.httpCode >= 500) {
            console.error({
                name: error.name,
                httpCode: error.httpCode,
                route: safePath,
                ...(process.env.NODE_ENV !== 'production' && { stack: redactPiiValue(error.stack) }),
            });
        }

        return void response.status(error.httpCode).json({
            route: safePath,
            success: false,
            name: error.name,
            message: error.message,
            httpCode: error.httpCode,
            type: error.type,
            data: sanitizedData,
        });
    }

    console.error({
        name: error?.name || 'Error',
        message: redactPiiValue(error?.message || 'Unexpected error'),
        route: safePath,
        ...(process.env.NODE_ENV !== 'production' && { stack: redactPiiValue(error?.stack) }),
    });

    response.status(500).json({
        route: safePath,
        success: false,
        message: 'Unexpected error',
    });
}
