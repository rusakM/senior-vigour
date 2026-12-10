import { constantsUrls } from './constants';
import { getCurrentLocale } from '../translations/utils';
import {
    LegalDocumentTypeEnum,
    type LegalDocumentType,
} from '../types/rodo.contract';

interface LegalDocumentMeta {
    folder: string;
    filePrefix: string;
    titleKey: string;
    defaultTitle: string;
}

export interface LegalDocumentInfo {
    type: LegalDocumentType;
    locale: string;
    fileName: string;
    fileUrl: string;
    englishFileName: string;
    englishFileUrl: string;
    titleKey: string;
    defaultTitle: string;
}

export const LEGAL_DOCUMENT_META: Record<LegalDocumentType, LegalDocumentMeta> = {
    [LegalDocumentTypeEnum.PRIVACY_POLICY]: {
        folder: 'privacy-policy',
        filePrefix: 'SeniorVigour_Privacy_Policy',
        titleKey: 'legalModal.titles.privacyPolicy',
        defaultTitle: 'Privacy Policy',
    },
    [LegalDocumentTypeEnum.TERMS_OF_USE]: {
        folder: 'terms-of-use',
        filePrefix: 'SeniorVigour_Terms_of_Use',
        titleKey: 'legalModal.titles.termsOfUse',
        defaultTitle: 'Terms of Use',
    },
};

export const normalizeLegalLocale = (locale?: string): string => {
    const raw = (locale || getCurrentLocale() || 'en').trim().toLowerCase();
    return raw.split(/[-_]/)[0] || 'en';
};

export const getLegalDocumentInfo = (
    type: LegalDocumentType,
    locale?: string,
): LegalDocumentInfo => {
    const meta = LEGAL_DOCUMENT_META[type];
    const lang = normalizeLegalLocale(locale);
    const fileName = `${meta.filePrefix}_${lang}.pdf`;
    const fileUrl = `${constantsUrls.Legal.cdnLegal}/${meta.folder}/${fileName}`;
    const englishFileName = `${meta.filePrefix}_en.pdf`;
    const englishFileUrl = `${constantsUrls.Legal.cdnLegal}/${meta.folder}/${englishFileName}`;

    return {
        type,
        locale: lang,
        fileName,
        fileUrl,
        englishFileName,
        englishFileUrl,
        titleKey: meta.titleKey,
        defaultTitle: meta.defaultTitle,
    };
};

export const downloadLegalDocument = (fileUrl: string, fileName: string): void => {
    const link = document.createElement('a');
    link.href = fileUrl;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};
