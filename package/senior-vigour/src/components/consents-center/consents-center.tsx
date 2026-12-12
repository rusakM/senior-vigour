import { type FC, type SubmitEvent, useEffect, useId, useMemo, useState } from 'react';
import { useTranslate } from '@tolgee/react';

import LegalDocumentActions from '../legal-document-actions/legal-document-actions';
import PrimaryButton from '../primary-button/primary-button';
import TextInput from '../text-input/text-input';
import WithdrawConsentModal from './withdraw-consent-modal';

import * as Api from '../../api';
import { constantsUrls } from '../../helpers/constants';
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
    type ConsentMethod,
    ConsentMethodEnum,
    ConsentStatusEnum,
    type ConsentSummaryItem,
    GDPR_CONTACT_EMAIL,
} from '../../types/rodo.contract';
import { type UserRole, UserRoleEnum } from '../../types/user';

import styles from './consents-center.module.scss';

export interface ConsentsCenterProps {
    role?: UserRole;
}

const CONSENT_METHOD_LABELS: Record<ConsentMethod, { key: string; defaultValue: string }> = {
    [ConsentMethodEnum.SENIOR_SELF_CHECKBOX]: {
        key: 'consents.center.methodSelfCheckbox',
        defaultValue: 'Self-assessment checkbox',
    },
    [ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION]: {
        key: 'consents.center.methodEducatorOral',
        defaultValue: 'Oral confirmation (educator-assisted)',
    },
    [ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT]: {
        key: 'consents.center.methodEducatorPaper',
        defaultValue: 'Signed paper statement',
    },
};

const formatConsentDate = (value?: string): string => formatPollDate(value) || '—';

const extractErrorMessage = (error: unknown): string | undefined => {
    if (typeof error === 'string') return error;
    if (typeof error === 'object' && error !== null) {
        const errObj = error as { error?: string; message?: string; name?: string };
        return errObj.error || errObj.message || errObj.name;
    }
    return undefined;
};

