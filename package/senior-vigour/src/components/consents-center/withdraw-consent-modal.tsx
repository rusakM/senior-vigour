import { type FC, useEffect, useId, useState } from 'react';
import { useTranslate } from '@tolgee/react';

import Checkbox from '../checkbox/checkbox';
import PrimaryButton from '../primary-button/primary-button';
import { GDPR_CONTACT_EMAIL } from '../../types/rodo.contract';

import styles from './consents-center.module.scss';

export interface WithdrawConsentModalProps {
    isEducator: boolean;
    isWithdrawing: boolean;
    onConfirm: (educatorReceivedRequest?: boolean) => void;
    onClose: () => void;
}

/**
 * Confirmation dialog for irreversible consent withdrawal.
 */
const WithdrawConsentModal: FC<WithdrawConsentModalProps> = ({
    isEducator,
    isWithdrawing,
    onConfirm,
    onClose,
}) => {
    const { t } = useTranslate();
    const titleId = useId();
    const [declarationChecked, setDeclarationChecked] = useState(false);
    const [declarationError, setDeclarationError] = useState<string | null>(null);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !isWithdrawing) onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isWithdrawing, onClose]);

    const handleConfirmClick = () => {
        if (isEducator && !declarationChecked) {
            setDeclarationError(
                t(
                    'consents.center.educatorDeclarationRequired',
                    'Please confirm that you received a withdrawal request from the participant.',
                ),
            );
            return;
        }
        setDeclarationError(null);
        onConfirm(isEducator ? true : undefined);
    };

    return (
        <div className={styles.modalOverlay}>
            <div
                className={styles.modalCard}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                data-testid="withdraw-consent-modal"
            >
                <h3 id={titleId} className={styles.modalTitle}>
                    {t('consents.center.withdrawModalTitle', 'Withdraw consent')}
                </h3>

                <p className={styles.modalDescription}>
                    {isEducator ? (
                        <>
                            {t(
                                'consents.center.withdrawModalEducatorBody',
                                'Confirm that the participant requested to withdraw their consent for this assessment. The associated survey results will be permanently removed. If the identity or request is unclear, do not confirm here and contact the Data Protection administrator for additional verification:',
                            )}{' '}
                            <a
                                href={`mailto:${GDPR_CONTACT_EMAIL}`}
                                className={styles.adminEmailLink}
                                data-a11y-link="true"
                            >
                                {GDPR_CONTACT_EMAIL}
                            </a>
                        </>
                    ) : (
                        t(
                            'consents.center.withdrawModalSeniorBody',
                            'Are you sure you want to withdraw your consent for this assessment? Withdrawing consent will permanently remove the associated survey answers and results. This action cannot be undone.',
                        )
                    )}
                </p>

                {isEducator && (
                    <div className={styles.educatorDeclarationBlock}>
                        <Checkbox
                            id="educatorWithdrawDeclaration"
                            name="educatorWithdrawDeclaration"
                            checked={declarationChecked}
                            onChange={(e) => {
                                setDeclarationChecked(e.target.checked);
                                if (e.target.checked) setDeclarationError(null);
                            }}
                            label={t(
                                'consents.center.educatorDeclarationCheckbox',
                                'I confirm that I received an explicit withdrawal request from the participant and verified their request.',
                            )}
                        />
                        {declarationError && (
                            <p
                                className={styles.declarationError}
                                role="alert"
                                data-testid="educator-withdrawal-declaration-error"
                            >
                                {declarationError}
                            </p>
                        )}
                    </div>
                )}

                <div className={styles.modalButtons}>
                    <PrimaryButton
                        htmlType="button"
                        color="violet"
                        rounded
                        additionalClasses={styles.modalConfirmButton}
                        onClick={handleConfirmClick}
                        disabled={isWithdrawing}
                        data-testid="withdraw-modal-confirm-button"
                    >
                        {t('consents.center.withdrawModalConfirm', 'Confirm withdrawal')}
                    </PrimaryButton>
                    <PrimaryButton
                        htmlType="button"
                        color="white"
                        rounded
                        additionalClasses={styles.modalCancelButton}
                        onClick={onClose}
                        disabled={isWithdrawing}
                        data-testid="withdraw-modal-cancel-button"
                    >
                        {t('buttons.cancel', 'Cancel')}
                    </PrimaryButton>
                </div>
            </div>
        </div>
    );
};

export default WithdrawConsentModal;
