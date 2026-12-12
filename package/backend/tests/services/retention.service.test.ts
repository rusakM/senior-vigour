import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@sentry/node', () => ({
    captureMessage: vi.fn(),
}));

import * as Sentry from '@sentry/node';

import { Helpers } from '../../src/services/retention.service';
import { accountService, mailService, playerPollService } from '../../src/services';
import { ConstantsCourse } from '../../src/core/constants';

describe('retention.service', () => {
    const fixedNow = new Date('2026-12-11T03:00:00.000Z');

    beforeEach(() => {
        vi.restoreAllMocks();
        vi.mocked(Sentry.captureMessage).mockClear();
        vi.useFakeTimers();
        vi.setSystemTime(fixedNow);
        vi.spyOn(console, 'info').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('expired OTP pruning', () => {
        it('prunes expired OTP codes while preserving active codes and is idempotent on second run', async () => {
            const activeCode = {
                value: '111111',
                createdAt: new Date(fixedNow.getTime() - 2 * 60 * 1000).toISOString(),
            };
            const expiredCode = {
                value: '000000',
                createdAt: new Date(fixedNow.getTime() - 10 * 60 * 1000).toISOString(),
            };

            const accounts: accountService.Model.IAccount[] = [
                {
                    _id: 'acc-mixed',
                    email: 'mixed@example.com',
                    lastSeenAt: fixedNow.toISOString(),
                    verificationCodes: [activeCode, expiredCode],
                },
                {
                    _id: 'acc-active-only',
                    email: 'active@example.com',
                    lastSeenAt: fixedNow.toISOString(),
                    verificationCodes: [activeCode],
                },
            ];

            vi.spyOn(accountService.DB.Get, 'all').mockImplementation(async () => accounts);
            vi.spyOn(playerPollService.DB.Get, 'all').mockResolvedValue([]);
            const updateSpy = vi
                .spyOn(accountService.DB, 'update')
                .mockImplementation(async (id, payload) => {
                    const target = accounts.find((acc) => acc._id === id);
                    if (target && payload.verificationCodes) {
                        target.verificationCodes = payload.verificationCodes;
                    }
                    return target ?? null;
                });

            const firstRun = await Helpers.runRetentionCleanup({ dryRun: false });

            expect(updateSpy).toHaveBeenCalledTimes(1);
            expect(updateSpy).toHaveBeenCalledWith('acc-mixed', {
                verificationCodes: [activeCode],
            });
            expect(firstRun.expiredOtpsAccountsUpdated).toBe(1);
            expect(firstRun.expiredOtpsRemoved).toBe(1);
            expect(firstRun.errorsCount).toBe(0);

            updateSpy.mockClear();

            const secondRun = await Helpers.runRetentionCleanup({ dryRun: false });

            expect(updateSpy).not.toHaveBeenCalled();
            expect(secondRun.expiredOtpsAccountsUpdated).toBe(0);
            expect(secondRun.expiredOtpsRemoved).toBe(0);
        });
    });

    describe('inactive accounts (36 months + 30 days grace)', () => {
        it('sends warning and sets inactivityNotifiedAt at 36 months, then cascade-deletes after 30 days unless user logged in', async () => {
            const over36MonthsAgo = '2023-12-01T00:00:00.000Z';
            const exactly31DaysAgo = new Date(
                fixedNow.getTime() - 31 * 24 * 60 * 60 * 1000
            ).toISOString();
            const recentLoginAfterNotice = new Date(
                fixedNow.getTime() - 5 * 24 * 60 * 60 * 1000
            ).toISOString();

            const accounts: accountService.Model.IAccount[] = [
                {
                    _id: 'acc-needs-notice',
                    email: 'notice@example.com',
                    firstName: 'Jan',
                    lastSeenAt: over36MonthsAgo,
                },
                {
                    _id: 'acc-ready-for-deletion',
                    email: 'delete@example.com',
                    firstName: 'Anna',
                    lastSeenAt: over36MonthsAgo,
                    inactivityNotifiedAt: exactly31DaysAgo,
                },
                {
                    _id: 'acc-logged-in-after-notice',
                    email: 'spared@example.com',
                    firstName: 'Marek',
                    lastSeenAt: recentLoginAfterNotice,
                    inactivityNotifiedAt: exactly31DaysAgo,
                },
                {
                    _id: 'acc-grace-not-elapsed',
                    email: 'grace@example.com',
                    firstName: 'Ewa',
                    lastSeenAt: over36MonthsAgo,
                    inactivityNotifiedAt: new Date(
                        fixedNow.getTime() - 10 * 24 * 60 * 60 * 1000
                    ).toISOString(),
                },
                {
                    _id: 'acc-fallback-created-at',
                    email: 'createdonly@example.com',
                    firstName: 'Piotr',
                    createdAt: new Date(over36MonthsAgo),
                },
            ];

            vi.spyOn(accountService.DB.Get, 'all').mockResolvedValue(accounts);
            vi.spyOn(playerPollService.DB.Get, 'all').mockResolvedValue([]);

            const warnSpy = vi
                .spyOn(mailService.Email.prototype, 'sendInactivityWarning')
                .mockResolvedValue(undefined);
            const updateSpy = vi
                .spyOn(accountService.DB, 'update')
                .mockResolvedValue(null);
            const deactivateSpy = vi
                .spyOn(accountService.helpers, 'deactivateUserAccount')
                .mockResolvedValue(null);

            const report = await Helpers.runRetentionCleanup({ dryRun: false });

            expect(warnSpy).toHaveBeenCalledTimes(2);
            expect(warnSpy).toHaveBeenCalledWith(30);
            expect(updateSpy).toHaveBeenCalledWith('acc-needs-notice', {
                inactivityNotifiedAt: fixedNow.toISOString(),
            });
            expect(updateSpy).toHaveBeenCalledWith('acc-fallback-created-at', {
                inactivityNotifiedAt: fixedNow.toISOString(),
            });

            expect(deactivateSpy).toHaveBeenCalledTimes(1);
            expect(deactivateSpy).toHaveBeenCalledWith('acc-ready-for-deletion');
            expect(deactivateSpy).not.toHaveBeenCalledWith('acc-logged-in-after-notice');
            expect(deactivateSpy).not.toHaveBeenCalledWith('acc-grace-not-elapsed');

            expect(report.inactivityNoticesSent).toBe(2);
            expect(report.inactiveAccountsDeleted).toBe(1);
            expect(report.errorsCount).toBe(0);
        });
    });

    describe('expired polls (> 5 years)', () => {
        it('deletes polls older than 5 years while keeping newer polls untouched', async () => {
            const oldPollDate = new Date('2021-12-01T00:00:00.000Z');
            const newerPollDate = new Date('2022-01-15T00:00:00.000Z');

            const polls: playerPollService.Model.IPlayerPoll[] = [
                {
                    _id: 'poll-old-1',
                    playerId: 'p1',
                    firstName: 'Jan',
                    lastName: 'Nowak',
                    status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                    createdAt: oldPollDate,
                },
                {
                    _id: 'poll-new-1',
                    playerId: 'p2',
                    firstName: 'Anna',
                    lastName: 'Kowalska',
                    status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                    createdAt: newerPollDate,
                },
            ];

            vi.spyOn(accountService.DB.Get, 'all').mockResolvedValue([]);
            vi.spyOn(playerPollService.DB.Get, 'all').mockResolvedValue(polls);
            const deleteSpy = vi
                .spyOn(playerPollService.DB, 'delete')
                .mockResolvedValue(true);

            const report = await Helpers.runRetentionCleanup({ dryRun: false });

            expect(deleteSpy).toHaveBeenCalledTimes(1);
            expect(deleteSpy).toHaveBeenCalledWith('poll-old-1');
            expect(report.expiredPollsDeleted).toBe(1);
            expect(report.errorsCount).toBe(0);
        });
    });

    describe('dryRun mode', () => {
        it('reports counts without calling update, email, deactivateUserAccount, or delete when dryRun is true', async () => {
            const expiredCode = {
                value: '000000',
                createdAt: new Date(fixedNow.getTime() - 20 * 60 * 1000).toISOString(),
            };
            const over36MonthsAgo = '2023-01-01T00:00:00.000Z';
            const over30DaysAgo = '2026-10-01T00:00:00.000Z';

            vi.spyOn(accountService.DB.Get, 'all').mockResolvedValue([
                {
                    _id: 'acc-1',
                    email: 'one@example.com',
                    lastSeenAt: over36MonthsAgo,
                    verificationCodes: [expiredCode],
                },
                {
                    _id: 'acc-2',
                    email: 'two@example.com',
                    lastSeenAt: over36MonthsAgo,
                    inactivityNotifiedAt: over30DaysAgo,
                },
            ]);
            vi.spyOn(playerPollService.DB.Get, 'all').mockResolvedValue([
                {
                    _id: 'poll-old',
                    playerId: 'p1',
                    firstName: 'Jan',
                    lastName: 'Nowak',
                    status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                    createdAt: new Date('2020-01-01T00:00:00.000Z'),
                },
            ]);

            const updateSpy = vi.spyOn(accountService.DB, 'update');
            const warnSpy = vi.spyOn(mailService.Email.prototype, 'sendInactivityWarning');
            const deactivateSpy = vi.spyOn(accountService.helpers, 'deactivateUserAccount');
            const deletePollSpy = vi.spyOn(playerPollService.DB, 'delete');

            const report = await Helpers.runRetentionCleanup({ dryRun: true });

            expect(updateSpy).not.toHaveBeenCalled();
            expect(warnSpy).not.toHaveBeenCalled();
            expect(deactivateSpy).not.toHaveBeenCalled();
            expect(deletePollSpy).not.toHaveBeenCalled();

            expect(report).toEqual({
                dryRun: true,
                executedAt: fixedNow.toISOString(),
                expiredOtpsAccountsUpdated: 1,
                expiredOtpsRemoved: 1,
                inactivityNoticesSent: 1,
                inactiveAccountsDeleted: 1,
                expiredPollsDeleted: 1,
                errorsCount: 0,
                errors: [],
            });
        });
    });

    describe('mid-loop error handling and PII sanitization', () => {
        it('catches individual record failures without PII, continues remaining records, reports to Sentry, and retries cleanly', async () => {
            const expiredCode = {
                value: 'secret-otp-999',
                createdAt: new Date(fixedNow.getTime() - 20 * 60 * 1000).toISOString(),
            };
            const over36MonthsAgo = '2023-01-01T00:00:00.000Z';

            vi.spyOn(accountService.DB.Get, 'all').mockResolvedValue([
                {
                    _id: 'acc-fail',
                    email: 'failuser@example.com',
                    lastSeenAt: fixedNow.toISOString(),
                    verificationCodes: [expiredCode],
                },
                {
                    _id: 'acc-ok',
                    email: 'okuser@example.com',
                    lastSeenAt: over36MonthsAgo,
                    verificationCodes: [expiredCode],
                },
            ]);
            vi.spyOn(playerPollService.DB.Get, 'all').mockResolvedValue([
                {
                    _id: 'poll-fail',
                    playerId: 'p1',
                    firstName: 'Jan',
                    lastName: 'Nowak',
                    status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                    createdAt: new Date('2020-01-01T00:00:00.000Z'),
                },
                {
                    _id: 'poll-ok',
                    playerId: 'p2',
                    firstName: 'Anna',
                    lastName: 'Kowalska',
                    status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                    createdAt: new Date('2020-02-01T00:00:00.000Z'),
                },
            ]);

            vi.spyOn(mailService.Email.prototype, 'sendInactivityWarning').mockResolvedValue(
                undefined
            );
            vi.spyOn(accountService.DB, 'update').mockImplementation(async (id) => {
                if (id === 'acc-fail') {
                    throw new Error('DB timeout for failuser@example.com');
                }
                return null;
            });
            vi.spyOn(playerPollService.DB, 'delete').mockImplementation(async (id) => {
                if (id === 'poll-fail') {
                    throw new Error('Poll delete failure');
                }
                return true;
            });

            const sentrySpy = vi.mocked(Sentry.captureMessage);

            const firstReport = await Helpers.runRetentionCleanup({ dryRun: false });

            expect(firstReport.errorsCount).toBe(2);
            expect(firstReport.expiredOtpsAccountsUpdated).toBe(1);
            expect(firstReport.inactivityNoticesSent).toBe(1);
            expect(firstReport.expiredPollsDeleted).toBe(1);

            expect(firstReport.errors).toEqual([
                {
                    step: 'EXPIRED_OTPS',
                    entityType: 'Account',
                    entityId: 'acc-fail',
                    message: 'DB timeout for [redacted-email]',
                },
                {
                    step: 'EXPIRED_POLLS',
                    entityType: 'PlayerPoll',
                    entityId: 'poll-fail',
                    message: 'Poll delete failure',
                },
            ]);

            const serialized = JSON.stringify(firstReport);
            expect(serialized).not.toContain('failuser@example.com');
            expect(serialized).not.toContain('okuser@example.com');
            expect(serialized).not.toContain('secret-otp-999');

            expect(sentrySpy).toHaveBeenCalledTimes(1);
            expect(sentrySpy).toHaveBeenCalledWith(
                expect.stringContaining('2 error(s)'),
                'error'
            );

            // Retry succeeds cleanly once DB recovers
            vi.spyOn(accountService.DB, 'update').mockResolvedValue(null);
            vi.spyOn(playerPollService.DB, 'delete').mockResolvedValue(true);

            const retryReport = await Helpers.runRetentionCleanup({ dryRun: false });
            expect(retryReport.errorsCount).toBe(0);
            expect(retryReport.expiredOtpsAccountsUpdated).toBe(2);
            expect(retryReport.expiredPollsDeleted).toBe(2);
        });
    });
});
