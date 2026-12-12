import * as Sentry from '@sentry/node';

const SENSITIVE_KEY_PATTERN =
    /^(email|firstName|lastName|answers|verificationCode|verificationCodes|token|refreshToken|accessToken|authorization|cookie|cookies|password|secret|jwt|paperDocumentReference|latestUserAgentData|user-agent|x-forwarded-for|ip|ipAddress)$/i;

const EMAIL_VALUE_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_TOKEN_REGEX = /Bearer\s+[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/gi;
const MAX_REDACTION_DEPTH = 8;

function scrubString(value: string): string {
    return value
        .replace(BEARER_TOKEN_REGEX, 'Bearer [REDACTED_TOKEN]')
        .replace(EMAIL_VALUE_REGEX, '[REDACTED_EMAIL]');
}

/**
 * Recursively redacts PII, credentials, tokens, and clinical survey answers from logs/errors.
 */
export function redactPiiValue(value: unknown, depth: number = 0, seen = new WeakSet<object>()): unknown {
    if (value === null || value === undefined) return value;
    if (typeof value === 'string') return scrubString(value);
    if (typeof value === 'number' || typeof value === 'boolean') return value;
    if (depth >= MAX_REDACTION_DEPTH) return '[TRUNCATED]';

    if (value instanceof Date) return value.toISOString();

    if (Array.isArray(value)) {
        if (seen.has(value)) return '[CIRCULAR]';
        seen.add(value);
        return value.map((item) => redactPiiValue(item, depth + 1, seen));
    }

    if (typeof value === 'object') {
        if (seen.has(value)) return '[CIRCULAR]';
        seen.add(value);
        const sanitized: Record<string, unknown> = {};
        for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
            if (SENSITIVE_KEY_PATTERN.test(key)) {
                sanitized[key] = '[REDACTED]';
            } else {
                sanitized[key] = redactPiiValue(entry, depth + 1, seen);
            }
        }
        return sanitized;
    }

    return String(value);
}

/**
 * Scrubs PII, auth headers, and session identifiers before forwarding events to Sentry.
 */
export function sanitizeSentryEvent<T extends Sentry.Event>(event: T): T {
    if (event.user) {
        delete event.user.email;
        delete event.user.ip_address;
        delete event.user.username;
    }

    if (event.request?.headers) {
        for (const headerName of Object.keys(event.request.headers)) {
            if (/^(authorization|cookie|set-cookie|x-forwarded-for|x-real-ip)$/i.test(headerName)) {
                event.request.headers[headerName] = '[REDACTED]';
            }
        }
    }

    if (event.request?.data) {
        event.request.data = redactPiiValue(event.request.data);
    }

    if (event.extra) {
        event.extra = redactPiiValue(event.extra) as Record<string, unknown>;
    }

    if (event.message) {
        event.message = scrubString(event.message);
    }

    if (Array.isArray(event.breadcrumbs)) {
        event.breadcrumbs = event.breadcrumbs.map((crumb) => ({
            ...crumb,
            ...(crumb.message ? { message: scrubString(crumb.message) } : {}),
            ...(crumb.data ? { data: redactPiiValue(crumb.data) as Record<string, unknown> } : {}),
        }));
    }

    return event;
}

/**
 * Recursively strips MongoDB operator keys (`$` prefix or `.` path) in-place to mitigate NoSQL injection.
 */
export function sanitizeNoSqlPayload(value: unknown, seen = new WeakSet<object>()): unknown {
    if (!value || typeof value !== 'object') return value;
    if (seen.has(value)) return value;
    seen.add(value);

    if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) {
            sanitizeNoSqlPayload(value[i], seen);
        }
        return value;
    }

    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
        if (key.startsWith('$') || key.includes('.')) {
            delete record[key];
            continue;
        }
        sanitizeNoSqlPayload(record[key], seen);
    }
    return record;
}
