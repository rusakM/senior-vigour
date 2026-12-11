import type { FC, MouseEvent } from 'react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslate } from '@tolgee/react';

import {
    downloadLegalDocument,
    getLegalDocumentInfo,
    normalizeLegalLocale,
} from '../../helpers/legalDocuments.functions';
import { useCurrentLanguage } from '../../translations/useCurrentLanguage';
import {
    LegalDocumentTypeEnum,
    type LegalDocumentType,
} from '../../types/rodo.contract';

import styles from './legal-document-actions.module.scss';

const LegalDocumentModal = lazy(
    () => import('../legal-document-modal/legal-document-modal'),
);

export interface LegalDocumentActionsProps {
    onFallbackObservedChange?: (observed: boolean) => void;
    fallbackNoticeKey?: string;
    fallbackNoticeDefault?: string;
    className?: string;
}

const DEFAULT_FALLBACK_NOTICE_KEY = 'consents.selfAssessment.fallbackNotice';
const DEFAULT_FALLBACK_NOTICE_TEXT =
    'The full document was opened in English because a translation in your selected language is unavailable. Proceed only if you understand its content.';

/**
 * Shared legal document preview/download links with lazy PDF modal and EN fallback notice.
 */
const LegalDocumentActions: FC<LegalDocumentActionsProps> = ({
    onFallbackObservedChange,
    fallbackNoticeKey = DEFAULT_FALLBACK_NOTICE_KEY,
    fallbackNoticeDefault = DEFAULT_FALLBACK_NOTICE_TEXT,
    className,
}) => {
    const { t } = useTranslate();
    const currentLanguage = useCurrentLanguage();
    const normalizedLanguage = normalizeLegalLocale(currentLanguage);

    const [activeModalDocType, setActiveModalDocType] =
        useState<LegalDocumentType | null>(null);
    const [fallbackLocale, setFallbackLocale] = useState<string | null>(null);

    const privacyInfo = getLegalDocumentInfo(
        LegalDocumentTypeEnum.PRIVACY_POLICY,
        currentLanguage,
    );
    const termsInfo = getLegalDocumentInfo(
        LegalDocumentTypeEnum.TERMS_OF_USE,
        currentLanguage,
    );

    const fallbackObserved =
        fallbackLocale !== null &&
        fallbackLocale === normalizedLanguage &&
        normalizedLanguage !== 'en';

    useEffect(() => {
        onFallbackObservedChange?.(fallbackObserved);
    }, [fallbackObserved, onFallbackObservedChange]);

    const handleLegalLinkClick = (
        e: MouseEvent<HTMLAnchorElement>,
        docType: LegalDocumentType,
    ) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
            e.preventDefault();
            setActiveModalDocType(docType);
        }
    };

    const handleDownloadDocument = (docType: LegalDocumentType) => {
        const docInfo =
            docType === LegalDocumentTypeEnum.PRIVACY_POLICY ? privacyInfo : termsInfo;
        const targetUrl = fallbackObserved ? docInfo.englishFileUrl : docInfo.fileUrl;
        const targetFileName = fallbackObserved
            ? docInfo.englishFileName
            : docInfo.fileName;
        downloadLegalDocument(targetUrl, targetFileName);
    };

    const handleModalFallbackUsed = (
        _docType: LegalDocumentType,
        used: boolean,
    ) => {
        if (used && normalizedLanguage !== 'en') {
            setFallbackLocale(normalizedLanguage);
        }
    };

    const documentItems = [
        {
            docType: LegalDocumentTypeEnum.PRIVACY_POLICY,
            info: privacyInfo,
            previewTestId: 'rodo-preview-privacy-policy',
            downloadTestId: 'rodo-download-privacy-policy',
            previewKey: 'consents.selfAssessment.previewPrivacyPolicy',
            previewDefault: 'Read Privacy Policy',
            downloadKey: 'consents.selfAssessment.downloadPrivacyPolicy',
            downloadDefault: 'Download Privacy Policy (PDF)',
        },
        {
            docType: LegalDocumentTypeEnum.TERMS_OF_USE,
            info: termsInfo,
            previewTestId: 'rodo-preview-terms',
            downloadTestId: 'rodo-download-terms',
            previewKey: 'consents.selfAssessment.previewTerms',
            previewDefault: 'Read Terms of Use',
            downloadKey: 'consents.selfAssessment.downloadTerms',
            downloadDefault: 'Download Terms of Use (PDF)',
        },
    ];

    return (
        <div className={className ? `${styles.wrapper} ${className}` : styles.wrapper}>
            {fallbackObserved && (
                <div
                    className={styles.fallbackWarning}
                    role="status"
                    data-testid="rodo-fallback-warning"
                >
                    {t(fallbackNoticeKey, fallbackNoticeDefault)}
                </div>
            )}

            <div className={styles.legalActionsGrid}>
                {documentItems.map((item) => (
                    <div key={item.docType} className={styles.legalActionGroup}>
                        <a
                            href={
                                fallbackObserved
                                    ? item.info.englishFileUrl
                                    : item.info.fileUrl
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.legalLink}
                            data-a11y-link="true"
                            data-testid={item.previewTestId}
                            onClick={(e) => handleLegalLinkClick(e, item.docType)}
                        >
                            {t(item.previewKey, item.previewDefault)}
                        </a>
                        <button
                            type="button"
                            className={styles.downloadDocButton}
                            data-testid={item.downloadTestId}
                            onClick={() => handleDownloadDocument(item.docType)}
                        >
                            {t(item.downloadKey, item.downloadDefault)}
                        </button>
                    </div>
                ))}
            </div>

            {activeModalDocType !== null && (
                <Suspense fallback={null}>
                    <LegalDocumentModal
                        isOpen={true}
                        documentType={activeModalDocType}
                        locale={currentLanguage}
                        onFallbackUsed={handleModalFallbackUsed}
                        onClose={() => setActiveModalDocType(null)}
                    />
                </Suspense>
            )}
        </div>
    );
};

export default LegalDocumentActions;
