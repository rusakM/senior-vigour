import { addMinutes, isAfter, isBefore } from 'date-fns';
import * as model from '../models/Account';
export import Model = model;
import { dbConnector } from '../core';
import { ConstantsGlobal } from '../core/constants';
import * as errorsAdapter from '../core/errorAdapter';
import { Helper } from '../shared/defs';
import { playerPollService } from '.';

class dbConnectorAccount extends dbConnector<Model.IDBAccount, Model.IAccount, Model.TIndexes> {
    constructor() {
        super(Model.Account);
    }

    findByEmail = async (email: Model.IAccount['email']): Promise<Model.IAccount> => {
        try {
            if (!email) throw new Error('Email is required.');
            const results = await this.Model.find({ email }).limit(1).lean().exec();

            return results?.length ? (results[0] as unknown as Model.IAccount) : null;
        } catch (error) {
            console.error(`${this.errorMsg}:`, error);
            return null;
        }
    };

    Helpers = {};
}

export const DB = new dbConnectorAccount();

export namespace helpers {
    export async function refreshLastSeenAt(userId: Model.IAccount['_id']): Promise<void> {
        const lastSeenAt = new Date().toISOString();
        const user = await DB.Find.byId(userId);
        if (!user) return;
        await DB.update(userId, { lastSeenAt });
    }

    export function generateVerificationCode(): string {
        return String(Helper.generateHumanReadableCode()).substring(0, 6);
    }

    export function secureOutput(user: Model.IAccount): Model.SecuredAccount {
        const securedAccount: Model.SecuredAccount = {
            _id: user._id,
            cookiesAgreement: user.cookiesAgreement,
            confirmed: user.confirmed,
            countryCode: user.countryCode,
            email: user.email,
            firstName: user.firstName,
            isEnabled: user.isEnabled,
            lastName: user.lastName,
            rodoAgreement: user.rodoAgreement,
            ...(user.rodoAgreementAcceptedAt !== undefined && {
                rodoAgreementAcceptedAt: user.rodoAgreementAcceptedAt,
            }),
            ...(user.rodoAgreementLocale !== undefined && {
                rodoAgreementLocale: user.rodoAgreementLocale,
            }),
            role: user.role,
            userInterfaceLanguage: user.userInterfaceLanguage,
        };

        return securedAccount;
    }

    /**
     * Generates a new OTP code, prepends it to verificationCodes up to the configured limit, and persists it.
     */
    export async function issueVerificationCode(
        user: Model.IAccount
    ): Promise<{ user: Model.IAccount; verificationCode: string }> {
        const verificationCode = helpers.generateVerificationCode();
        const verificationCodes = [
            { createdAt: new Date().toISOString(), value: verificationCode },
            ...(user?.verificationCodes || []),
        ].slice(0, ConstantsGlobal.App.VERIFICATION_CODES_ARRAY_LENGTH);

        const updatedUser = await DB.update(user._id, { verificationCodes });
        return { user: updatedUser ?? user, verificationCode };
    }

    /**
     * Registers a new Senior/Mentor account with RODO acceptance metadata, or issues a login OTP for an existing account.
     */
    export async function registerAccount(
        input: Model.RegisterAccountInput,
        userAgent?: string
    ): Promise<{ user: Model.IAccount; isNewUser: boolean; verificationCode: string }> {
        const normalizedEmail = input.email?.trim().toLowerCase();
        const existingUser = await DB.findByEmail(normalizedEmail);

        if (existingUser) {
            const { user, verificationCode } = await helpers.issueVerificationCode(existingUser);
            return { user, isNewUser: false, verificationCode };
        }

        if (!input.legalAcceptance?.accepted) {
            throw errorsAdapter.Core.createError(errorsAdapter.Core.ErrorsEnum.VALIDATION_ERROR, {
                entity: 'Register credentials',
                details: 'Legal acceptance is required.',
            });
        }

        const nowIso = new Date().toISOString();
        const verificationCode = helpers.generateVerificationCode();
        const role =
            input.role === ConstantsGlobal.Account.ROLES_ENUM.MENTOR
                ? ConstantsGlobal.Account.ROLES_ENUM.MENTOR
                : ConstantsGlobal.Account.ROLES_ENUM.SENIOR;

        const newUser: Model.IAccount = {
            firstName: input.firstName,
            lastName: input.lastName,
            email: normalizedEmail,
            countryCode: input.countryCode,
            role,
            ...(input.userInterfaceLanguage !== undefined && {
                userInterfaceLanguage: input.userInterfaceLanguage,
            }),
            confirmed: false,
            isEnabled: true,
            rodoAgreement: true,
            rodoAgreementAcceptedAt: nowIso,
            rodoAgreementLocale: input.legalAcceptance.documentLocale,
            lastSeenAt: nowIso,
            latestUserAgentData: userAgent,
            verificationCodes: [{ createdAt: nowIso, value: verificationCode }],
        };

        const createdUser = await DB.create(newUser);
        if (!createdUser) {
            throw errorsAdapter.Core.createError(errorsAdapter.Core.ErrorsEnum.UNEXPECTED_ERROR, {
                entity: 'Account',
            });
        }

        return { user: createdUser, isNewUser: true, verificationCode };
    }

