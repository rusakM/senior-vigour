import type { FC } from 'react';
import { useId, useState } from 'react';
import { useTranslate } from '@tolgee/react';

import Checkbox from '../../../../components/checkbox/checkbox';
import LegalDocumentActions from '../../../../components/legal-document-actions/legal-document-actions';
import { normalizeLegalLocale } from '../../../../helpers/legalDocuments.functions';
import { useCurrentLanguage } from '../../../../translations/useCurrentLanguage';
import {
    ConsentMethodEnum,
    type SurveyConsentSubmissionPayload,
} from '../../../../types/rodo.contract';

import BlackArrowIcon from '../../../../assets/icons/black_arrow.svg';
import styles from './questionnaire-introduction.module.scss';

export interface QuestionnaireIntroductionProps {
    requireConsent?: boolean;
    onStart?: (consent?: SurveyConsentSubmissionPayload) => void;
    onDecline?: () => void;
    isStarting?: boolean;
    errorMessage?: string | null;
    sessionKey?: string | null;
}

type QuestionnaireIntroductionBodyProps = QuestionnaireIntroductionProps;

const QuestionnaireIntroductionBody: FC<QuestionnaireIntroductionBodyProps> = ({
    requireConsent = true,
    onStart,
    onDecline,
    isStarting = false,
    errorMessage = null,
}) => {
    const { t } = useTranslate();
    const noticeTitleId = useId();
    const currentLanguage = useCurrentLanguage();
    const normalizedLanguage = normalizeLegalLocale(currentLanguage);

    const [consentAccepted, setConsentAccepted] = useState(false);
    const [validationError, setValidationError] = useState(false);

    const handleConsentChange = (checked: boolean) => {
        setConsentAccepted(checked);
        if (checked && validationError) {
            setValidationError(false);
        }
    };

    const handleStartClick = () => {
        if (requireConsent) {
            if (!consentAccepted) {
                setValidationError(true);
                return;
            }
            setValidationError(false);
            onStart?.({
                accepted: true,
                method: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
                language: normalizedLanguage,
            });
            return;
        }

        onStart?.();
    };

    const points = [
        t('questionnaire.introduction.point1', '60 questions and activities'),
        t('questionnaire.introduction.point2', '6 areas of everyday well-being and development'),
        t(
            'questionnaire.introduction.point3',
            'Personalized educational path based on your answers',
        ),
    ];

    return (
        <div className={styles.introductionWrapper} data-testid="questionnaire-introduction">
            <h2 className={styles.heading}>
                {t('questionnaire.introduction.title', 'Discover Your Learning Needs')}
            </h2>

            <p className={styles.description}>
                {t(
                    'questionnaire.introduction.description',
                    'Complete the diagnostic test to identify which areas of knowledge may be most relevant to you. Based on your answers, the platform will suggest a suitable educational path.',
                )}
            </p>

            <ul className={styles.pointsList}>
                {points.map((point, index) => (
                    <li key={index} className={styles.pointItem}>
                        {point}
                    </li>
                ))}
            </ul>

            {requireConsent && (
                <section
                    className={styles.rodoSection}
                    aria-labelledby={noticeTitleId}
                >
                    <div
                        className={styles.rodoNoticePanel}
                        data-testid="rodo-notice-panel"
                    >
                        <h3 id={noticeTitleId} className={styles.rodoTitle}>
                            {t(
                                'consents.selfAssessment.sectionTitle',
                                'Privacy Notice & Explicit Consent',
                            )}
                        </h3>

                        <p className={styles.rodoIntro}>
                            {t(
                                'consents.selfAssessment.noticeIntro',
                                'Before starting the self-assessment, please read how your data will be processed:',
                            )}
                        </p>

                        <ul className={styles.rodoDetailsList}>
                            <li className={styles.rodoDetailItem}>
                                {t(
                                    'consents.selfAssessment.purposeLabel',
                                    'Purpose: conducting the diagnostic self-assessment, calculating scores across 6 well-being categories, and saving individual results in your account to recommend educational materials.',
                                )}
                            </li>
                            <li className={styles.rodoDetailItem}>
                                {t(
                                    'consents.selfAssessment.scopeLabel',
                                    'Scope of data: your account identification details and your assessment answers, which may include special category data concerning mental and physical health.',
                                )}
                            </li>
                            <li className={styles.rodoDetailItem}>
                                {t(
                                    'consents.selfAssessment.controllerAndRightsLabel',
                                    'Data controller & voluntariness: processing is voluntary and based on your explicit consent under the Privacy Policy. You may decline without consequences or withdraw consent at any time in the User Profile tab or by contacting the administrator.',
                                )}
                            </li>
                        </ul>

                        <p className={styles.rodoLanguageWarning}>
                            {t(
                                'consents.selfAssessment.languageWarning',
                                'Please make sure you understand this statement and the linked documents in your language before consenting. Do not accept documents in a language you do not understand.',
                            )}
                        </p>

                        <LegalDocumentActions />
                    </div>

                    <div className={styles.consentCheckboxWrapper}>
                        <Checkbox
                            id="selfAssessmentConsent"
                            name="selfAssessmentConsent"
                            checked={consentAccepted}
                            onChange={(e) => handleConsentChange(e.target.checked)}
                            additionalClasses={styles.consentCheckbox}
                            label={t(
                                'consents.selfAssessment.checkboxLabel',
                                'I give my explicit consent to the processing of my personal data, including data concerning my mental and physical health, in order to conduct the self-assessment in Senior Vigour, calculate scores, and save individual results in my account. I know that I can withdraw my consent at any time in the User Profile tab or by contacting the administrator.',
                            )}
                        />
                    </div>

                    {validationError && (
                        <p
                            className={styles.validationError}
                            role="alert"
                            data-testid="consent-validation-error"
                        >
                            {t(
                                'consents.selfAssessment.consentRequiredError',
                                'Please check the explicit consent box above before starting the self-assessment.',
                            )}
                        </p>
                    )}
                </section>
            )}

            {errorMessage && (
                <p
                    className={styles.apiError}
                    role="alert"
                    data-testid="start-poll-error"
                >
                    {errorMessage}
                </p>
            )}

            <div className={styles.buttonsRow}>
                <button
                    type="button"
                    className={styles.startButton}
                    onClick={handleStartClick}
                    disabled={Boolean(isStarting)}
                    data-testid="questionnaire-start-button"
                >
                    <span>
                        {t(
                            'questionnaire.introduction.startButton',
                            'Discover Your Learning Needs',
                        )}
                    </span>
                    <img
                        src={BlackArrowIcon}
                        alt=""
                        aria-hidden="true"
                        className={styles.arrowIcon}
                    />
                </button>

                {requireConsent && onDecline && (
                    <button
                        type="button"
                        className={styles.declineButton}
                        onClick={onDecline}
                        data-testid="questionnaire-decline-button"
                    >
                        {t(
                            'questionnaire.introduction.declineButton',
                            'Decline and go back',
                        )}
                    </button>
                )}
            </div>
        </div>
    );
};

const QuestionnaireIntroduction: FC<QuestionnaireIntroductionProps> = (props) => {
    const requireConsent = props.requireConsent ?? true;
    const resetKey = `${String(requireConsent)}:${props.sessionKey ?? ''}`;

    return <QuestionnaireIntroductionBody key={resetKey} {...props} />;
};

export default QuestionnaireIntroduction;
