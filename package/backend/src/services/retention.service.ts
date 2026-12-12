import * as Sentry from '@sentry/node';
import { subDays, subMinutes, subMonths, subYears } from 'date-fns';

import { accountService, mailService, playerPollService } from '.';
import { ConstantsGlobal } from '../core/constants';

export const RETENTION_INACTIVE_ACCOUNT_MONTHS = 36;
export const RETENTION_INACTIVITY_NOTICE_DAYS = 30;
export const RETENTION_POLL_MAX_YEARS = 5;

export type RetentionStep =
    | 'EXPIRED_OTPS'
    | 'INACTIVITY_NOTICE'
    | 'INACTIVE_ACCOUNT_ERASURE'
    | 'EXPIRED_POLLS';

export interface RetentionRunOptions {
    dryRun?: boolean;
    now?: Date;
}

export interface RetentionErrorEntry {
    step: RetentionStep;
    entityType: 'Account' | 'PlayerPoll';
    entityId: string;
    message: string;
}

export interface RetentionRunReport {
    dryRun: boolean;
    executedAt: string;
    expiredOtpsAccountsUpdated: number;
    expiredOtpsRemoved: number;
    inactivityNoticesSent: number;
    inactiveAccountsDeleted: number;
    expiredPollsDeleted: number;
    errorsCount: number;
    errors: RetentionErrorEntry[];
}

function parseTimestamp(value?: string | Date): number | null {
    if (!value) return null;
    const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
    return Number.isNaN(ms) ? null : ms;
}

function sanitizeErrorMessage(error: unknown): string {
    const raw = error instanceof Error ? error.message : String(error);
    return raw.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[redacted-email]');
}

function recordError(
    report: RetentionRunReport,
    step: RetentionStep,
    entityType: 'Account' | 'PlayerPoll',
    entityId: string,
    error: unknown
): void {
    report.errorsCount += 1;
    report.errors.push({
        step,
        entityType,
        entityId,
        message: sanitizeErrorMessage(error),
    });
}

async function pruneExpiredOtps(
    accounts: accountService.Model.IAccount[],
    now: Date,
    dryRun: boolean,
    report: RetentionRunReport
): Promise<void> {
    const otpCutoffMs = subMinutes(
        now,
        ConstantsGlobal.App.VERIFICATION_CODE_EXPIRED_MINUTES
    ).getTime();

    for (const user of accounts) {
        const userId = user._id?.toString();
        const codes = user.verificationCodes;
        if (!userId || !codes?.length) continue;

        const activeCodes = codes.filter((code) => {
            const createdAtMs = parseTimestamp(code.createdAt);
            return createdAtMs !== null && createdAtMs > otpCutoffMs;
        });

        const removedCount = codes.length - activeCodes.length;
        if (removedCount === 0) continue;

        try {
            if (!dryRun) {
                await accountService.DB.update(userId, { verificationCodes: activeCodes });
            }
            report.expiredOtpsAccountsUpdated += 1;
            report.expiredOtpsRemoved += removedCount;
        } catch (error) {
            recordError(report, 'EXPIRED_OTPS', 'Account', userId, error);
        }
    }
}

async function processInactiveAccounts(
    accounts: accountService.Model.IAccount[],
    now: Date,
    dryRun: boolean,
    report: RetentionRunReport
): Promise<void> {
    const noticeCutoffMs = subMonths(now, RETENTION_INACTIVE_ACCOUNT_MONTHS).getTime();
    const deletionCutoffMs = subDays(now, RETENTION_INACTIVITY_NOTICE_DAYS).getTime();

    for (const user of accounts) {
        const userId = user._id?.toString();
        if (!userId) continue;

        const lastActivityMs = parseTimestamp(user.lastSeenAt) ?? parseTimestamp(user.createdAt);
        const notifiedAtMs = parseTimestamp(user.inactivityNotifiedAt);

        if (
            notifiedAtMs !== null &&
            notifiedAtMs <= deletionCutoffMs &&
            (lastActivityMs === null || lastActivityMs <= notifiedAtMs)
        ) {
            try {
                if (!dryRun) {
                    await accountService.helpers.deactivateUserAccount(userId);
                }
                report.inactiveAccountsDeleted += 1;
            } catch (error) {
                recordError(report, 'INACTIVE_ACCOUNT_ERASURE', 'Account', userId, error);
            }
            continue;
        }

        const hasActiveNotice =
            notifiedAtMs !== null && (lastActivityMs === null || lastActivityMs <= notifiedAtMs);

        if (!hasActiveNotice && lastActivityMs !== null && lastActivityMs <= noticeCutoffMs) {
            try {
                if (!dryRun) {
                    if (user.email) {
                        await new mailService.Email(user).sendInactivityWarning(
                            RETENTION_INACTIVITY_NOTICE_DAYS
                        );
                    }
                    await accountService.DB.update(userId, {
                        inactivityNotifiedAt: now.toISOString(),
                    });
                }
                report.inactivityNoticesSent += 1;
            } catch (error) {
                recordError(report, 'INACTIVITY_NOTICE', 'Account', userId, error);
            }
        }
    }
}

async function deleteExpiredPolls(
    now: Date,
    dryRun: boolean,
    report: RetentionRunReport
): Promise<void> {
    const pollCutoffMs = subYears(now, RETENTION_POLL_MAX_YEARS).getTime();
    const polls = (await playerPollService.DB.Get.all()) ?? [];

    for (const poll of polls) {
        const pollId = poll._id?.toString();
        if (!pollId) continue;

        const createdAtMs = parseTimestamp(poll.createdAt);
        if (createdAtMs === null || createdAtMs > pollCutoffMs) continue;

        try {
            if (!dryRun) {
                await playerPollService.DB.delete(pollId);
            }
            report.expiredPollsDeleted += 1;
        } catch (error) {
            recordError(report, 'EXPIRED_POLLS', 'PlayerPoll', pollId, error);
        }
    }
}

export namespace Helpers {
    /**
     * Executes automated RODO data retention cleanup across expired OTPs, inactive accounts, and polls older than 5 years.
     */
    export async function runRetentionCleanup(
        options?: RetentionRunOptions
    ): Promise<RetentionRunReport> {
        const dryRun = options?.dryRun ?? process.env.RETENTION_DRY_RUN !== 'false';
        const now = options?.now ?? new Date();

        const report: RetentionRunReport = {
            dryRun,
            executedAt: now.toISOString(),
            expiredOtpsAccountsUpdated: 0,
            expiredOtpsRemoved: 0,
            inactivityNoticesSent: 0,
            inactiveAccountsDeleted: 0,
            expiredPollsDeleted: 0,
            errorsCount: 0,
            errors: [],
        };

        const accounts = (await accountService.DB.Get.all()) ?? [];

        await pruneExpiredOtps(accounts, now, dryRun, report);
        await processInactiveAccounts(accounts, now, dryRun, report);
        await deleteExpiredPolls(now, dryRun, report);

        console.info(
            `[RetentionCleanup] dryRun=${report.dryRun} expiredOtpsAccountsUpdated=${report.expiredOtpsAccountsUpdated} expiredOtpsRemoved=${report.expiredOtpsRemoved} inactivityNoticesSent=${report.inactivityNoticesSent} inactiveAccountsDeleted=${report.inactiveAccountsDeleted} expiredPollsDeleted=${report.expiredPollsDeleted} errorsCount=${report.errorsCount}`
        );

        if (report.errorsCount > 0) {
            Sentry.captureMessage(
                `Retention cleanup completed with ${report.errorsCount} error(s) (dryRun=${report.dryRun}).`,
                'error'
            );
        }

        return report;
    }
}