    /**
     * Updates whitelisted profile fields or deactivates the account when isEnabled is false.
     */
    export async function updateUserProfile(
        user: Model.IAccount,
        input: Model.UpdateAccountInput
    ): Promise<Model.IAccount | null> {
        if (input?.email && user.email !== input.email) {
            throw errorsAdapter.Global.createError(errorsAdapter.Global.ErrorsEnum.USER_WITH_EMAIL_NOT_FOUND, {
                email: input.email,
            });
        }

        if (input?.isEnabled === false) {
            return await helpers.deactivateUserAccount(user._id);
        }

        const userUpdate: Model.IAccount = {
            ...(input.firstName !== undefined && { firstName: input.firstName }),
            ...(input.lastName !== undefined && { lastName: input.lastName }),
            ...(input.countryCode !== undefined && { countryCode: input.countryCode }),
            ...(input.userInterfaceLanguage !== undefined && {
                userInterfaceLanguage: input.userInterfaceLanguage,
            }),
            ...(input.email && input.email === user.email && { email: input.email }),
        };

        return await DB.update(user._id, userUpdate);
    }

    export async function validateVerificationCode(user: Model.IAccount, code: string, userAgentData?: string): Promise<void> {
        // if (Helper.isTestModeEnabled()) {
        //     if (userAgentData) await DB.update(user._id, { latestUserAgentData: userAgentData });
        //     return;
        // }

        const now = new Date();

        if (!user.latestFailedLoginAt || isAfter(now, addMinutes(new Date(user.latestFailedLoginAt), ConstantsGlobal.App.ACCOUNT_BLOCK_DURATION_MINUTES))) user.failedLoginAttempts = 0;

        if (user.failedLoginAttempts >= ConstantsGlobal.App.FAILED_LOGIN_ATTEMPTS_LIMIT) {
            const failedLoginAttempts = user.failedLoginAttempts + 1;
            const accountBlockedUntil = addMinutes(now, ConstantsGlobal.App.ACCOUNT_BLOCK_DURATION_MINUTES).toISOString();
            await DB.update(user._id, { failedLoginAttempts, latestFailedLoginAt: now.toISOString(), ...(userAgentData && { latestUserAgentData: userAgentData }) });
            throw errorsAdapter.Global.createError(errorsAdapter.Global.ErrorsEnum.ACCOUNT_TEMPORARILY_BLOCKED, { failedLoginAttempts, accountBlockedUntil });
        }

        const matchingCode = user?.verificationCodes?.find((c) => c.value === code);
        if (matchingCode && isBefore(now, addMinutes(new Date(matchingCode.createdAt), ConstantsGlobal.App.VERIFICATION_CODE_EXPIRED_MINUTES))) {
            await DB.update(user._id, { verificationCodes: [], failedLoginAttempts: 0, latestFailedLoginAt: null, ...(userAgentData && { latestUserAgentData: userAgentData }) });
            return;
        }

        await DB.update(user._id, { failedLoginAttempts: (user.failedLoginAttempts ?? 0) + 1, latestFailedLoginAt: now.toISOString(), ...(userAgentData && { latestUserAgentData: userAgentData }) });

        throw errorsAdapter.Global.createError(matchingCode ? errorsAdapter.Global.ErrorsEnum.VERIFICATION_CODE_EXPIRED : errorsAdapter.Global.ErrorsEnum.INCORRECT_VERIFICATION_CODE);
    }

    /**
     * Cascade-deletes all PlayerPolls owned/mentored by the user and hard-deletes the Account document.
     */
    export async function deactivateUserAccount(userId: string): Promise<Model.IAccount | null> {
        await playerPollService.DB.deleteMany({
            $or: [{ playerId: userId }, { mentorId: userId }],
        });
        await DB.delete(userId);

        return {
            _id: userId,
            cookiesAgreement: false,
            confirmed: false,
            countryCode: '',
            email: '',
            firstName: '',
            isEnabled: false,
            lastName: '',
            rodoAgreement: false,
        };
    }

    /**
     * Exports sanitized account and assessment/consent data belonging to the authenticated user.
     */
    export async function exportUserData(userId: string): Promise<Model.UserDataExport> {
        const user = await DB.Find.byId(userId);
        if (!user) {
            throw errorsAdapter.Global.createError(
                errorsAdapter.Global.ErrorsEnum.USER_NOT_FOUND,
                { userId }
            );
        }

        const polls =
            (await playerPollService.DB.Find.byQuery({
                $or: [{ playerId: userId }, { mentorId: userId }],
            })) ?? [];

        const assessments: Model.UserDataExportAssessment[] = polls.map((poll) => ({
            ...(poll._id !== undefined && { _id: poll._id }),
            ...(poll.createdAt !== undefined && { createdAt: poll.createdAt }),
            ...(poll.updatedAt !== undefined && { updatedAt: poll.updatedAt }),
            firstName: poll.firstName,
            lastName: poll.lastName,
            status: poll.status,
            ...(poll.score !== undefined && { score: poll.score }),
            ...(poll.categoryScores !== undefined && { categoryScores: poll.categoryScores }),
            ...(poll.consentStatus !== undefined && { consentStatus: poll.consentStatus }),
            ...(poll.consentGrantedAt !== undefined && { consentGrantedAt: poll.consentGrantedAt }),
            ...(poll.consentWithdrawnAt !== undefined && {
                consentWithdrawnAt: poll.consentWithdrawnAt,
            }),
            ...(poll.consentMethod !== undefined && { consentMethod: poll.consentMethod }),
            ...(poll.consentLanguage !== undefined && { consentLanguage: poll.consentLanguage }),
            ...(poll.paperDocumentReference !== undefined && {
                paperDocumentReference: poll.paperDocumentReference,
            }),
            ...(poll.withdrawalChannel !== undefined && {
                withdrawalChannel: poll.withdrawalChannel,
            }),
        }));

        return {
            exportedAt: new Date().toISOString(),
            account: helpers.secureOutput(user),
            assessments,
        };
    }
}
