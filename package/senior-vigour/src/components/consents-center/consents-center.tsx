import { type FC, useEffect, useId, useMemo, useState } from 'react';
import { useTranslate } from '@tolgee/react';

import PrimaryButton from '../primary-button/primary-button';
import WithdrawConsentModal from './withdraw-consent-modal';

import { mapUserApiError } from '../../helpers/user.helper';
import { formatPollDate } from '../../pages/diagnosis-results/diagnosis-results.utils';
import { useAppDispatch, useAppSelector } from '../../redux/hooks';
import {
    clearConsentFeedback,
    fetchMyConsentsStart,
    withdrawConsentStart,
} from '../../redux/poll/poll.actions';
import {
    selectConsentError,
    selectIsFetchingConsents,
    selectIsWithdrawingConsent,
    selectLastWithdrawnConsentId,
    selectMyConsents,
} from '../../redux/poll/poll.selectors';
import {
    ConsentStatusEnum,
    type ConsentSummaryItem,
    GDPR_CONTACT_EMAIL,
} from '../../types/rodo.contract';
import { type UserRole, UserRoleEnum } from '../../types/user';

import styles from './consents-center.module.scss';

export interface ConsentsCenterProps {
    role?: UserRole;
}

/**
 * Simplified active-consents list rendered inside User Profile (/my-profile).
 * Displays active consent metadata only — never health scores or survey answers.
 */
const ConsentsCenter: FC<ConsentsCenterProps> = ({ role = UserRoleEnum.SENIOR }) => {
    const { t } = useTranslate();
    const dispatch = useAppDispatch();
    const sectionTitleId = useId();
    const isEducator = role === UserRoleEnum.MENTOR;

    const myConsents = useAppSelector(selectMyConsents);
    const isFetchingConsents = useAppSelector(selectIsFetchingConsents);
    const isWithdrawing = useAppSelector(selectIsWithdrawingConsent);
    const consentError = useAppSelector(selectConsentError);
    const lastWithdrawnConsentId = useAppSelector(selectLastWithdrawnConsentId);

    const [modalConsentId, setModalConsentId] = useState<string | null>(null);

    useEffect(() => {
        dispatch(fetchMyConsentsStart());
        return () => {
            dispatch(clearConsentFeedback());
        };
    }, [dispatch]);

    const activeConsents = useMemo(
        () => myConsents.filter((item) => item.status === ConsentStatusEnum.GRANTED),
        [myConsents],
    );

    const activeModalConsent: ConsentSummaryItem | null = useMemo(
        () => activeConsents.find((item) => item.id === modalConsentId) ?? null,
        [activeConsents, modalConsentId],
    );

    const localizedError = consentError
        ? mapUserApiError(consentError, t, 'general') ||
          t(
              'consents.center.genericError',
              'Unable to process your consent request. Please try again later.',
          )
        : null;

    if (isFetchingConsents && myConsents.length === 0) {
        return null;
    }

    if (activeConsents.length === 0 && !lastWithdrawnConsentId && !localizedError) {
        return null;
    }

    const handleConfirmWithdraw = (educatorReceivedRequest?: boolean) => {
        if (!activeModalConsent) return;
        dispatch(
            withdrawConsentStart({
                consentId: activeModalConsent.id,
                confirmWithdrawal: true,
                ...(educatorReceivedRequest ? { educatorReceivedRequest: true } : {}),
            }),
        );
    };

    return (
        <section
            className={styles.consentsCenter}
            aria-labelledby={sectionTitleId}
            data-testid="consents-center"
        >
            <div className={styles.headerBlock}>
                <h2 id={sectionTitleId} className={styles.sectionTitle}>
                    {isEducator
                        ? t(
                              'consents.profile.educatorTitle',
                              'Consents for conducted assessments',
                          )
                        : t('consents.profile.seniorTitle', 'My consents')}
                </h2>

                {isEducator && activeConsents.length > 0 && (
                    <p
                        className={styles.educatorContactHint}
                        data-testid="educator-admin-contact-hint"
                    >
                        {t(
                            'consents.profile.educatorContactHint',
                            'Participants can also withdraw consent directly via the Data Protection administrator:',
                        )}{' '}
                        <a
                            href={`mailto:${GDPR_CONTACT_EMAIL}`}
                            className={styles.adminEmailLink}
                            data-a11y-link="true"
                        >
                            {GDPR_CONTACT_EMAIL}
                        </a>
                    </p>
                )}
            </div>

            {lastWithdrawnConsentId && (
                <div
                    className={styles.statusBanner}
                    role="status"
                    data-testid="consent-status-banner"
                >
                    {t(
                        'consents.center.withdrawSuccess',
                        'Consent has been withdrawn and the associated assessment data has been removed.',
                    )}
                </div>
            )}

            {localizedError && !activeModalConsent && (
                <div
                    className={styles.errorBanner}
                    role="alert"
                    data-testid="consent-error-banner"
                >
                    {localizedError}
                </div>
            )}

            {activeConsents.length > 0 && (
                <ul className={styles.consentsList} data-testid="consents-list">
                    {activeConsents.map((item) => (
                        <li
                            key={item.id}
                            className={styles.consentRow}
                            data-testid={`consent-item-${item.id}`}
                        >
                            <div className={styles.consentRowInfo}>
                                {isEducator && (
                                    <span className={styles.consentSubject}>
                                        {item.subjectDisplayName ||
                                            t(
                                                'consents.profile.participantFallback',
                                                'Participant',
                                            )}
                                    </span>
                                )}
                                <span className={styles.consentPurpose}>
                                    {isEducator
                                        ? t(
                                              'consents.profile.educatorAssessmentPurpose',
                                              'Educator-assisted self-assessment',
                                          )
                                        : t(
                                              'consents.profile.selfAssessmentPurpose',
                                              'Self-assessment results',
                                          )}
                                </span>
                                <div className={styles.consentMeta}>
                                    <span className={styles.consentDate}>
                                        {formatPollDate(item.surveyDate) || '—'}
                                    </span>
                                    <span className={styles.consentPollId}>
                                        {t('consents.center.pollIdLabel', 'Survey ID')}:{' '}
                                        <span>{item.pollId}</span>
                                    </span>
                                </div>
                            </div>

                            <PrimaryButton
                                htmlType="button"
                                color="white"
                                rounded
                                additionalClasses={styles.withdrawButton}
                                onClick={() => {
                                    if (consentError) dispatch(clearConsentFeedback());
                                    setModalConsentId(item.id);
                                }}
                                data-testid={`withdraw-consent-button-${item.id}`}
                            >
                                {isEducator
                                    ? t(
                                          'consents.center.recordWithdrawalButton',
                                          'Record withdrawal',
                                      )
                                    : t(
                                          'consents.center.withdrawButton',
                                          'Withdraw consent',
                                      )}
                            </PrimaryButton>
                        </li>
                    ))}
                </ul>
            )}

            {activeModalConsent && (
                <WithdrawConsentModal
                    key={activeModalConsent.id}
                    isEducator={isEducator}
                    isWithdrawing={isWithdrawing}
                    errorMessage={localizedError}
                    onConfirm={handleConfirmWithdraw}
                    onClose={() => {
                        if (!isWithdrawing) setModalConsentId(null);
                    }}
                />
            )}
        </section>
    );
};

export default ConsentsCenter;
