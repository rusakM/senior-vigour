import type { FC, MouseEvent, SubmitEvent } from 'react';
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslate } from '@tolgee/react';

import Header from '../../../../components/header/header';
import BackgroundShapes from '../../../../components/background-shapes/background-shapes';
import PrimaryButton from '../../../../components/primary-button/primary-button';
import TextInput from '../../../../components/text-input/text-input';
import Checkbox from '../../../../components/checkbox/checkbox';
import { useAccessibility } from '../../../../context/accessibility-context';
import {
    getLegalDocumentInfo,
    normalizeLegalLocale,
} from '../../../../helpers/legalDocuments.functions';
import { useCurrentLanguage } from '../../../../translations/useCurrentLanguage';
import {
    ConsentMethodEnum,
    GDPR_CONTACT_EMAIL,
    LegalDocumentTypeEnum,
    type ConsentMethod,
    type SurveyConsentSubmissionPayload,
} from '../../../../types/rodo.contract';
import type { ISeniorDetails } from '../../../../types/poll';

import styles from './senior-details-form.module.scss';

const LegalDocumentModal = lazy(
    () => import('../../../../components/legal-document-modal/legal-document-modal'),
);

export type { ISeniorDetails };

export interface SeniorDetailsFormProps {
    initialFirstName?: string;
    initialLastName?: string;
    isStarting?: boolean;
    errorMessage?: string | null;
    sessionKey?: string | null;
    onSubmit: (details: ISeniorDetails) => void;
    onBack: () => void;
}

interface EducatorDataNoticeModalProps {
    isOpen: boolean;
    onClose: () => void;
    onPrint: () => void;
}

