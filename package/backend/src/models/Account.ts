import Joi from 'joi';
import { Schema, Document, model } from 'mongoose';

import { Helper } from '../shared/defs';
import {
    ConsentMethod,
    ConsentStatus,
    ConsentSummaryItem,
    RegisterLegalAcceptancePayload,
} from '../shared/rodo.contract';
import { ICategoryScore } from './PlayerPoll';
import { SchemasGlobal } from './';
import { ConstantsCountries, ConstantsCourse, ConstantsGlobal } from '../core/constants';

interface IVerificationCodes {
    createdAt?: string;
    value?: string;
}

export interface IAccountBasic {
    cookiesAgreement?: boolean;
    confirmed?: boolean;
    countryCode?: string;
    email?: string;
    failedLoginAttempts?: number;
    firstName?: string;
    inactivityNotifiedAt?: string;
    isEnabled?: boolean;
    lastName?: string;
    lastSeenAt?: string;
    latestFailedLoginAt?: string;
    latestUserAgentData?: string;
    role?: ConstantsGlobal.Account.ROLES_ENUM;
    rodoAgreement?: boolean;
    rodoAgreementAcceptedAt?: string;
    rodoAgreementLocale?: string;
    userInterfaceLanguage?: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES;
    verificationCodes?: IVerificationCodes[];
}
export interface IAccount extends IAccountBasic, SchemasGlobal.Schemas.IDocument {}
export interface IDBAccount extends IAccountBasic, Document {}
export type TBasicAccount = Pick<IAccount, '_id' | 'email' | 'firstName' | 'lastName' | 'role'>;

export interface SecuredAccount {
    cookiesAgreement: IAccount['cookiesAgreement'];
    confirmed?: IAccount['confirmed'];
    countryCode: IAccount['countryCode'];
    email: IAccount['email'];
    _id: IAccount['_id'];
    firstName: IAccount['firstName'];
    isEnabled?: IAccount['isEnabled'];
    lastName: IAccount['lastName'];
    role: IAccount['role'];
    rodoAgreement: IAccount['rodoAgreement'];
    rodoAgreementAcceptedAt?: IAccount['rodoAgreementAcceptedAt'];
    rodoAgreementLocale?: IAccount['rodoAgreementLocale'];
    userInterfaceLanguage: IAccount['userInterfaceLanguage'];
}

export interface RegisterAccountInput {
    email: string;
    firstName: string;
    lastName: string;
    countryCode: string;
    role?: ConstantsGlobal.Account.ROLES_ENUM;
    userInterfaceLanguage?: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES;
    legalAcceptance?: RegisterLegalAcceptancePayload;
}

export interface LoginAccountInput {
    email: string;
    userInterfaceLanguage?: string | null;
}

export interface ConfirmAccountInput {
    email: string;
    verificationCode: string;
}

export interface UpdateAccountInput {
    firstName?: string;
    lastName?: string;
    countryCode?: string;
    userInterfaceLanguage?: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES;
    email?: string;
    isEnabled?: boolean;
}

export interface VerificationRequiredResponse {
    message: string;
    verificationCode?: string;
}

export interface UserDataExportAssessment {
    _id?: string;
    createdAt?: Date | string;
    updatedAt?: Date | string;
    firstName: string;
    lastName: string;
    status: ConstantsCourse.Game.STATUS_ENUM;
    score?: number;
    categoryScores?: ICategoryScore[];
    consentStatus?: ConsentStatus;
    consentGrantedAt?: string;
    consentWithdrawnAt?: string;
    consentMethod?: ConsentMethod;
    consentLanguage?: string;
    paperDocumentReference?: string;
    withdrawalChannel?: ConsentSummaryItem['withdrawalChannel'];
}

export interface UserDataExport {
    exportedAt: string;
    account: SecuredAccount;
    assessments: UserDataExportAssessment[];
}

export const accountValidators = {
    cookiesAgreement: Joi.boolean().default(false).optional(),
    confirmed: Joi.boolean(),
    countryCode: Joi.string()
        .equal(...Object.values(ConstantsCountries._Enum))
        .default(ConstantsCountries._Enum.PL)
        .allow('')
        .optional(),
    email: Joi.string().email().allow('').optional(),
    firstName: Joi.string().allow('').optional(),
    isEnabled: Joi.boolean().optional(),
    lastName: Joi.string().allow('').optional(),
    lastSeenAt: Joi.string().optional(),
    rodoAgreement: Joi.boolean().default(false).optional(),
    role: Joi.string()
        .equal(...Object.values(ConstantsGlobal.Account.ROLES_ENUM))
        .default(ConstantsGlobal.Account.ROLES_ENUM.SENIOR)
        .optional(),
    userInterfaceLanguage: Joi.string()
        .equal(...Object.values(ConstantsGlobal.App.USER_INTERFACE_LANGUAGES))
        .allow('', null)
        .optional(),
};

const AccountSchema = new Schema<IDBAccount>(
    {
        cookiesAgreement: {
            type: Boolean,
            default: false,
            validate: (val) => SchemasGlobal.Validators.schemaValidator(accountValidators.cookiesAgreement, val),
        },
        confirmed: {
            type: Boolean,
            default: false,
        },
        countryCode: {
            type: String,
            validate: (val) => SchemasGlobal.Validators.schemaValidator(accountValidators.countryCode, val),
            default: ConstantsCountries._Enum.PL,
        },
        email: {
            type: String,
            validate: (val) => SchemasGlobal.Validators.schemaValidator(accountValidators.email, val),
        },
        failedLoginAttempts: {
            type: Number,
        },
        firstName: {
            type: String,
            validate: (val) => SchemasGlobal.Validators.schemaValidator(accountValidators.firstName, val),
        },
        inactivityNotifiedAt: {
            type: String,
        },
        isEnabled: {
            type: Boolean,
            default: true,
        },
        lastName: {
            type: String,
            validate: (val) => SchemasGlobal.Validators.schemaValidator(accountValidators.lastName, val),
        },
        lastSeenAt: {
            type: String,
            validate: (val) => SchemasGlobal.Validators.schemaValidator(accountValidators.lastSeenAt, val),
        },
        latestFailedLoginAt: {
            type: String,
        },
        latestUserAgentData: {
            type: String,
        },
        rodoAgreement: {
            type: Boolean,
            default: false,
            validate: (val) => SchemasGlobal.Validators.schemaValidator(accountValidators.rodoAgreement, val),
        },
        rodoAgreementAcceptedAt: {
            type: String,
        },
        rodoAgreementLocale: {
            type: String,
        },
        role: {
            type: String,
            enum: Object.values(ConstantsGlobal.Account.ROLES_ENUM),
            validate: (val) => SchemasGlobal.Validators.schemaValidator(accountValidators.role, val),
        },
        userInterfaceLanguage: {
            type: String,
            enum: Object.values(ConstantsGlobal.App.USER_INTERFACE_LANGUAGES),
            validate: (val) => SchemasGlobal.Validators.schemaValidator(accountValidators.userInterfaceLanguage, val),
            default: ConstantsGlobal.App.USER_INTERFACE_LANGUAGES.en,
        },
        verificationCodes: {
            type: [
                new Schema<IVerificationCodes>({
                    createdAt: {
                        type: String,
                    },
                    value: {
                        type: String,
                    },
                }),
            ],
        },
    },
    SchemasGlobal.Options.dbSchema
);

AccountSchema.index({ email: 1 });

export type TIndexes = 'email';

export const Account = model<IDBAccount>(Helper.prepareTableName('account'), AccountSchema);
