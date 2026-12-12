import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Request, Response, Router } from 'express';
import {
    register,
    login,
    confirm,
    refreshToken,
    getCurrentUser,
    updateAccount,
    exportUserData,
    default as setupUserAuth,
} from '../../src/controllers/userAuth.controller';
import {
    validateLogin as validateLoginMiddleware,
    validateRegister as validateRegisterMiddleware,
    editAccount as editAccountMiddleware,
} from '../../src/middlewares/validators/userAuth';
import { accountService, mailService } from '../../src/services';
import { ConstantsGlobal } from '../../src/core/constants';
import { ApiError } from '../../src/core/errorAdapter';
import { RegisterLegalAcceptancePayload } from '../../src/shared/rodo.contract';
import { appRoute } from '../../src/shared/route';
import { security } from '../../src/shared/security';

function createValidLegalAcceptance(
    overrides: Partial<RegisterLegalAcceptancePayload> = {}
): RegisterLegalAcceptancePayload {
    return {
        accepted: true,
        documentLocale: 'pl',
        ...overrides,
    };
}

function createMockReqRes(reqOptions: Partial<Request> = {}) {
    const req = {
        body: {},
        params: {},
        headers: {},
        ...reqOptions,
    } as unknown as Request;

    const res = {} as Response;
    res.status = vi.fn().mockReturnValue(res);
    res.json = vi.fn().mockReturnValue(res);
    res.send = vi.fn().mockReturnValue(res);

    return { req, res };
}