const EducatorDataNoticeModal: FC<EducatorDataNoticeModalProps> = ({
    isOpen,
    onClose,
    onPrint,
}) => {
    const { t } = useTranslate();
    const { isPanelOpen: isA11yPanelOpen } = useAccessibility();
    const titleId = useId();
    const modalRef = useRef<HTMLDivElement | null>(null);
    const previousActiveElementRef = useRef<HTMLElement | null>(null);

    useEffect(() => {
        if (!isOpen) return;

        previousActiveElementRef.current =
            document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
        modalRef.current?.focus();

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        return () => {
            document.body.style.overflow = previousOverflow;
            const prev = previousActiveElementRef.current;
            previousActiveElementRef.current = null;
            if (prev && prev.isConnected) {
                prev.focus();
            }
        };
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (isA11yPanelOpen) return;
            if (e.key === 'Tab') {
                const modal = modalRef.current;
                if (!modal) return;
                const focusable = Array.from(
                    modal.querySelectorAll<HTMLElement>(
                        'button:not(:disabled):not([tabindex="-1"]), [href], [tabindex]:not([tabindex="-1"])',
                    ),
                );
                if (focusable.length === 0) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                const active = document.activeElement;
                const isInsideOrModal = active === modal || !modal.contains(active);

                if (e.shiftKey) {
                    if (active === first || isInsideOrModal) {
                        e.preventDefault();
                        last.focus();
                    }
                } else if (active === last || isInsideOrModal) {
                    e.preventDefault();
                    first.focus();
                }
                return;
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, isA11yPanelOpen, onClose]);

    if (!isOpen) {
        return null;
    }

    const modalMarkup = (
        <div
            className={styles.noticeModalOverlay}
            data-testid="educator-data-notice-modal-overlay"
            onClick={(e) => {
                if (e.target === e.currentTarget) {
                    onClose();
                }
            }}
        >
            <div
                ref={modalRef}
                className={styles.noticeModalCard}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                data-testid="educator-data-notice-modal"
            >
                <div className={styles.noticeModalHeader}>
                    <h2 id={titleId} className={styles.noticeModalTitle}>
                        {t('consents.educator.noticeModalTitle', 'Data processing notice')}
                    </h2>
                    <button
                        type="button"
                        className={styles.noticeModalCloseIcon}
                        onClick={onClose}
                        aria-label={t('buttons.close', 'Close')}
                    >
                        ×
                    </button>
                </div>

                <ul className={styles.noticeModalList}>
                    <li className={styles.noticeModalItem}>
                        {t(
                            'consents.educator.noticeModalController',
                            'Data controller: Stowarzyszenie EuroLider.',
                        )}
                    </li>
                    <li className={styles.noticeModalItem}>
                        {t(
                            'consents.educator.noticeModalPurpose',
                            'Purpose of processing: conducting the diagnostic self-assessment across 6 well-being categories and matching educational materials.',
                        )}
                    </li>
                    <li className={styles.noticeModalItem}>
                        {t(
                            'consents.educator.noticeModalScope',
                            'Scope of data: participant first name, last name, assessment date and time, responses, and 6 category scores, which may include special category data concerning physical and mental health.',
                        )}
                    </li>
                    <li className={styles.noticeModalItem}>
                        {t(
                            'consents.educator.noticeModalRetention',
                            'Access & retention: records are saved on the educator’s account and stored in accordance with Section 8 of the Privacy Policy for the period of active use of the service, no longer than 5 years from the self-assessment date, or shorter upon withdrawal of consent or account closure.',
                        )}
                    </li>
                    <li className={styles.noticeModalItem}>
                        {t(
                            'consents.educator.noticeModalWithdrawal',
                            'Voluntariness & withdrawal: participation is completely voluntary and refusal has no consequences. Consent may be withdrawn at any time through the educator or by contacting',
                        )}{' '}
                        <strong>{GDPR_CONTACT_EMAIL}</strong>.
                    </li>
                </ul>

                <div className={styles.noticeModalFooter}>
                    <button
                        type="button"
                        className={styles.noticePrintButton}
                        onClick={onPrint}
                        data-testid="educator-print-notice-button"
                    >
                        {t('legalModal.print', 'Print')}
                    </button>
                    <PrimaryButton
                        htmlType="button"
                        color="violet"
                        rounded
                        additionalClasses={styles.noticeCloseButton}
                        onClick={onClose}
                        data-testid="educator-notice-modal-close"
                    >
                        {t('buttons.close', 'Close')}
                    </PrimaryButton>
                </div>
            </div>
        </div>
    );

    return typeof document !== 'undefined'
        ? createPortal(modalMarkup, document.body)
        : modalMarkup;
};

const SeniorDetailsFormBody: FC<SeniorDetailsFormProps> = ({
    initialFirstName = '',
    initialLastName = '',
    isStarting = false,
    errorMessage = null,
    onSubmit,
    onBack,
}) => {
    const { t } = useTranslate();
    const currentLanguage = useCurrentLanguage();
    const normalizedLanguage = normalizeLegalLocale(currentLanguage);
    const formTitleId = useId();
    const methodGroupLabelId = useId();

    const [firstName, setFirstName] = useState(initialFirstName);
    const [lastName, setLastName] = useState(initialLastName);
    const [infoConfirmed, setInfoConfirmed] = useState(false);
    const [explicitConfirmed, setExplicitConfirmed] = useState(false);
    const [consentMethod, setConsentMethod] = useState<ConsentMethod | null>(null);
    const [paperDocumentReference, setPaperDocumentReference] = useState('');

    const [nameError, setNameError] = useState<string | null>(null);
    const [attestationError, setAttestationError] = useState<string | null>(null);
    const [methodError, setMethodError] = useState<string | null>(null);

    const [isNoticeModalOpen, setIsNoticeModalOpen] = useState(false);
    const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState(false);
    const [fallbackLocale, setFallbackLocale] = useState<string | null>(null);

    const privacyInfo = getLegalDocumentInfo(
        LegalDocumentTypeEnum.PRIVACY_POLICY,
        currentLanguage,
    );

    const fallbackObserved =
        fallbackLocale !== null &&
        fallbackLocale === normalizedLanguage &&
        normalizedLanguage !== 'en';

    const consentMethodOptions = [
        {
            value: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
            id: 'educatorConsentMethodOral',
            labelKey: 'consents.educator.methodOral',
            defaultLabel: 'Explicit oral statement',
        },
        {
            value: ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT,
            id: 'educatorConsentMethodPaper',
            labelKey: 'consents.educator.methodPaper',
            defaultLabel: 'Signed paper statement',
        },
    ];

    const resetConsentConfirmations = () => {
        setInfoConfirmed(false);
        setExplicitConfirmed(false);
        setConsentMethod(null);
        setPaperDocumentReference('');
        setAttestationError(null);
        setMethodError(null);
    };

    const handleFirstNameChange = (value: string) => {
        const hadParticipantName =
            firstName.trim().length > 0 || lastName.trim().length > 0;
        setFirstName(value);
        if (hadParticipantName && value !== firstName) {
            resetConsentConfirmations();
        }
        if (nameError) {
            setNameError(null);
        }
    };

    const handleLastNameChange = (value: string) => {
        const hadParticipantName =
            firstName.trim().length > 0 || lastName.trim().length > 0;
        setLastName(value);
        if (hadParticipantName && value !== lastName) {
            resetConsentConfirmations();
        }
        if (nameError) {
            setNameError(null);
        }
    };

    const handleInfoConfirmedChange = (checked: boolean) => {
        setInfoConfirmed(checked);
        if (checked && explicitConfirmed && attestationError) {
            setAttestationError(null);
        }
    };

    const handleExplicitConfirmedChange = (checked: boolean) => {
        setExplicitConfirmed(checked);
        if (infoConfirmed && checked && attestationError) {
            setAttestationError(null);
        }
    };

    const handleConsentMethodSelect = (method: ConsentMethod) => {
        setConsentMethod(method);
        if (methodError) {
            setMethodError(null);
        }
    };

    const handlePrivacyPolicyClick = (e: MouseEvent<HTMLAnchorElement>) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
            e.preventDefault();
            setIsPrivacyModalOpen(true);
        }
    };

    const handleModalFallbackUsed = (
        _docType: typeof LegalDocumentTypeEnum.PRIVACY_POLICY | typeof LegalDocumentTypeEnum.TERMS_OF_USE,
        used: boolean,
    ) => {
        if (used && normalizedLanguage !== 'en') {
            setFallbackLocale(normalizedLanguage);
        }
    };

    const handlePrintNotice = () => {
        window.print?.();
    };

    const handleBackClick = () => {
        if (isStarting) {
            return;
        }
        setFirstName('');
        setLastName('');
        resetConsentConfirmations();
        setNameError(null);
        setIsNoticeModalOpen(false);
        setIsPrivacyModalOpen(false);
        onBack();
    };

    const handleFormSubmit = (e: SubmitEvent) => {
        e.preventDefault();
        if (isStarting) {
            return;
        }

        const trimmedFirst = firstName.trim();
        const trimmedLast = lastName.trim();
        const isNameValid = Boolean(trimmedFirst && trimmedLast);
        const isAttestationValid = infoConfirmed && explicitConfirmed;
        const isMethodValid = Boolean(consentMethod);

        setNameError(
            isNameValid
                ? null
                : t(
                      'questionnaire.seniorDetails.error.requiredFields',
                      'Please fill in all fields to proceed.',
                  ),
        );
        setAttestationError(
            isAttestationValid
                ? null
                : t(
                      'consents.educator.errorAttestationRequired',
                      'Please confirm both participant consent statements above before starting.',
                  ),
        );
        setMethodError(
            isMethodValid
                ? null
                : t(
                      'consents.educator.errorMethodRequired',
                      'Please select how the participant gave consent before starting.',
                  ),
        );

        if (!isNameValid || !isAttestationValid || !isMethodValid || !consentMethod) {
            return;
        }

        const trimmedPaperReference = paperDocumentReference.trim();
        const consent: SurveyConsentSubmissionPayload = {
            accepted: true,
            method: consentMethod,
            language: normalizedLanguage,
            ...(consentMethod === ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT &&
            trimmedPaperReference
                ? { paperDocumentReference: trimmedPaperReference }
                : {}),
        };

        onSubmit({
            firstName: trimmedFirst,
            lastName: trimmedLast,
            consent,
        });
    };

    return (
        <div className={styles.pageWrapper} data-testid="senior-details-form-page">
            <BackgroundShapes />
            <Header />

            <div className={styles.contentContainer}>
                <form
                    className={styles.formCard}
                    onSubmit={handleFormSubmit}
                    aria-labelledby={formTitleId}
                    noValidate
                >
                    <h1 id={formTitleId} className={styles.title}>
                        {t(
                            'questionnaire.seniorDetails.title',
                            "Enter the senior's details",
                        )}
                    </h1>

                    <section className={styles.sectionBlock}>
                        <p
                            className={styles.enterDataHint}
                            data-testid="educator-enter-data-hint"
                        >
                            {t(
                                'consents.educator.enterDataHint',
                                'Before entering details, provide the participant with the data protection notice and ask for their consent.',
                            )}
                        </p>

                        <div className={styles.namesRow}>
                            <div className={styles.nameInputWrapper}>
                                <label
                                    htmlFor="seniorFirstName"
                                    className={styles.fieldLabel}
                                >
                                    {t(
                                        'questionnaire.seniorDetails.firstNamePlaceholder',
                                        'First name',
                                    )}
                                </label>
                                <TextInput
                                    type="text"
                                    placeholder={t(
                                        'questionnaire.seniorDetails.firstNamePlaceholder',
                                        'First name',
                                    )}
                                    value={firstName}
                                    onChange={(e) => handleFirstNameChange(e.target.value)}
                                    autoComplete="off"
                                    name="seniorFirstName"
                                    id="seniorFirstName"
                                />
                            </div>
                            <div className={styles.nameInputWrapper}>
                                <label
                                    htmlFor="seniorLastName"
                                    className={styles.fieldLabel}
                                >
                                    {t(
                                        'questionnaire.seniorDetails.lastNamePlaceholder',
                                        'Last name',
                                    )}
                                </label>
                                <TextInput
                                    type="text"
                                    placeholder={t(
                                        'questionnaire.seniorDetails.lastNamePlaceholder',
                                        'Last name',
                                    )}
                                    value={lastName}
                                    onChange={(e) => handleLastNameChange(e.target.value)}
                                    autoComplete="off"
                                    name="seniorLastName"
                                    id="seniorLastName"
                                />
                            </div>
                        </div>

                        {nameError && (
                            <p
                                className={styles.fieldError}
                                role="alert"
                                data-testid="senior-details-name-error"
                            >
                                {nameError}
                            </p>
                        )}
                    </section>

                    <section
                        className={styles.readAloudBox}
                        data-testid="educator-read-aloud-notice"
                    >
                        <h2 className={styles.sectionHeading}>
                            {t(
                                'consents.educator.readAloudTitle',
                                'Read aloud to the participant',
                            )}
                        </h2>
                        <p className={styles.readAloudText}>
                            {t(
                                'consents.educator.readAloudNotice',
                                'Participation is voluntary. If you agree, we will store your first name, last name, the date and time of the survey, and your scores in six categories on the educator’s account. The educator will be able to view your results. They may include information about your physical and mental health. You may refuse or withdraw your consent at any time through the educator or at',
                            )}{' '}
                            <strong>{GDPR_CONTACT_EMAIL}</strong>.
                        </p>
                    </section>

                    <section
                        className={styles.clauseBox}
                        data-testid="educator-clause-summary"
                    >
                        <p className={styles.clauseText}>
                            {t(
                                'consents.educator.clauseSummary',
                                'Data controller: Stowarzyszenie EuroLider. Purpose: conducting the diagnostic self-assessment across 6 areas and matching educational materials. Retention: in accordance with Section 8 of the Privacy Policy, for the period of active service use, no longer than 5 years from the self-assessment date (or shorter upon consent withdrawal or account closure).',
                            )}{' '}
                            <button
                                type="button"
                                className={styles.inlineLinkButton}
                                data-a11y-link="true"
                                data-testid="educator-data-notice-link"
                                onClick={() => setIsNoticeModalOpen(true)}
                            >
                                {t(
                                    'consents.educator.dataNoticeLink',
                                    'Data processing notice',
                                )}
                            </button>
                            {' · '}
                            <a
                                href={
                                    fallbackObserved
                                        ? privacyInfo.englishFileUrl
                                        : privacyInfo.fileUrl
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className={styles.inlineLink}
                                data-a11y-link="true"
                                data-testid="rodo-preview-privacy-policy"
                                onClick={handlePrivacyPolicyClick}
                            >
                                {t(
                                    'consents.educator.privacyPolicyLink',
                                    'Privacy Policy',
                                )}
                            </a>
                            .
                        </p>

                        {fallbackObserved && (
                            <div
                                className={styles.fallbackWarning}
                                role="status"
                                data-testid="rodo-fallback-warning"
                            >
                                {t(
                                    'consents.selfAssessment.fallbackNotice',
                                    'The full document was opened in English because a translation in your selected language is unavailable. Proceed only if you understand its content.',
                                )}
                            </div>
                        )}
                    </section>

                    <section className={styles.attestationGroup}>
                        <div className={styles.attestationWrapper}>
                            <Checkbox
                                id="educatorConsentInfoConfirmed"
                                name="educatorConsentInfoConfirmed"
                                checked={infoConfirmed}
                                onChange={(e) =>
                                    handleInfoConfirmedChange(e.target.checked)
                                }
                                additionalClasses={styles.attestationCheckbox}
                                label={t(
                                    'consents.educator.infoConfirmedCheckbox',
                                    'I confirm that the participant received the data processing notice, including how to withdraw consent, and had the opportunity to ask questions.',
                                )}
                            />
                        </div>

                        <div className={styles.attestationWrapper}>
                            <Checkbox
                                id="educatorConsentExplicitConfirmed"
                                name="educatorConsentExplicitConfirmed"
                                checked={explicitConfirmed}
                                onChange={(e) =>
                                    handleExplicitConfirmedChange(e.target.checked)
                                }
                                additionalClasses={styles.attestationCheckbox}
                                label={t(
                                    'consents.educator.explicitConfirmedCheckbox',
                                    'I confirm that the participant voluntarily and explicitly consented to taking the self-assessment and to saving their first name, last name, and results — which may reveal physical and mental health data — on my account.',
                                )}
                            />
                        </div>

                        {attestationError && (
                            <p
                                className={styles.fieldError}
                                role="alert"
                                data-testid="educator-attestation-error"
                            >
                                {attestationError}
                            </p>
                        )}
                    </section>

                    <section className={styles.methodBox}>
                        <span
                            id={methodGroupLabelId}
                            className={styles.methodGroupLabel}
                        >
                            {t(
                                'consents.educator.methodGroupLabel',
                                'How did the participant give consent?',
                            )}
                        </span>

                        <div
                            className={styles.radioGroup}
                            role="radiogroup"
                            aria-labelledby={methodGroupLabelId}
                        >
                            {consentMethodOptions.map((option) => {
                                const isSelected = consentMethod === option.value;
                                return (
                                    <label
                                        key={option.value}
                                        htmlFor={option.id}
                                        className={`${styles.radioOption} ${
                                            isSelected ? styles.radioOptionSelected : ''
                                        }`}
                                    >
                                        <input
                                            type="radio"
                                            id={option.id}
                                            name="educatorConsentMethod"
                                            value={option.value}
                                            checked={isSelected}
                                            onChange={() =>
                                                handleConsentMethodSelect(option.value)
                                            }
                                            className={styles.radioInput}
                                        />
                                        <span className={styles.radioLabelText}>
                                            {t(option.labelKey, option.defaultLabel)}
                                        </span>
                                    </label>
                                );
                            })}
                        </div>

                        {consentMethod ===
                            ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT && (
                            <div className={styles.paperReferenceField}>
                                <label
                                    htmlFor="paperDocumentReference"
                                    className={styles.fieldLabel}
                                >
                                    {t(
                                        'consents.educator.paperReferenceLabel',
                                        'Paper statement reference (optional)',
                                    )}
                                </label>
                                <TextInput
                                    id="paperDocumentReference"
                                    name="paperDocumentReference"
                                    type="text"
                                    autoComplete="off"
                                    value={paperDocumentReference}
                                    onChange={(e) =>
                                        setPaperDocumentReference(e.target.value)
                                    }
                                    placeholder={t(
                                        'consents.educator.paperReferencePlaceholder',
                                        'e.g. Form #2026-04 or binder note',
                                    )}
                                />
                            </div>
                        )}

                        {methodError && (
                            <p
                                className={styles.fieldError}
                                role="alert"
                                data-testid="educator-method-error"
                            >
                                {methodError}
                            </p>
                        )}
                    </section>

                    {errorMessage && (
                        <p
                            className={styles.apiErrorMessage}
                            role="alert"
                            data-testid="educator-start-error"
                        >
                            {errorMessage}
                        </p>
                    )}

                    <div className={styles.buttonRow}>
                        <PrimaryButton
                            htmlType="submit"
                            color="violet"
                            rounded
                            animated
                            disabled={Boolean(isStarting)}
                            additionalClasses={styles.startButton}
                            data-testid="educator-start-button"
                        >
                            {t('consents.educator.startButton', 'Start')}
                        </PrimaryButton>

                        <PrimaryButton
                            htmlType="button"
                            color="white"
                            rounded
                            animated
                            disabled={Boolean(isStarting)}
                            additionalClasses={styles.backButton}
                            onClick={handleBackClick}
                            data-testid="educator-back-button"
                        >
                            {t('buttons.back', 'Back')}
                        </PrimaryButton>
                    </div>
                </form>
            </div>

            <EducatorDataNoticeModal
                isOpen={isNoticeModalOpen}
                onClose={() => setIsNoticeModalOpen(false)}
                onPrint={handlePrintNotice}
            />

            {isPrivacyModalOpen && (
                <Suspense fallback={null}>
                    <LegalDocumentModal
                        isOpen={true}
                        documentType={LegalDocumentTypeEnum.PRIVACY_POLICY}
                        locale={currentLanguage}
                        onFallbackUsed={handleModalFallbackUsed}
                        onClose={() => setIsPrivacyModalOpen(false)}
                    />
                </Suspense>
            )}
        </div>
    );
};

const SeniorDetailsForm: FC<SeniorDetailsFormProps> = (props) => {
    const resetKey = props.sessionKey ?? '';
    return <SeniorDetailsFormBody key={resetKey} {...props} />;
};

export default SeniorDetailsForm;