/**
 * Consent Management Center rendered inside User Profile (/my-profile).
 * Displays consent metadata only — never health scores or survey answers.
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

    const [searchQuery, setSearchQuery] = useState('');
    const [modalConsentId, setModalConsentId] = useState<string | null>(null);
    const [isExportingData, setIsExportingData] = useState(false);
    const [exportError, setExportError] = useState<string | null>(null);

    useEffect(() => {
        dispatch(fetchMyConsentsStart());
        return () => {
            dispatch(clearConsentFeedback());
        };
    }, [dispatch]);

    const activeModalConsent: ConsentSummaryItem | null = useMemo(
        () =>
            myConsents.find(
                (item) =>
                    item.id === modalConsentId && item.status === ConsentStatusEnum.GRANTED,
            ) ?? null,
        [modalConsentId, myConsents],
    );

    const handleSearchSubmit = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        dispatch(fetchMyConsentsStart(searchQuery.trim()));
    };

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

    const handleExportPersonalData = async () => {
        if (isExportingData) return;
        setIsExportingData(true);
        setExportError(null);

        try {
            const payload = await Api.getData<unknown>(constantsUrls.User.privacyExport);
            const blob = new Blob([JSON.stringify(payload, null, 2)], {
                type: 'application/json',
            });
            const objectUrl = URL.createObjectURL(blob);
            try {
                const link = document.createElement('a');
                link.href = objectUrl;
                link.download = 'senior-vigour-personal-data.json';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            } finally {
                URL.revokeObjectURL(objectUrl);
            }
        } catch (error: unknown) {
            const mapped = mapUserApiError(extractErrorMessage(error), t, 'general');
            setExportError(
                mapped ||
                    t(
                        'consents.center.exportDataError',
                        'Unable to export your personal data. Please try again later.',
                    ),
            );
        } finally {
            setIsExportingData(false);
        }
    };

    const localizedError = consentError
        ? mapUserApiError(consentError, t, 'general') ||
          t(
              'consents.center.genericError',
              'Unable to process your consent request. Please try again later.',
          )
        : null;

    const getMetadataRows = (item: ConsentSummaryItem) => {
        const methodEntry = CONSENT_METHOD_LABELS[item.method];
        const methodLabel = methodEntry
            ? t(methodEntry.key, methodEntry.defaultValue)
            : item.method;

        return [
            { label: t('consents.center.surveyDateLabel', 'Survey date'), value: formatConsentDate(item.surveyDate) },
            { label: t('consents.center.grantedAtLabel', 'Consent granted'), value: formatConsentDate(item.grantedAt) },
            ...(item.status === ConsentStatusEnum.WITHDRAWN
                ? [{ label: t('consents.center.withdrawnAtLabel', 'Withdrawn on'), value: formatConsentDate(item.withdrawnAt) }]
                : []),
            ...(isEducator
                ? [
                      { label: t('consents.center.pollIdLabel', 'Survey ID'), value: item.pollId },
                      { label: t('consents.center.subjectNameLabel', 'Participant'), value: item.subjectDisplayName || '—' },
                      { label: t('consents.center.methodLabel', 'Consent method'), value: methodLabel },
                      ...(item.paperDocumentReference
                          ? [{ label: t('consents.center.paperReferenceLabel', 'Paper reference'), value: item.paperDocumentReference }]
                          : []),
                  ]
                : []),
        ];
    };

    const searchPlaceholder = t(
        'consents.center.searchPlaceholder',
        'Search by survey ID, participant name, or paper reference',
    );

    const consentsContent =
        isFetchingConsents && myConsents.length === 0 ? (
            <p className={styles.loadingState} role="status">
                {t('consents.center.loading', 'Loading consents...')}
            </p>
        ) : myConsents.length === 0 ? (
            <p className={styles.emptyState} data-testid="consents-empty-state">
                {isEducator
                    ? t('consents.center.emptyEducator', 'No matching educator-assisted consents found.')
                    : t('consents.center.emptySenior', 'You do not have any recorded survey consents yet.')}
            </p>
        ) : (
            <ul className={styles.consentsList} data-testid="consents-list">
                {myConsents.map((item) => {
                    const isGranted = item.status === ConsentStatusEnum.GRANTED;
                    return (
                        <li
                            key={item.id}
                            className={styles.consentCard}
                            data-testid={`consent-item-${item.id}`}
                        >
                            <div className={styles.cardHeader}>
                                <span
                                    className={`${styles.statusBadge} ${
                                        isGranted ? styles.statusGranted : styles.statusWithdrawn
                                    }`}
                                >
                                    {isGranted
                                        ? t('consents.center.statusGranted', 'Active (Granted)')
                                        : t('consents.center.statusWithdrawn', 'Withdrawn')}
                                </span>

                                {isGranted && (
                                    <PrimaryButton
                                        htmlType="button"
                                        color="white"
                                        rounded
                                        additionalClasses={styles.withdrawButton}
                                        onClick={() => setModalConsentId(item.id)}
                                        data-testid={`withdraw-consent-button-${item.id}`}
                                    >
                                        {isEducator
                                            ? t('consents.center.recordWithdrawalButton', 'Record withdrawal')
                                            : t('consents.center.withdrawButton', 'Withdraw consent')}
                                    </PrimaryButton>
                                )}
                            </div>

                            <dl className={styles.metadataGrid}>
                                {getMetadataRows(item).map((row) => (
                                    <div key={row.label} className={styles.metadataRow}>
                                        <dt className={styles.metadataLabel}>{row.label}</dt>
                                        <dd className={styles.metadataValue}>{row.value}</dd>
                                    </div>
                                ))}
                            </dl>
                        </li>
                    );
                })}
            </ul>
        );

    return (
        <section
            className={styles.consentsCenter}
            aria-labelledby={sectionTitleId}
            data-testid="consents-center"
        >
            <div className={styles.headerBlock}>
                <h2 id={sectionTitleId} className={styles.sectionTitle}>
                    {t('consents.center.sectionTitle', 'Consents and data protection')}
                </h2>
                <p className={styles.sectionSubtitle}>
                    {t(
                        'consents.center.sectionSubtitle',
                        'Review your recorded survey consents, withdraw consent at any time, or access legal documents.',
                    )}
                </p>
            </div>

            {lastWithdrawnConsentId && (
                <div className={styles.statusBanner} role="status" data-testid="consent-status-banner">
                    {t(
                        'consents.center.withdrawSuccess',
                        'Consent has been withdrawn and the associated assessment data has been removed.',
                    )}
                </div>
            )}

            {localizedError && (
                <div className={styles.errorBanner} role="alert" data-testid="consent-error-banner">
                    {localizedError}
                </div>
            )}

            <div
                className={styles.listSubsection}
                {...(isEducator ? { 'data-testid': 'educator-consents-subsection' } : {})}
            >
                <h3 className={styles.listTitle}>
                    {isEducator
                        ? t('consents.center.educatorListTitle', 'Educator-assisted survey consents')
                        : t('consents.center.seniorListTitle', 'Your survey consents')}
                </h3>

                {isEducator && (
                    <form
                        className={styles.searchForm}
                        onSubmit={handleSearchSubmit}
                        data-testid="educator-consent-search-form"
                    >
                        <div className={styles.searchInputWrapper}>
                            <TextInput
                                id="educatorConsentSearch"
                                name="educatorConsentSearch"
                                type="search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder={searchPlaceholder}
                                aria-label={searchPlaceholder}
                                data-testid="educator-consent-search-input"
                            />
                        </div>
                        <PrimaryButton
                            htmlType="submit"
                            color="violet"
                            rounded
                            additionalClasses={styles.searchButton}
                            disabled={isFetchingConsents}
                            data-testid="educator-consent-search-button"
                        >
                            {t('consents.center.searchButton', 'Search')}
                        </PrimaryButton>
                    </form>
                )}

                {consentsContent}
            </div>

            <div className={styles.adminContactBox} data-testid="consent-admin-contact">
                <h3 className={styles.adminContactTitle}>
                    {t(
                        'consents.center.adminContactTitle',
                        'Alternative contact for data protection & consent withdrawal',
                    )}
                </h3>
                <p className={styles.adminContactBody}>
                    {t(
                        'consents.center.adminContactBody',
                        'If you cannot sign in or prefer to withdraw consent or exercise your GDPR rights directly via email, please contact our Data Protection administrator:',
                    )}{' '}
                    <a
                        href={`mailto:${GDPR_CONTACT_EMAIL}`}
                        className={styles.adminEmailLink}
                        data-a11y-link="true"
                    >
                        {GDPR_CONTACT_EMAIL}
                    </a>
                </p>
                <div className={styles.exportDataRow}>
                    <PrimaryButton
                        htmlType="button"
                        color="violet"
                        rounded
                        additionalClasses={styles.exportDataButton}
                        disabled={isExportingData}
                        onClick={handleExportPersonalData}
                        data-testid="export-my-data-button"
                    >
                        {isExportingData
                            ? t('consents.center.exportDataLoading', 'Preparing export...')
                            : t('consents.center.exportDataButton', 'Download my data (JSON)')}
                    </PrimaryButton>
                    {exportError && (
                        <p
                            className={styles.exportError}
                            role="alert"
                            data-testid="export-my-data-error"
                        >
                            {exportError}
                        </p>
                    )}
                </div>
            </div>

            <div className={styles.legalDocumentsBlock}>
                <LegalDocumentActions />
            </div>

            {activeModalConsent && (
                <WithdrawConsentModal
                    key={activeModalConsent.id}
                    isEducator={isEducator}
                    isWithdrawing={isWithdrawing}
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
