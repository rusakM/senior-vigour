import type { FC, SubmitEvent } from 'react';
import { useId, useState } from 'react';
import { useTranslate } from '@tolgee/react';

import Header from '../../../../components/header/header';
import BackgroundShapes from '../../../../components/background-shapes/background-shapes';
import PrimaryButton from '../../../../components/primary-button/primary-button';
import TextInput from '../../../../components/text-input/text-input';
import Checkbox from '../../../../components/checkbox/checkbox';
import LegalDocumentActions from '../../../../components/legal-document-actions/legal-document-actions';
import { normalizeLegalLocale } from '../../../../helpers/legalDocuments.functions';
import { useCurrentLanguage } from '../../../../translations/useCurrentLanguage';
import {
    ConsentMethodEnum,
    type ConsentMethod,
    type SurveyConsentSubmissionPayload,
} from '../../../../types/rodo.contract';
import type { ISeniorDetails } from '../../../../types/poll';

import SeniorsDetailsIllustration from '../../../../assets/questionnaire/seniors_ditails.svg';
import styles from './senior-details-form.module.scss';

export type { ISeniorDetails };

export interface SeniorDetailsFormProps {
    initialFirstName?: string;
    initialLastName?: string;
    sessionKey?: string | null;
    onSubmit: (details: ISeniorDetails) => void;
    onBack: () => void;
}

type EducatorFormStep = 'consent' | 'details';