describe('userAuth.controller', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        vi.spyOn(mailService.Email.prototype, 'sendVerificationCode').mockImplementation(() => Promise.resolve());
    });

    describe('register', () => {
        it('should automatically log in existing confirmed user without overwriting profile/role', async () => {
            const legalAcceptance = createValidLegalAcceptance();
            const { req, res } = createMockReqRes({
                body: {
                    email: 'existing@example.com',
                    firstName: 'AttemptedOverwrite',
                    lastName: 'Hacker',
                    countryCode: 'DE',
                    role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                    legalAcceptance,
                },
            });

            const existingUser = {
                _id: 'user123',
                email: 'existing@example.com',
                firstName: 'Jan',
                lastName: 'Kowalski',
                countryCode: 'PL',
                role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                confirmed: true,
                userInterfaceLanguage: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.pl,
                verificationCodes: [],
            } as unknown as accountService.Model.IAccount;

            vi.spyOn(accountService.DB, 'findByEmail').mockResolvedValue(existingUser);
            vi.spyOn(accountService.helpers, 'generateVerificationCode').mockReturnValue('987654');
            const createSpy = vi.spyOn(accountService.DB, 'create');
            const updateSpy = vi.spyOn(accountService.DB, 'update').mockResolvedValue(existingUser);
            const sendVerificationCodeSpy = vi.spyOn(mailService.Email.prototype, 'sendVerificationCode').mockImplementation(() => Promise.resolve());

            await register(req, res);

            expect(createSpy).not.toHaveBeenCalled();
            expect(updateSpy).toHaveBeenCalledWith('user123', {
                verificationCodes: expect.arrayContaining([expect.objectContaining({ value: '987654' })]),
            });
            expect(sendVerificationCodeSpy).toHaveBeenCalledWith('987654', ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.pl, false);
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    message: 'Verification required',
                })
            );
        });

        it('should create new Senior user by default with flat rodoAgreement fields', async () => {
            const legalAcceptance = createValidLegalAcceptance();
            const { req, res } = createMockReqRes({
                body: {
                    email: 'NEW@Example.com',
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    countryCode: 'PL',
                    legalAcceptance,
                },
                headers: { 'user-agent': 'Vitest-Agent' },
            });

            vi.spyOn(accountService.DB, 'findByEmail').mockResolvedValue(null);
            vi.spyOn(accountService.helpers, 'generateVerificationCode').mockReturnValue('123456');
            const createSpy = vi.spyOn(accountService.DB, 'create').mockResolvedValue({
                _id: 'newuser1',
                email: 'new@example.com',
                confirmed: false,
                role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
            } as unknown as accountService.Model.IAccount);

            await register(req, res);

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
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    message: 'Verification required',
                })
            );
        });

        it('should create new MENTOR user when MENTOR role is explicitly selected', async () => {
            const legalAcceptance = createValidLegalAcceptance({ documentLocale: 'en' });
            const { req, res } = createMockReqRes({
                body: {
                    email: 'mentor@example.com',
                    firstName: 'Anna',
                    lastName: 'Nowak',
                    countryCode: 'IT',
                    role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                    legalAcceptance,
                },
                headers: { 'user-agent': 'Vitest-Agent' },
            });

            vi.spyOn(accountService.DB, 'findByEmail').mockResolvedValue(null);
            vi.spyOn(accountService.helpers, 'generateVerificationCode').mockReturnValue('123456');
            const createSpy = vi.spyOn(accountService.DB, 'create').mockResolvedValue({
                _id: 'mentor1',
                email: 'mentor@example.com',
                confirmed: false,
                role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
            } as unknown as accountService.Model.IAccount);

            await register(req, res);

            expect(createSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                    confirmed: false,
                    isEnabled: true,
                    rodoAgreement: true,
                    rodoAgreementLocale: 'en',
                })
            );
            expect(res.status).toHaveBeenCalledWith(200);
        });

        it('should update verification codes and send login email if user exists and is not confirmed', async () => {
            const { req, res } = createMockReqRes({
                body: {
                    email: 'unconfirmed@example.com',
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    countryCode: 'PL',
                    legalAcceptance: createValidLegalAcceptance(),
                },
                headers: {},
            });

            const unconfirmedUser = {
                _id: 'user123',
                email: 'unconfirmed@example.com',
                confirmed: false,
                userInterfaceLanguage: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.en,
                verificationCodes: [],
            } as unknown as accountService.Model.IAccount;

            vi.spyOn(accountService.DB, 'findByEmail').mockResolvedValue(unconfirmedUser);
            vi.spyOn(accountService.helpers, 'generateVerificationCode').mockReturnValue('654321');
            const updateSpy = vi.spyOn(accountService.DB, 'update').mockResolvedValue(unconfirmedUser);
            const sendVerificationCodeSpy = vi.spyOn(mailService.Email.prototype, 'sendVerificationCode').mockImplementation(() => Promise.resolve());

            await register(req, res);

            expect(updateSpy).toHaveBeenCalledWith('user123', {
                verificationCodes: expect.arrayContaining([expect.objectContaining({ value: '654321' })]),
            });
            expect(sendVerificationCodeSpy).toHaveBeenCalledWith('654321', ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.en, false);
            expect(res.status).toHaveBeenCalledWith(200);
        });

        it('should call sendVerificationCode with register flag set to true for new account', async () => {
            const { req, res } = createMockReqRes({
                body: {
                    email: 'new@example.com',
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    countryCode: 'PL',
                    legalAcceptance: createValidLegalAcceptance(),
                },
                headers: { 'user-agent': 'Vitest-Agent' },
            });

            vi.spyOn(accountService.DB, 'findByEmail').mockResolvedValue(null);
            vi.spyOn(accountService.helpers, 'generateVerificationCode').mockReturnValue('123456');
            vi.spyOn(accountService.DB, 'create').mockResolvedValue({
                _id: 'newuser1',
                email: 'new@example.com',
                confirmed: false,
                userInterfaceLanguage: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.en,
            } as unknown as accountService.Model.IAccount);

            const sendVerificationCodeSpy = vi.spyOn(mailService.Email.prototype, 'sendVerificationCode').mockImplementation(() => Promise.resolve());

            await register(req, res);

            expect(sendVerificationCodeSpy).toHaveBeenCalledWith('123456', ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.en, true);
        });

        it('should resolve and save userInterfaceLanguage from req.body on registration', async () => {
            const { req, res } = createMockReqRes({
                body: {
                    email: 'new@example.com',
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    countryCode: 'IT',
                    userInterfaceLanguage: 'it',
                    legalAcceptance: createValidLegalAcceptance({ documentLocale: 'it' }),
                },
                headers: { 'user-agent': 'Vitest-Agent' },
            });

            vi.spyOn(accountService.DB, 'findByEmail').mockResolvedValue(null);
            vi.spyOn(accountService.helpers, 'generateVerificationCode').mockReturnValue('123456');
            const createSpy = vi.spyOn(accountService.DB, 'create').mockResolvedValue({
                _id: 'newuser1',
                email: 'new@example.com',
                confirmed: false,
                userInterfaceLanguage: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.it,
            } as unknown as accountService.Model.IAccount);

            const sendVerificationCodeSpy = vi.spyOn(mailService.Email.prototype, 'sendVerificationCode').mockImplementation(() => Promise.resolve());

            await register(req, res);

            expect(createSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    userInterfaceLanguage: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.it,
                })
            );
            expect(sendVerificationCodeSpy).toHaveBeenCalledWith('123456', ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.it, true);
        });
    });

    describe('login', () => {
        it('should return unified 200 Verification required without sending email when account does not exist or is disabled', async () => {
            const { req, res } = createMockReqRes({
                body: { email: 'notfound@example.com' },
            });

            vi.spyOn(accountService.DB, 'findByEmail').mockResolvedValue(null);
            const sendSpy = vi.spyOn(mailService.Email.prototype, 'sendVerificationCode');

            await login(req, res);

            expect(sendSpy).not.toHaveBeenCalled();
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith({ message: 'Verification required' });
        });

        it('should generate verification code, update user and return 200 on login', async () => {
            const { req, res } = createMockReqRes({
                body: { email: 'user@example.com' },
            });

            const user = {
                _id: 'user123',
                email: 'user@example.com',
                userInterfaceLanguage: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.pl,
                verificationCodes: [],
            } as unknown as accountService.Model.IAccount;

            vi.spyOn(accountService.DB, 'findByEmail').mockResolvedValue(user);
            vi.spyOn(accountService.helpers, 'generateVerificationCode').mockReturnValue('999888');
            const updateSpy = vi.spyOn(accountService.DB, 'update').mockResolvedValue(user);

            await login(req, res);

            expect(updateSpy).toHaveBeenCalledWith(
                'user123',
                expect.objectContaining({
                    verificationCodes: expect.arrayContaining([expect.objectContaining({ value: '999888' })]),
                })
            );
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'Verification required' }));
        });

        it('should omit verificationCode from login response when NODE_ENV is not test', async () => {
            const origEnv = process.env.NODE_ENV;
            process.env.NODE_ENV = 'development';

            try {
                const { req, res } = createMockReqRes({
                    body: { email: 'user@example.com' },
                });

                const user = {
                    _id: 'user123',
                    email: 'user@example.com',
                    userInterfaceLanguage: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.pl,
                    verificationCodes: [],
                } as unknown as accountService.Model.IAccount;

                vi.spyOn(accountService.DB, 'findByEmail').mockResolvedValue(user);
                vi.spyOn(accountService.helpers, 'generateVerificationCode').mockReturnValue('999888');
                vi.spyOn(accountService.DB, 'update').mockResolvedValue(user);
                vi.spyOn(mailService.Email.prototype, 'sendVerificationCode').mockImplementation(() => Promise.resolve());

                await login(req, res);

                expect(res.json).toHaveBeenCalledWith({ message: 'Verification required' });
            } finally {
                process.env.NODE_ENV = origEnv;
            }
        });

        it('should call sendVerificationCode with user.userInterfaceLanguage and register flag false', async () => {
            const { req, res } = createMockReqRes({
                body: { email: 'user@example.com' },
            });

            const user = {
                _id: 'user123',
                email: 'user@example.com',
                userInterfaceLanguage: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.es,
                verificationCodes: [],
            } as unknown as accountService.Model.IAccount;

            vi.spyOn(accountService.DB, 'findByEmail').mockResolvedValue(user);
            vi.spyOn(accountService.helpers, 'generateVerificationCode').mockReturnValue('445566');
            vi.spyOn(accountService.DB, 'update').mockResolvedValue(user);
            const sendSpy = vi.spyOn(mailService.Email.prototype, 'sendVerificationCode').mockImplementation(() => Promise.resolve());

            await login(req, res);

            expect(sendSpy).toHaveBeenCalledWith('445566', ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.es, false);
        });
    });

    describe('confirm', () => {
        it('should throw INCORRECT_VERIFICATION_CODE (403) without email PII if user is not found', async () => {
            const { req, res } = createMockReqRes({
                body: { email: 'missing@example.com', verificationCode: '123456' },
            });

            vi.spyOn(accountService.DB, 'findByEmail').mockResolvedValue(null);

            await expect(confirm(req, res)).rejects.toSatisfy((err: ApiError) => {
                return err.httpCode === 403 && err.name === 'INCORRECT_VERIFICATION_CODE' && !err.data;
            });
        });

        it('should validate code, confirm account and return JWT token', async () => {
            const { req, res } = createMockReqRes({
                body: { email: 'user@example.com', verificationCode: '123456' },
                headers: { 'user-agent': 'Browser-Agent' },
            });

            const user = {
                _id: 'user123',
                email: 'user@example.com',
                confirmed: false,
                role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
            } as unknown as accountService.Model.IAccount;

            vi.spyOn(accountService.DB, 'findByEmail').mockResolvedValue(user);
            vi.spyOn(accountService.helpers, 'validateVerificationCode').mockResolvedValue(undefined);
            vi.spyOn(accountService.DB, 'update').mockResolvedValue({ ...user, confirmed: true });

            await confirm(req, res);

            expect(accountService.helpers.validateVerificationCode).toHaveBeenCalledWith(user, '123456', 'Browser-Agent');
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    token: expect.any(String),
                    user: expect.objectContaining({ _id: 'user123' }),
                })
            );
        });
    });

    describe('refreshToken', () => {
        it('should throw INCORRECT_TOKEN_PAYLOAD if params are missing', async () => {
            const { req, res } = createMockReqRes({ params: {} });

            await expect(refreshToken(req, res)).rejects.toSatisfy((err: ApiError) => {
                return err.httpCode === 400;
            });
        });

        it('should reject refresh when account is missing, disabled or unconfirmed', async () => {
            const { req, res } = createMockReqRes({
                params: { userId: 'user123', role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR } as unknown as Record<string, string>,
            });

            vi.spyOn(accountService.DB.Find, 'byId').mockResolvedValue({
                _id: 'user123',
                isEnabled: false,
                confirmed: true,
                role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
            } as unknown as accountService.Model.IAccount);

            await expect(refreshToken(req, res)).rejects.toSatisfy((err: ApiError) => {
                return err.httpCode === 403;
            });
        });

        it('should return a new token signed with DB role when account is active and confirmed', async () => {
            const { req, res } = createMockReqRes({
                params: { userId: 'user123', role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR } as unknown as Record<string, string>,
            });

            vi.spyOn(accountService.DB.Find, 'byId').mockResolvedValue({
                _id: 'user123',
                isEnabled: true,
                confirmed: true,
                role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
            } as unknown as accountService.Model.IAccount);

            const tokenSpy = vi.spyOn(security, 'generateSpecificToken').mockReturnValue('fresh-jwt');

            await refreshToken(req, res);

            expect(tokenSpy).toHaveBeenCalledWith(
                { id: 'user123', role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR },
                '7d'
            );
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith({
                token: 'fresh-jwt',
            });
        });
    });

    describe('getCurrentUser', () => {
        it('should throw INCORRECT_TOKEN_PAYLOAD if userId param is missing', async () => {
            const { req, res } = createMockReqRes({ params: {} });

            await expect(getCurrentUser(req, res)).rejects.toSatisfy((err: ApiError) => {
                return err.httpCode === 400;
            });
        });

        it('should throw USER_NOT_FOUND if user is not in database', async () => {
            const { req, res } = createMockReqRes({
                params: { userId: 'nonexistent' } as unknown as Record<string, string>,
            });

            vi.spyOn(accountService.DB.Find, 'byId').mockResolvedValue(null);

            await expect(getCurrentUser(req, res)).rejects.toSatisfy((err: ApiError) => {
                return err.httpCode === 404 && err.message === 'User not found.';
            });
        });

        it('should return secured user when user is found', async () => {
            const { req, res } = createMockReqRes({
                params: { userId: 'user123' } as unknown as Record<string, string>,
            });

            const user = {
                _id: 'user123',
                email: 'user@example.com',
                firstName: 'Anna',
                lastName: 'Nowak',
                role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
            } as unknown as accountService.Model.IAccount;

            vi.spyOn(accountService.DB.Find, 'byId').mockResolvedValue(user);

            await getCurrentUser(req, res);

            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    _id: 'user123',
                    email: 'user@example.com',
                    firstName: 'Anna',
                })
            );
        });
    });

    describe('updateAccount', () => {
        it('should throw USER_NOT_FOUND if user does not exist', async () => {
            const { req, res } = createMockReqRes({
                params: { userId: 'user123' } as unknown as Record<string, string>,
                body: { firstName: 'Jan' },
            });

            vi.spyOn(accountService.DB.Find, 'byId').mockResolvedValue(null);

            await expect(updateAccount(req, res)).rejects.toSatisfy((err: ApiError) => {
                return err.httpCode === 404;
            });
        });

        it('should throw USER_WITH_EMAIL_NOT_FOUND if body email differs from user email', async () => {
            const { req, res } = createMockReqRes({
                params: { userId: 'user123' } as unknown as Record<string, string>,
                body: { email: 'different@example.com' },
            });

            const user = { _id: 'user123', email: 'original@example.com' } as unknown as accountService.Model.IAccount;
            vi.spyOn(accountService.DB.Find, 'byId').mockResolvedValue(user);

            await expect(updateAccount(req, res)).rejects.toSatisfy((err: ApiError) => {
                return err.httpCode === 404;
            });
        });

        it('should update user and return secured user on valid update', async () => {
            const { req, res } = createMockReqRes({
                params: { userId: 'user123' } as unknown as Record<string, string>,
                body: { firstName: 'Janusz', email: 'user@example.com' },
            });

            const user = { _id: 'user123', email: 'user@example.com', firstName: 'Jan' } as unknown as accountService.Model.IAccount;
            const updatedUser = { ...user, firstName: 'Janusz' };

            vi.spyOn(accountService.DB.Find, 'byId').mockResolvedValue(user);
            vi.spyOn(accountService.DB, 'update').mockResolvedValue(updatedUser);

            await updateAccount(req, res);

            expect(accountService.DB.update).toHaveBeenCalledWith('user123', {
                firstName: 'Janusz',
                email: 'user@example.com',
            });
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    firstName: 'Janusz',
                })
            );
        });

        it('should update profile fields (firstName, lastName, countryCode)', async () => {
            const { req, res } = createMockReqRes({
                params: { userId: 'user123' } as unknown as Record<string, string>,
                body: { firstName: 'Anna', lastName: 'Nowak', countryCode: 'DE' },
            });

            const user = {
                _id: 'user123',
                email: 'user@example.com',
                firstName: 'Jan',
                lastName: 'Kowalski',
                countryCode: 'PL',
                isEnabled: true,
            } as unknown as accountService.Model.IAccount;
            const updatedUser = {
                ...user,
                firstName: 'Anna',
                lastName: 'Nowak',
                countryCode: 'DE',
            };

            vi.spyOn(accountService.DB.Find, 'byId').mockResolvedValue(user);
            vi.spyOn(accountService.DB, 'update').mockResolvedValue(updatedUser);

            await updateAccount(req, res);

            expect(accountService.DB.update).toHaveBeenCalledWith('user123', {
                firstName: 'Anna',
                lastName: 'Nowak',
                countryCode: 'DE',
            });
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    _id: 'user123',
                    firstName: 'Anna',
                    lastName: 'Nowak',
                    countryCode: 'DE',
                })
            );
        });

        it('should deactivate account and return anonymized SecuredAccount when isEnabled is false', async () => {
            const { req, res } = createMockReqRes({
                params: { userId: 'user123' } as unknown as Record<string, string>,
                body: { isEnabled: false },
            });

            const user = {
                _id: 'user123',
                email: 'user@example.com',
                firstName: 'Jan',
                lastName: 'Kowalski',
                isEnabled: true,
            } as unknown as accountService.Model.IAccount;

            const anonymizedUser = {
                _id: 'user123',
                cookiesAgreement: false,
                confirmed: false,
                email: '',
                firstName: '',
                isEnabled: false,
                lastName: '',
                latestUserAgentData: '',
                rodoAgreement: false,
                verificationCodes: [],
            } as unknown as accountService.Model.IAccount;

            vi.spyOn(accountService.DB.Find, 'byId').mockResolvedValue(user);
            const deactivateSpy = vi.spyOn(accountService.helpers, 'deactivateUserAccount').mockResolvedValue(anonymizedUser);
            const updateSpy = vi.spyOn(accountService.DB, 'update');

            await updateAccount(req, res);

            expect(deactivateSpy).toHaveBeenCalledWith('user123');
            expect(updateSpy).not.toHaveBeenCalled();
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    _id: 'user123',
                    email: '',
                    firstName: '',
                    lastName: '',
                    isEnabled: false,
                })
            );
        });

        it('should ignore unauthorized privilege escalation and internal fields from req.body', async () => {
            const { req, res } = createMockReqRes({
                params: { userId: 'user123' } as unknown as Record<string, string>,
                body: {
                    firstName: 'Anna',
                    role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                    confirmed: true,
                    isEnabled: true,
                    rodoAgreement: false,
                    rodoAgreementAcceptedAt: '2099-01-01T00:00:00.000Z',
                    rodoAgreementLocale: 'en',
                    cookiesAgreement: false,
                    verificationCodes: [{ value: '000000' }],
                    failedLoginAttempts: 0,
                    lastSeenAt: '2099-01-01T00:00:00.000Z',
                },
            });

            const user = {
                _id: 'user123',
                email: 'user@example.com',
                firstName: 'Jan',
                role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                confirmed: true,
                isEnabled: true,
            } as unknown as accountService.Model.IAccount;

            const updateSpy = vi.spyOn(accountService.DB, 'update').mockResolvedValue({ ...user, firstName: 'Anna' });
            vi.spyOn(accountService.DB.Find, 'byId').mockResolvedValue(user);

            await updateAccount(req, res);

            expect(updateSpy).toHaveBeenCalledWith('user123', {
                firstName: 'Anna',
            });
            const updatePayload = updateSpy.mock.calls[0][1] as unknown as Record<string, unknown>;
            expect(updatePayload.role).toBeUndefined();
            expect(updatePayload.confirmed).toBeUndefined();
            expect(updatePayload.isEnabled).toBeUndefined();
            expect(updatePayload.rodoAgreement).toBeUndefined();
            expect(updatePayload.rodoAgreementAcceptedAt).toBeUndefined();
            expect(updatePayload.rodoAgreementLocale).toBeUndefined();
            expect(updatePayload.verificationCodes).toBeUndefined();
        });
    });

    describe('validators (userAuth middleware)', () => {
        it('validateLogin should accept valid, empty, or omitted userInterfaceLanguage without error', () => {
            const next = vi.fn();
            const { req, res } = createMockReqRes({
                body: { email: 'test@example.com', userInterfaceLanguage: 'pl' },
            });
            validateLoginMiddleware(req, res, next);
            expect(next).toHaveBeenCalled();

            const next2 = vi.fn();
            const { req: req2, res: res2 } = createMockReqRes({
                body: { email: 'test@example.com', userInterfaceLanguage: null },
            });
            validateLoginMiddleware(req2, res2, next2);
            expect(next2).toHaveBeenCalled();
        });

        it('validateRegister should accept valid registration with unsupported language and default role to SENIOR', () => {
            const next = vi.fn();
            const { req, res } = createMockReqRes({
                body: {
                    email: 'test@example.com',
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    countryCode: 'PL',
                    userInterfaceLanguage: 'de',
                    legalAcceptance: createValidLegalAcceptance(),
                },
            });
            validateRegisterMiddleware(req, res, next);
            expect(next).toHaveBeenCalled();
            expect(req.body.role).toBe(ConstantsGlobal.Account.ROLES_ENUM.SENIOR);
        });

        it('validateRegister should accept MENTOR role with valid legalAcceptance', () => {
            const next = vi.fn();
            const { req, res } = createMockReqRes({
                body: {
                    email: 'mentor@example.com',
                    firstName: 'Anna',
                    lastName: 'Nowak',
                    countryCode: 'IT',
                    role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                    legalAcceptance: createValidLegalAcceptance({ documentLocale: 'it' }),
                },
            });
            validateRegisterMiddleware(req, res, next);
            expect(next).toHaveBeenCalled();
            expect(req.body.role).toBe(ConstantsGlobal.Account.ROLES_ENUM.MENTOR);
        });

        it('validateRegister should reject registration without legalAcceptance', () => {
            const next = vi.fn();
            const { req, res } = createMockReqRes({
                body: {
                    email: 'test@example.com',
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    countryCode: 'PL',
                },
            });
            expect(() => validateRegisterMiddleware(req, res, next)).toThrowError(ApiError);
            expect(next).not.toHaveBeenCalled();
        });

        it('validateRegister should reject registration when legalAcceptance.accepted is false', () => {
            const next = vi.fn();
            const { req, res } = createMockReqRes({
                body: {
                    email: 'test@example.com',
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    countryCode: 'PL',
                    legalAcceptance: createValidLegalAcceptance({ accepted: false }),
                },
            });
            expect(() => validateRegisterMiddleware(req, res, next)).toThrowError(ApiError);
            expect(next).not.toHaveBeenCalled();
        });

        it('validateRegister should reject extra/unknown fields inside legalAcceptance or missing documentLocale', () => {
            const next = vi.fn();
            const { req, res } = createMockReqRes({
                body: {
                    email: 'test@example.com',
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    countryCode: 'PL',
                    legalAcceptance: { accepted: true, documentLocale: 'pl', termsVersion: '1.0' },
                },
            });
            expect(() => validateRegisterMiddleware(req, res, next)).toThrowError(ApiError);

            const { req: req2, res: res2 } = createMockReqRes({
                body: {
                    email: 'test@example.com',
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    countryCode: 'PL',
                    legalAcceptance: { accepted: true, documentLocale: 'x' },
                },
            });
            expect(() => validateRegisterMiddleware(req2, res2, next)).toThrowError(ApiError);
            expect(next).not.toHaveBeenCalled();
        });

        it('validateRegister should reject registration without firstName, lastName, or non-empty countryCode', () => {
            const next = vi.fn();
            const validBase = {
                email: 'test@example.com',
                firstName: 'Jan',
                lastName: 'Kowalski',
                countryCode: 'PL',
                legalAcceptance: createValidLegalAcceptance(),
            };

            for (const invalidPatch of [
                { firstName: '' },
                { firstName: '   ' },
                { firstName: undefined },
                { lastName: '' },
                { lastName: undefined },
                { countryCode: '' },
                { countryCode: undefined },
            ]) {
                const { req, res } = createMockReqRes({
                    body: { ...validBase, ...invalidPatch },
                });
                expect(() => validateRegisterMiddleware(req, res, next)).toThrowError(ApiError);
            }
            expect(next).not.toHaveBeenCalled();
        });

        it('validateRegister should reject injected security/internal fields like confirmed: true', () => {
            const next = vi.fn();
            const validBase = {
                email: 'test@example.com',
                firstName: 'Jan',
                lastName: 'Kowalski',
                countryCode: 'PL',
                legalAcceptance: createValidLegalAcceptance(),
            };

            for (const forbiddenPatch of [
                { confirmed: true },
                { isEnabled: false },
                { failedLoginAttempts: 0 },
                { verificationCodes: [] },
                { rodoAgreement: true },
                { cookiesAgreement: true },
                { role: 'ADMIN' },
            ]) {
                const { req, res } = createMockReqRes({
                    body: { ...validBase, ...forbiddenPatch },
                });
                expect(() => validateRegisterMiddleware(req, res, next)).toThrowError(ApiError);
            }
            expect(next).not.toHaveBeenCalled();
        });

        it('editAccount should allow whitelisted profile fields and deactivation without injecting countryCode default', () => {
            const next = vi.fn();
            const { req, res } = createMockReqRes({
                body: { firstName: 'Anna', lastName: 'Nowak' },
            });
            editAccountMiddleware(req, res, next);
            expect(next).toHaveBeenCalled();
            expect(req.body).toEqual({ firstName: 'Anna', lastName: 'Nowak' });

            const next2 = vi.fn();
            const { req: req2, res: res2 } = createMockReqRes({
                body: { isEnabled: false },
            });
            editAccountMiddleware(req2, res2, next2);
            expect(next2).toHaveBeenCalled();
        });

        it('editAccount should reject role escalation and forbidden fields with VALIDATION_ERROR', () => {
            const next = vi.fn();
            const forbiddenBodies = [
                { role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR },
                { confirmed: true },
                { rodoAgreement: true },
                { rodoAgreementAcceptedAt: '2026-12-10T12:00:00.000Z' },
                { rodoAgreementLocale: 'pl' },
                { cookiesAgreement: true },
                { verificationCodes: [] },
                { failedLoginAttempts: 0 },
                { lastSeenAt: '2026-12-10T12:00:00.000Z' },
                { isEnabled: true },
            ];

            for (const body of forbiddenBodies) {
                const { req, res } = createMockReqRes({ body });
                expect(() => editAccountMiddleware(req, res, next)).toThrowError(ApiError);
            }
            expect(next).not.toHaveBeenCalled();
        });
    });

    describe('exportUserData', () => {
        it('should throw INCORRECT_TOKEN_PAYLOAD when req.params.userId is missing', async () => {
            const { req, res } = createMockReqRes({ params: {} });

            await expect(exportUserData(req, res)).rejects.toMatchObject({
                name: 'INCORRECT_TOKEN_PAYLOAD',
                httpCode: 400,
            });
        });

        it('should export data strictly for authenticated req.params.userId and return 200', async () => {
            const { req, res } = createMockReqRes({
                params: { userId: 'user123' } as unknown as Record<string, string>,
                query: { userId: 'other-user-999' } as unknown as Record<string, string>,
                body: { userId: 'other-user-999' },
            });

            const mockExport: accountService.Model.UserDataExport = {
                exportedAt: '2026-12-11T22:00:00.000Z',
                account: {
                    _id: 'user123',
                    cookiesAgreement: true,
                    countryCode: 'PL',
                    email: 'user@example.com',
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                    rodoAgreement: true,
                    userInterfaceLanguage: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.pl,
                },
                assessments: [],
            };

            const exportSpy = vi
                .spyOn(accountService.helpers, 'exportUserData')
                .mockResolvedValue(mockExport);

            await exportUserData(req, res);

            expect(exportSpy).toHaveBeenCalledWith('user123');
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(mockExport);
        });
    });

    describe('setupUserAuth router', () => {
        it('should register auth and privacy export routes on router', () => {
            const router = {
                get: vi.fn(),
                post: vi.fn(),
                patch: vi.fn(),
            } as unknown as Router;

            setupUserAuth(router);

            expect(router.post).toHaveBeenCalledTimes(4);
            expect(router.patch).toHaveBeenCalledTimes(1);
            expect(router.get).toHaveBeenCalledTimes(2);
            expect(router.get).toHaveBeenCalledWith(
                appRoute.getMap().user.auth.privacyExport,
                security.validateAuthenticatedRequest,
                exportUserData
            );
        });
    });
});
