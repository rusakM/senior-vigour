export const LegalDocumentTypeEnum = {
    PRIVACY_POLICY: 'PRIVACY_POLICY',
    TERMS_OF_USE: 'TERMS_OF_USE',
} as const;

export type LegalDocumentType =
    (typeof LegalDocumentTypeEnum)[keyof typeof LegalDocumentTypeEnum];

export interface RegisterLegalAcceptancePayload {
    accepted: boolean;
    termsVersion: string;
    privacyPolicyVersion: string;
    documentLocale: string;
    fallbackToEnglishUsed: boolean;
}

export const ConsentMethodEnum = {
    SENIOR_SELF_CHECKBOX: 'SENIOR_SELF_CHECKBOX',
    EDUCATOR_ORAL_CONFIRMATION: 'EDUCATOR_ORAL_CONFIRMATION',
    EDUCATOR_PAPER_STATEMENT: 'EDUCATOR_PAPER_STATEMENT',
} as const;

export type ConsentMethod =
    (typeof ConsentMethodEnum)[keyof typeof ConsentMethodEnum];

export const ConsentStatusEnum = {
    GRANTED: 'GRANTED',
    WITHDRAWN: 'WITHDRAWN',
} as const;

export type ConsentStatus =
    (typeof ConsentStatusEnum)[keyof typeof ConsentStatusEnum];

export interface SurveyConsentSubmissionPayload {
    accepted: boolean;
    method: ConsentMethod;
    consentTextVersion: string;
    noticeTextVersion: string;
    language: string;
    fallbackUsed: boolean;
    paperDocumentReference?: string;
}

export interface ConsentSummaryItem {
    id: string;
    pollId: string;
    surveyDate: string;
    grantedAt: string;
    withdrawnAt?: string;
    status: ConsentStatus;
    method: ConsentMethod;
    language: string;
    consentTextVersion: string;
    paperDocumentReference?: string;
    subjectDisplayName?: string;
    withdrawalChannel?: 'SELF_UI' | 'EDUCATOR_UI' | 'ADMIN_EMAIL';
}