const SeniorDetailsFormBody: FC<SeniorDetailsFormProps> = ({
    initialFirstName = '',
    initialLastName = '',
    onSubmit,
    onBack,
}) => {
    const { t } = useTranslate();
    const currentLanguage = useCurrentLanguage();
    const normalizedLanguage = normalizeLegalLocale(currentLanguage);
    const noticeTitleId = useId();
    const methodGroupLabelId = useId();

    const [step, setStep] = useState<EducatorFormStep>('consent');
    const [consentMethod, setConsentMethod] = useState<ConsentMethod | null>(null);
    const [paperDocumentReference, setPaperDocumentReference] = useState('');
    const [attestationChecked, setAttestationChecked] = useState(false);
    const [consentError, setConsentError] = useState<string | null>(null);

    const [firstName, setFirstName] = useState(initialFirstName);
    const [lastName, setLastName] = useState(initialLastName);
    const [validationError, setValidationError] = useState<string | null>(null);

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

    const handleConsentMethodSelect = (method: ConsentMethod) => {
        setConsentMethod(method);
        if (consentError) {
            setConsentError(null);
        }
    };

    const handleAttestationChange = (checked: boolean) => {
        setAttestationChecked(checked);
        if (checked && consentError) {
            setConsentError(null);
        }
    };

    const handleProceedToDetails = () => {
        if (!consentMethod) {
            setConsentError(
                t(
                    'consents.educator.errorMethodRequired',
                    'Please select how the senior gave consent and check the attestation box before proceeding.',
                ),
            );
            return;
        }

        if (!attestationChecked) {
            setConsentError(
                t(
                    'consents.educator.errorAttestationRequired',
                    'Please check the educator attestation box before proceeding.',
                ),
            );
            return;
        }

        setConsentError(null);
        setStep('details');
    };

    const handleFirstNameChange = (value: string) => {
        setFirstName(value);
        if (validationError) {
            setValidationError(null);
        }
    };

    const handleLastNameChange = (value: string) => {
        setLastName(value);
        if (validationError) {
            setValidationError(null);
        }
    };

    const handleFormSubmit = (e: SubmitEvent) => {
        e.preventDefault();
        if (!consentMethod || !attestationChecked) {
            setStep('consent');
            return;
        }

        const trimmedFirst = firstName.trim();
        const trimmedLast = lastName.trim();

        if (!trimmedFirst || !trimmedLast) {
            setValidationError(
                t(
                    'questionnaire.seniorDetails.error.requiredFields',
                    'Please fill in all fields to proceed.',
                ),
            );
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

        setValidationError(null);
        onSubmit({
            firstName: trimmedFirst,
            lastName: trimmedLast,
            consent,
        });
    };

    const handlePrintNotice = () => {
        if (typeof window !== 'undefined' && typeof window.print === 'function') {
            window.print();
        }
    };

    return (
        <div className={styles.pageWrapper} data-testid="senior-details-form-page">
            <BackgroundShapes />
            <Header />

            <div className={styles.contentContainer}>
                {step === 'consent' ? (
                    <div className={styles.consentCard}>
                        <section
                            className={styles.rodoSection}
                            aria-labelledby={noticeTitleId}
                            data-testid="educator-rodo-section"
                        >
                            <div className={styles.rodoNoticePanel}>
                                <h1 id={noticeTitleId} className={styles.consentTitle}>
                                    {t(
                                        'consents.educator.sectionTitle',
                                        'Personal Data Protection',
                                    )}
                                </h1>

                                <p className={styles.rodoIntro}>
                                    {t(
                                        'consents.educator.noticeIntro',
                                        'Before conducting an educator-assisted assessment, inform the senior aloud or provide a printed copy of the privacy notice below:',
                                    )}
                                </p>

                                <ul className={styles.rodoDetailsList}>
                                    <li className={styles.rodoDetailItem}>
                                        {t(
                                            'consents.educator.purposeLabel',
                                            'Controller & purpose: Senior Vigour processes assessment data to conduct the diagnostic assessment, calculate scores across 6 well-being categories, and suggest a personalized educational path.',
                                        )}
                                    </li>
                                    <li className={styles.rodoDetailItem}>
                                        {t(
                                            'consents.educator.scopeLabel',
                                            'Scope of data: senior first and last name, assessment date and time, responses, and 6 category scores, which may include special category data concerning mental and physical health.',
                                        )}
                                    </li>
                                    <li className={styles.rodoDetailItem}>
                                        {t(
                                            'consents.educator.accessAndRetentionLabel',
                                            'Educator access & retention: the educator enters the senior’s details and answers under their account; records are stored only for educational support and as defined in the Privacy Policy.',
                                        )}
                                    </li>
                                    <li className={styles.rodoDetailItem}>
                                        {t(
                                            'consents.educator.voluntarinessAndRightsLabel',
                                            'Voluntariness & withdrawal: participation is completely voluntary and refusal has no consequences. Consent may be withdrawn at any time using the assessment reference ID or by contacting the educator or administrator.',
                                        )}
                                    </li>
                                </ul>

                                <p className={styles.rodoLanguageWarning}>
                                    {t(
                                        'consents.educator.languageWarning',
                                        'Ensure the senior understands this notice and the legal documents in their language before collecting consent.',
                                    )}
                                </p>

                                <LegalDocumentActions />

                                <div className={styles.printActionRow}>
                                    <button
                                        type="button"
                                        className={styles.printNoticeButton}
                                        onClick={handlePrintNotice}
                                        data-testid="educator-print-notice-button"
                                    >
                                        {t(
                                            'consents.educator.printNoticeButton',
                                            'Print privacy notice',
                                        )}
                                    </button>
                                </div>
                            </div>

                            <div className={styles.methodBox}>
                                <span
                                    id={methodGroupLabelId}
                                    className={styles.methodGroupLabel}
                                >
                                    {t(
                                        'consents.educator.methodGroupLabel',
                                        'How did the senior give consent?',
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
                            </div>

                            <div className={styles.attestationWrapper}>
                                <Checkbox
                                    id="educatorConsentAttestation"
                                    name="educatorConsentAttestation"
                                    checked={attestationChecked}
                                    onChange={(e) =>
                                        handleAttestationChange(e.target.checked)
                                    }
                                    additionalClasses={styles.attestationCheckbox}
                                    label={t(
                                        'consents.educator.attestationCheckbox',
                                        'I confirm that I provided the above privacy information to the senior in a language they understand and that the senior gave explicit, voluntary consent to participate and have their data processed.',
                                    )}
                                />
                            </div>

                            {consentError && (
                                <p
                                    className={styles.consentErrorMessage}
                                    role="alert"
                                    data-testid="educator-consent-error"
                                >
                                    {consentError}
                                </p>
                            )}

                            <div className={styles.consentButtonsRow}>
                                <PrimaryButton
                                    htmlType="button"
                                    color="violet"
                                    rounded
                                    animated
                                    additionalClasses={styles.proceedButton}
                                    onClick={handleProceedToDetails}
                                    data-testid="educator-consent-proceed-button"
                                >
                                    {t(
                                        'consents.educator.proceedButton',
                                        'Proceed to senior details',
                                    )}
                                </PrimaryButton>

                                <PrimaryButton
                                    htmlType="button"
                                    color="white"
                                    rounded
                                    animated
                                    additionalClasses={styles.declineButton}
                                    onClick={onBack}
                                    data-testid="questionnaire-decline-button"
                                >
                                    {t(
                                        'consents.educator.declineButton',
                                        'Decline and go back',
                                    )}
                                </PrimaryButton>
                            </div>
                        </section>
                    </div>
                ) : (
                    <form className={styles.card} onSubmit={handleFormSubmit} noValidate>
                        <img
                            src={SeniorsDetailsIllustration}
                            alt=""
                            className={styles.illustration}
                            role="presentation"
                        />

                        <h1 className={styles.title}>
                            {t(
                                'questionnaire.seniorDetails.title',
                                "Enter the senior's details",
                            )}
                        </h1>

                        <div className={styles.namesRow}>
                            <div className={styles.nameInputWrapper}>
                                <TextInput
                                    type="text"
                                    placeholder={t(
                                        'questionnaire.seniorDetails.firstNamePlaceholder',
                                        'First name',
                                    )}
                                    aria-label={t(
                                        'questionnaire.seniorDetails.firstNamePlaceholder',
                                        'First name',
                                    )}
                                    value={firstName}
                                    onChange={(e) => handleFirstNameChange(e.target.value)}
                                    autoComplete="given-name"
                                    name="seniorFirstName"
                                    id="seniorFirstName"
                                />
                            </div>
                            <div className={styles.nameInputWrapper}>
                                <TextInput
                                    type="text"
                                    placeholder={t(
                                        'questionnaire.seniorDetails.lastNamePlaceholder',
                                        'Last name',
                                    )}
                                    aria-label={t(
                                        'questionnaire.seniorDetails.lastNamePlaceholder',
                                        'Last name',
                                    )}
                                    value={lastName}
                                    onChange={(e) => handleLastNameChange(e.target.value)}
                                    autoComplete="family-name"
                                    name="seniorLastName"
                                    id="seniorLastName"
                                />
                            </div>
                        </div>

                        {validationError && (
                            <p className={styles.errorMessage} role="alert">
                                {validationError}
                            </p>
                        )}

                        <div className={styles.buttonRow}>
                            <PrimaryButton
                                htmlType="submit"
                                color="violet"
                                rounded
                                animated
                                additionalClasses={styles.confirmButton}
                            >
                                {t('buttons.confirm', 'Confirm')}
                            </PrimaryButton>

                            <PrimaryButton
                                htmlType="button"
                                color="white"
                                rounded
                                animated
                                additionalClasses={styles.backButton}
                                onClick={() => {
                                    setValidationError(null);
                                    setStep('consent');
                                }}
                                data-testid="senior-details-back-button"
                            >
                                {t('buttons.back', 'Back')}
                            </PrimaryButton>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
};

const SeniorDetailsForm: FC<SeniorDetailsFormProps> = (props) => {
    const resetKey = props.sessionKey ?? '';
    return <SeniorDetailsFormBody key={resetKey} {...props} />;
};

export default SeniorDetailsForm;
