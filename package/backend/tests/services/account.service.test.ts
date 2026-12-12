import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DB, helpers, Model } from '../../src/services/account.service';
import { playerPollService } from '../../src/services';
import { ConstantsCourse, ConstantsGlobal } from '../../src/core/constants';
import { ApiError } from '../../src/core/errorAdapter';
import { ConsentMethodEnum, ConsentStatusEnum } from '../../src/shared/rodo.contract';

describe('account.service', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    describe('DB.findByEmail', () => {
        it('should return null if email is empty or missing', async () => {
            const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
            const result = await DB.findByEmail('');
            expect(result).toBeNull();
            expect(consoleSpy).toHaveBeenCalled();
        });

        it('should return account when found in database', async () => {
            const mockAccount = { _id: '123', email: 'test@example.com' } as Model.IAccount;
            vi.spyOn(Model.Account, 'find').mockReturnValue({
                limit: () => ({
                    lean: () => ({
                        exec: async () => [mockAccount],
                    }),
                }),
            } as unknown as ReturnType<typeof Model.Account.find>);

            const result = await DB.findByEmail('test@example.com');
            expect(result).toEqual(mockAccount);
        });

        it('should return null if account is not found in database', async () => {
            vi.spyOn(Model.Account, 'find').mockReturnValue({
                limit: () => ({
                    lean: () => ({
                        exec: async () => [],
                    }),
                }),
            } as unknown as ReturnType<typeof Model.Account.find>);

            const result = await DB.findByEmail('nonexistent@example.com');
            expect(result).toBeNull();
        });

        it('should catch database errors and return null', async () => {
            vi.spyOn(Model.Account, 'find').mockReturnValue({
                limit: () => ({
                    lean: () => ({
                        exec: async () => {
                            throw new Error('DB Connection error');
                        },
                    }),
                }),
            } as unknown as ReturnType<typeof Model.Account.find>);

            const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
            const result = await DB.findByEmail('error@example.com');
            expect(result).toBeNull();
            expect(consoleSpy).toHaveBeenCalled();
        });
    });

    describe('helpers.refreshLastSeenAt', () => {
        it('should update lastSeenAt when user is found', async () => {
            const mockUser = { _id: 'user123', email: 'user@example.com' } as Model.IAccount;
            vi.spyOn(DB.Find, 'byId').mockResolvedValue(mockUser);
            const updateSpy = vi.spyOn(DB, 'update').mockResolvedValue(mockUser);

            await helpers.refreshLastSeenAt('user123');

            expect(DB.Find.byId).toHaveBeenCalledWith('user123');
            expect(updateSpy).toHaveBeenCalledWith('user123', expect.objectContaining({
                lastSeenAt: expect.any(String),
            }));
        });

        it('should do nothing if user is not found', async () => {
            vi.spyOn(DB.Find, 'byId').mockResolvedValue(null);
            const updateSpy = vi.spyOn(DB, 'update').mockResolvedValue(null);

            await helpers.refreshLastSeenAt('nonexistent');

            expect(DB.Find.byId).toHaveBeenCalledWith('nonexistent');
            expect(updateSpy).not.toHaveBeenCalled();
        });
    });

    describe('helpers.generateVerificationCode', () => {
        it('should generate a 6-digit numeric verification code in [100000..999999]', () => {
            const code = helpers.generateVerificationCode();
            expect(code).toMatch(/^\d{6}$/);
            expect(Number(code)).toBeGreaterThanOrEqual(100000);
            expect(Number(code)).toBeLessThanOrEqual(999999);
        });
    });

    describe('helpers.secureOutput', () => {
        it('should return secured account fields and strip sensitive data', () => {
            const fullUser: Model.IAccount = {
                _id: 'user123',
                cookiesAgreement: true,
                countryCode: 'PL',
                email: 'test@example.com',
                firstName: 'Jan',
                isEnabled: true,
                lastName: 'Kowalski',
                rodoAgreement: true,
                role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                userInterfaceLanguage: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.pl,
                failedLoginAttempts: 2,
                latestFailedLoginAt: new Date().toISOString(),
                verificationCodes: [{ value: '123456', createdAt: new Date().toISOString() }],
            };

            const secured = helpers.secureOutput(fullUser);

            expect(secured).toEqual({
                _id: 'user123',
                cookiesAgreement: true,
                countryCode: 'PL',
                email: 'test@example.com',
                firstName: 'Jan',
                isEnabled: true,
                lastName: 'Kowalski',
                rodoAgreement: true,
                role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                userInterfaceLanguage: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.pl,
            });
            expect((secured as Record<string, unknown>).verificationCodes).toBeUndefined();
            expect((secured as Record<string, unknown>).failedLoginAttempts).toBeUndefined();
        });

        it('should include rodoAgreementAcceptedAt and rodoAgreementLocale in secured output when present', () => {
            const fullUser: Model.IAccount = {
                _id: 'user123',
                cookiesAgreement: true,
                countryCode: 'PL',
                email: 'test@example.com',
                firstName: 'Jan',
                isEnabled: true,
                lastName: 'Kowalski',
                rodoAgreement: true,
                rodoAgreementAcceptedAt: '2026-12-10T12:00:00.000Z',
                rodoAgreementLocale: 'pl',
                role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                userInterfaceLanguage: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.pl,
            };

            const secured = helpers.secureOutput(fullUser);

            expect(secured.rodoAgreementAcceptedAt).toBe('2026-12-10T12:00:00.000Z');
            expect(secured.rodoAgreementLocale).toBe('pl');
        });
    });

    describe('helpers.validateVerificationCode', () => {
        it('should validate matching non-expired code and reset failed attempts', async () => {
            const validCode = '123456';
            const user: Model.IAccount = {
                _id: 'user123',
                failedLoginAttempts: 1,
                verificationCodes: [{ value: validCode, createdAt: new Date().toISOString() }],
            };
            const updateSpy = vi.spyOn(DB, 'update').mockResolvedValue(null);

            await expect(helpers.validateVerificationCode(user, validCode)).resolves.toBeUndefined();

            expect(updateSpy).toHaveBeenCalledWith('user123', expect.objectContaining({
                verificationCodes: [],
                failedLoginAttempts: 0,
                latestFailedLoginAt: null,
            }));
        });

        it('should throw INCORRECT_VERIFICATION_CODE and increment failedLoginAttempts when code does not match', async () => {
            const user: Model.IAccount = {
                _id: 'user123',
                failedLoginAttempts: 0,
                verificationCodes: [{ value: '123456', createdAt: new Date().toISOString() }],
            };
            const updateSpy = vi.spyOn(DB, 'update').mockResolvedValue(null);

            await expect(helpers.validateVerificationCode(user, '654321')).rejects.toThrow();

            expect(updateSpy).toHaveBeenCalledWith('user123', expect.objectContaining({
                failedLoginAttempts: 1,
                latestFailedLoginAt: expect.any(String),
            }));
        });

        it('should throw VERIFICATION_CODE_EXPIRED when code is expired', async () => {
            const expiredDate = new Date(Date.now() - 30 * 60 * 1000).toISOString(); // 30 mins ago (limit is 15)
            const user: Model.IAccount = {
                _id: 'user123',
                failedLoginAttempts: 0,
                verificationCodes: [{ value: '123456', createdAt: expiredDate }],
            };
            const updateSpy = vi.spyOn(DB, 'update').mockResolvedValue(null);

            await expect(helpers.validateVerificationCode(user, '123456')).rejects.toThrow();

            expect(updateSpy).toHaveBeenCalledWith('user123', expect.objectContaining({
                failedLoginAttempts: 1,
            }));
        });

        it('should throw ACCOUNT_TEMPORARILY_BLOCKED when failed login limit is reached', async () => {
            const user: Model.IAccount = {
                _id: 'user123',
                failedLoginAttempts: ConstantsGlobal.App.FAILED_LOGIN_ATTEMPTS_LIMIT,
                latestFailedLoginAt: new Date().toISOString(),
                verificationCodes: [{ value: '123456', createdAt: new Date().toISOString() }],
            };
            const updateSpy = vi.spyOn(DB, 'update').mockResolvedValue(null);

            await expect(helpers.validateVerificationCode(user, '123456')).rejects.toSatisfy((err: ApiError) => {
                return err.httpCode === 401 && err.message === 'Account temporarily blocked.';
            });

            expect(updateSpy).toHaveBeenCalledWith('user123', expect.objectContaining({
                failedLoginAttempts: ConstantsGlobal.App.FAILED_LOGIN_ATTEMPTS_LIMIT + 1,
                latestFailedLoginAt: expect.any(String),
            }));
        });

        it('should reset failed login count if previous block duration has expired', async () => {
            const oldFailedLoginAt = new Date(Date.now() - 60 * 60 * 1000).toISOString(); // 1 hour ago
            const user: Model.IAccount = {
                _id: 'user123',
                failedLoginAttempts: ConstantsGlobal.App.FAILED_LOGIN_ATTEMPTS_LIMIT,
                latestFailedLoginAt: oldFailedLoginAt,
                verificationCodes: [{ value: '123456', createdAt: new Date().toISOString() }],
            };
            const updateSpy = vi.spyOn(DB, 'update').mockResolvedValue(null);

            await expect(helpers.validateVerificationCode(user, '123456')).resolves.toBeUndefined();

            expect(updateSpy).toHaveBeenCalledWith('user123', expect.objectContaining({
                failedLoginAttempts: 0,
                verificationCodes: [],
            }));
        });
    });

    describe('helpers.deactivateUserAccount', () => {
        it('should cascade-delete player polls, hard-delete account, and return cleared non-PII summary', async () => {
            const deletePollsSpy = vi.spyOn(playerPollService.DB, 'deleteMany').mockResolvedValue(2);
            const deleteAccountSpy = vi.spyOn(DB, 'delete').mockResolvedValue(true);

            const result = await helpers.deactivateUserAccount('user123');

            expect(deletePollsSpy).toHaveBeenCalledWith({
                $or: [{ playerId: 'user123' }, { mentorId: 'user123' }],
            });
            expect(deleteAccountSpy).toHaveBeenCalledWith('user123');
            expect(result).toEqual({
                _id: 'user123',
                cookiesAgreement: false,
                confirmed: false,
                countryCode: '',
                email: '',
                firstName: '',
                isEnabled: false,
                lastName: '',
                rodoAgreement: false,
            });
        });
    });

    describe('helpers.exportUserData', () => {
        it('should throw USER_NOT_FOUND when account does not exist', async () => {
            vi.spyOn(DB.Find, 'byId').mockResolvedValue(null);
            const byQuerySpy = vi.spyOn(playerPollService.DB.Find, 'byQuery');

            await expect(helpers.exportUserData('missing-user')).rejects.toMatchObject({
                name: 'USER_NOT_FOUND',
                httpCode: 404,
            });
            expect(byQuerySpy).not.toHaveBeenCalled();
        });

        it('should export sanitized account and own/mentored assessments while stripping verificationCodes and internal fields', async () => {
            const user: Model.IAccount = {
                _id: 'user123',
                cookiesAgreement: true,
                confirmed: true,
                countryCode: 'PL',
                email: 'jan@example.com',
                firstName: 'Jan',
                inactivityNotifiedAt: '2026-11-01T00:00:00.000Z',
                isEnabled: true,
                lastName: 'Kowalski',
                latestUserAgentData: 'Mozilla/5.0',
                failedLoginAttempts: 1,
                rodoAgreement: true,
                rodoAgreementAcceptedAt: '2026-01-01T10:00:00.000Z',
                rodoAgreementLocale: 'pl',
                role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                userInterfaceLanguage: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.pl,
                verificationCodes: [{ value: '999999', createdAt: '2026-12-10T10:00:00.000Z' }],
            };

            const poll: playerPollService.Model.IPlayerPoll = {
                _id: 'poll-1',
                __v: 0,
                playerId: 'user123',
                mentorId: 'mentor-1',
                firstName: 'Jan',
                lastName: 'Kowalski',
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                score: 4,
                categoryScores: [
                    { category: ConstantsCourse.Module.CATEGORY.MENTAL_HEALTH, points: 4 },
                ],
                answers: [{ questionNumber: 1, points: 1, response: '1' }],
                consentStatus: ConsentStatusEnum.GRANTED,
                consentGrantedAt: '2026-12-01T10:00:00.000Z',
                consentMethod: ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT,
                consentLanguage: 'pl',
                paperDocumentReference: 'DOC-42',
                createdAt: new Date('2026-12-01T10:00:00.000Z'),
                updatedAt: new Date('2026-12-01T10:05:00.000Z'),
            };

            vi.spyOn(DB.Find, 'byId').mockResolvedValue(user);
            const byQuerySpy = vi
                .spyOn(playerPollService.DB.Find, 'byQuery')
                .mockResolvedValue([poll]);

            const exported = await helpers.exportUserData('user123');

            expect(byQuerySpy).toHaveBeenCalledWith({
                $or: [{ playerId: 'user123' }, { mentorId: 'user123' }],
            });
            expect(exported.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
            expect(exported.account).toEqual(helpers.secureOutput(user));
            expect((exported.account as unknown as Record<string, unknown>).verificationCodes).toBeUndefined();
            expect((exported.account as unknown as Record<string, unknown>).latestUserAgentData).toBeUndefined();
            expect((exported.account as unknown as Record<string, unknown>).inactivityNotifiedAt).toBeUndefined();

            expect(exported.assessments).toEqual([
                {
                    _id: 'poll-1',
                    createdAt: new Date('2026-12-01T10:00:00.000Z'),
                    updatedAt: new Date('2026-12-01T10:05:00.000Z'),
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                    score: 4,
                    categoryScores: [
                        { category: ConstantsCourse.Module.CATEGORY.MENTAL_HEALTH, points: 4 },
                    ],
                    consentStatus: ConsentStatusEnum.GRANTED,
                    consentGrantedAt: '2026-12-01T10:00:00.000Z',
                    consentMethod: ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT,
                    consentLanguage: 'pl',
                    paperDocumentReference: 'DOC-42',
                },
            ]);
            const exportedAssessment = exported.assessments[0] as unknown as Record<string, unknown>;
            expect(exportedAssessment.answers).toBeUndefined();
            expect(exportedAssessment.playerId).toBeUndefined();
            expect(exportedAssessment.mentorId).toBeUndefined();
            expect(exportedAssessment.__v).toBeUndefined();
        });
    });

    describe('helpers.issueVerificationCode', () => {
        it('should generate code, slice verificationCodes to limit and update user', async () => {
            const existingCodes = Array.from({ length: ConstantsGlobal.App.VERIFICATION_CODES_ARRAY_LENGTH }, (_, idx) => ({
                createdAt: `2026-12-10T10:00:0${idx}.000Z`,
                value: `00000${idx}`,
            }));
            const user: Model.IAccount = {
                _id: 'user123',
                email: 'user@example.com',
                verificationCodes: existingCodes,
            };
            const updatedUser: Model.IAccount = {
                ...user,
                verificationCodes: [{ createdAt: '2026-12-10T12:00:00.000Z', value: '654321' }, ...existingCodes.slice(0, 4)],
            };

            vi.spyOn(helpers, 'generateVerificationCode').mockReturnValue('654321');
            const updateSpy = vi.spyOn(DB, 'update').mockResolvedValue(updatedUser);

            const result = await helpers.issueVerificationCode(user);

            expect(updateSpy).toHaveBeenCalledWith('user123', {
                verificationCodes: expect.arrayContaining([expect.objectContaining({ value: '654321' })]),
            });
            const savedCodes = updateSpy.mock.calls[0][1].verificationCodes;
            expect(savedCodes).toHaveLength(ConstantsGlobal.App.VERIFICATION_CODES_ARRAY_LENGTH);
            expect(savedCodes[0].value).toBe('654321');
            expect(result).toEqual({ user: updatedUser, verificationCode: '654321' });
        });
    });

    describe('helpers.registerAccount', () => {
        it('should create new Senior account by default with flat rodoAgreement fields', async () => {
            vi.spyOn(DB, 'findByEmail').mockResolvedValue(null);
            vi.spyOn(helpers, 'generateVerificationCode').mockReturnValue('123456');
            const createSpy = vi.spyOn(DB, 'create').mockImplementation(async (payload) => ({
                _id: 'newuser1',
                ...payload,
            }));

            const result = await helpers.registerAccount(
                {
                    email: '  NEW@Example.com ',
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    countryCode: 'PL',
                    legalAcceptance: { accepted: true, documentLocale: 'pl' },
                },
                'Vitest-Agent'
            );

            expect(createSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    email: 'new@example.com',
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    countryCode: 'PL',
                    role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                    confirmed: false,
                    isEnabled: true,
                    rodoAgreement: true,
                    rodoAgreementAcceptedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/),
                    rodoAgreementLocale: 'pl',
                    latestUserAgentData: 'Vitest-Agent',
                })
            );
            expect(result.isNewUser).toBe(true);
            expect(result.verificationCode).toBe('123456');
            expect(result.user._id).toBe('newuser1');
        });

        it('should create MENTOR account when MENTOR role is provided', async () => {
            vi.spyOn(DB, 'findByEmail').mockResolvedValue(null);
            vi.spyOn(helpers, 'generateVerificationCode').mockReturnValue('123456');
            const createSpy = vi.spyOn(DB, 'create').mockImplementation(async (payload) => ({
                _id: 'mentor1',
                ...payload,
            }));

            const result = await helpers.registerAccount({
                email: 'mentor@example.com',
                firstName: 'Anna',
                lastName: 'Nowak',
                countryCode: 'IT',
                role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                legalAcceptance: { accepted: true, documentLocale: 'it' },
            });

            expect(createSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                    rodoAgreementLocale: 'it',
                })
            );
            expect(result.isNewUser).toBe(true);
        });

        it('should throw VALIDATION_ERROR when legalAcceptance.accepted is not true for new user', async () => {
            vi.spyOn(DB, 'findByEmail').mockResolvedValue(null);
            const createSpy = vi.spyOn(DB, 'create');

            await expect(
                helpers.registerAccount({
                    email: 'new@example.com',
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    countryCode: 'PL',
                    legalAcceptance: { accepted: false, documentLocale: 'pl' },
                })
            ).rejects.toBeInstanceOf(ApiError);
            expect(createSpy).not.toHaveBeenCalled();
        });

        it('should delegate to issueVerificationCode without overwriting existing user', async () => {
            const existingUser: Model.IAccount = {
                _id: 'user123',
                email: 'existing@example.com',
                firstName: 'Jan',
                role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                confirmed: true,
                verificationCodes: [],
            };
            vi.spyOn(DB, 'findByEmail').mockResolvedValue(existingUser);
            const createSpy = vi.spyOn(DB, 'create');
            const issueSpy = vi.spyOn(helpers, 'issueVerificationCode').mockResolvedValue({
                user: existingUser,
                verificationCode: '987654',
            });

            const result = await helpers.registerAccount({
                email: 'existing@example.com',
                firstName: 'Hacker',
                lastName: 'Test',
                countryCode: 'DE',
                role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                legalAcceptance: { accepted: true, documentLocale: 'de' },
            });

            expect(createSpy).not.toHaveBeenCalled();
            expect(issueSpy).toHaveBeenCalledWith(existingUser);
            expect(result).toEqual({
                user: existingUser,
                isNewUser: false,
                verificationCode: '987654',
            });
        });
    });

    describe('helpers.updateUserProfile', () => {
        it('should throw USER_WITH_EMAIL_NOT_FOUND when email differs from existing user email', async () => {
            const user: Model.IAccount = { _id: 'user123', email: 'original@example.com' };

            await expect(
                helpers.updateUserProfile(user, { email: 'other@example.com' })
            ).rejects.toSatisfy((err: ApiError) => err.httpCode === 404);
        });

        it('should deactivate account when isEnabled is false', async () => {
            const user: Model.IAccount = { _id: 'user123', email: 'user@example.com', isEnabled: true };
            const deactivated: Model.IAccount = { _id: 'user123', isEnabled: false };
            const deactivateSpy = vi.spyOn(helpers, 'deactivateUserAccount').mockResolvedValue(deactivated);
            const updateSpy = vi.spyOn(DB, 'update');

            const result = await helpers.updateUserProfile(user, { isEnabled: false });

            expect(deactivateSpy).toHaveBeenCalledWith('user123');
            expect(updateSpy).not.toHaveBeenCalled();
            expect(result).toEqual(deactivated);
        });

        it('should update only whitelisted profile fields and ignore privilege escalation fields', async () => {
            const user: Model.IAccount = {
                _id: 'user123',
                email: 'user@example.com',
                role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
            };
            const updateSpy = vi.spyOn(DB, 'update').mockResolvedValue({ ...user, firstName: 'Anna' });

            const maliciousInput = {
                firstName: 'Anna',
                role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                confirmed: true,
                isEnabled: true,
                rodoAgreement: false,
                rodoAgreementAcceptedAt: '2099-01-01T00:00:00.000Z',
                rodoAgreementLocale: 'en',
                verificationCodes: [{ value: '000000' }],
            } as unknown as Model.UpdateAccountInput;

            await helpers.updateUserProfile(user, maliciousInput);

            expect(updateSpy).toHaveBeenCalledWith('user123', {
                firstName: 'Anna',
            });
        });
    });
});
