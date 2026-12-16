import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';

import ConsentsCenter from '../src/components/consents-center/consents-center';
import { formatPollDate } from '../src/pages/diagnosis-results/diagnosis-results.utils';
import rootReducer from '../src/redux/root-reducer';
import { INITIAL_STATE as POLL_INITIAL_STATE } from '../src/redux/poll/poll.reducer';
import { PollActionTypes, type IPollState } from '../src/redux/poll/poll.types';
import {
    fetchMyConsentsFailure,
    withdrawConsentFailure,
    withdrawConsentSuccess,
} from '../src/redux/poll/poll.actions';
import {
    ConsentMethodEnum,
    ConsentStatusEnum,
    type ConsentSummaryItem,
    GDPR_CONTACT_EMAIL,
} from '../src/types/rodo.contract';
import { UserRoleEnum } from '../src/types/user';

vi.mock('@tolgee/react', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@tolgee/react')>();
    return {
        ...actual,
        useTranslate: () => ({
            t: (_key: string, defaultValue?: string) => defaultValue || _key,
        }),
        useTolgee: () => ({
            getLanguage: () => 'en',
        }),
    };
});

const seniorGrantedConsent1: ConsentSummaryItem = {
    id: 'consent-senior-1',
    pollId: 'poll-senior-1',
    surveyDate: '2026-12-01T10:15:00.000Z',
    grantedAt: '2026-12-01T10:10:00.000Z',
    status: ConsentStatusEnum.GRANTED,
    method: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
    language: 'en',
};

const seniorGrantedConsent2: ConsentSummaryItem = {
    id: 'consent-senior-3',
    pollId: 'poll-senior-3',
    surveyDate: '2026-12-10T14:20:00.000Z',
    grantedAt: '2026-12-10T14:18:00.000Z',
    status: ConsentStatusEnum.GRANTED,
    method: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
    language: 'en',
};

const seniorWithdrawnConsent: ConsentSummaryItem = {
    id: 'consent-senior-2',
    pollId: 'poll-senior-2',
    surveyDate: '2026-11-20T09:00:00.000Z',
    grantedAt: '2026-11-20T08:55:00.000Z',
    withdrawnAt: '2026-12-05T14:30:00.000Z',
    status: ConsentStatusEnum.WITHDRAWN,
    method: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
    language: 'en',
    withdrawalChannel: 'SELF_UI',
};

const educatorGrantedConsent: ConsentSummaryItem = {
    id: 'consent-educator-1',
    pollId: 'poll-edu-99',
    surveyDate: '2026-12-02T11:00:00.000Z',
    grantedAt: '2026-12-02T10:55:00.000Z',
    status: ConsentStatusEnum.GRANTED,
    method: ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT,
    language: 'pl',
    paperDocumentReference: 'Form-2026-04',
    subjectDisplayName: 'Maria Nowak',
};

const educatorConsentWithoutName: ConsentSummaryItem = {
    id: 'consent-educator-2',
    pollId: 'poll-edu-100',
    surveyDate: '2026-12-03T12:00:00.000Z',
    grantedAt: '2026-12-03T11:55:00.000Z',
    status: ConsentStatusEnum.GRANTED,
    method: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
    language: 'en',
};

const createTestStore = (pollOverrides: Partial<IPollState> = {}) =>
    configureStore({
        reducer: rootReducer,
        preloadedState: {
            poll: {
                ...POLL_INITIAL_STATE,
                ...pollOverrides,
            },
        },
    });

describe('ConsentsCenter Component (Simplified Profile View)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('renders nothing when there are no active consents (empty or only WITHDRAWN) or during initial loading', () => {
        const emptyStore = createTestStore({ myConsents: [] });
        const { container: emptyContainer } = render(
            <Provider store={emptyStore}>
                <ConsentsCenter role={UserRoleEnum.SENIOR} />
            </Provider>,
        );
        expect(emptyContainer).toBeEmptyDOMElement();
        expect(screen.queryByTestId('consents-empty-state')).not.toBeInTheDocument();

        const withdrawnOnlyStore = createTestStore({
            myConsents: [seniorWithdrawnConsent],
        });
        const { container: withdrawnContainer } = render(
            <Provider store={withdrawnOnlyStore}>
                <ConsentsCenter role={UserRoleEnum.SENIOR} />
            </Provider>,
        );
        expect(withdrawnContainer).toBeEmptyDOMElement();

        const loadingStore = createTestStore({
            isFetchingConsents: true,
            myConsents: [],
        });
        const { container: loadingContainer } = render(
            <Provider store={loadingStore}>
                <ConsentsCenter role={UserRoleEnum.SENIOR} />
            </Provider>,
        );
        expect(loadingContainer).toBeEmptyDOMElement();
    });

    it('omits search bar, withdrawn items, legal documents, admin contact block, and health scores', () => {
        const store = createTestStore({
            myConsents: [seniorGrantedConsent1, seniorWithdrawnConsent],
        });

        render(
            <Provider store={store}>
                <ConsentsCenter role={UserRoleEnum.SENIOR} />
            </Provider>,
        );

        expect(
            screen.getByRole('heading', { name: 'My consents' }),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('heading', { name: 'Consents and data protection' }),
        ).not.toBeInTheDocument();
        expect(screen.queryByTestId('educator-consent-search-form')).not.toBeInTheDocument();
        expect(screen.queryByTestId('consent-admin-contact')).not.toBeInTheDocument();
        expect(screen.queryByTestId('export-my-data-button')).not.toBeInTheDocument();
        expect(
            screen.queryByTestId('consent-item-consent-senior-2'),
        ).not.toBeInTheDocument();
        expect(screen.queryByText(/Privacy Policy|Terms of Use/i)).not.toBeInTheDocument();
        expect(
            screen.queryByText(/score|points|category|mental health/i),
        ).not.toBeInTheDocument();
    });

    it('withdraws 1st Senior consent, removes it from active list, shows status banner, and keeps 2nd consent active', () => {
        const store = createTestStore({
            myConsents: [seniorGrantedConsent1, seniorGrantedConsent2],
        });
        const dispatchSpy = vi.spyOn(store, 'dispatch');

        render(
            <Provider store={store}>
                <ConsentsCenter role={UserRoleEnum.SENIOR} />
            </Provider>,
        );

        const list = screen.getByTestId('consents-list');
        const firstRow = within(list).getByTestId('consent-item-consent-senior-1');
        expect(within(firstRow).getByText('Self-assessment results')).toBeInTheDocument();
        expect(
            within(firstRow).getByText(formatPollDate(seniorGrantedConsent1.surveyDate)),
        ).toBeInTheDocument();
        expect(within(firstRow).getByText('poll-senior-1')).toBeInTheDocument();

        const secondRow = within(list).getByTestId('consent-item-consent-senior-3');
        expect(within(secondRow).getByText('poll-senior-3')).toBeInTheDocument();

        fireEvent.click(
            screen.getByTestId('withdraw-consent-button-consent-senior-1'),
        );
        fireEvent.click(screen.getByTestId('withdraw-modal-confirm-button'));

        expect(dispatchSpy).toHaveBeenCalledWith({
            type: PollActionTypes.WITHDRAW_CONSENT_START,
            payload: {
                consentId: 'consent-senior-1',
                confirmWithdrawal: true,
            },
        });

        act(() => {
            store.dispatch(
                withdrawConsentSuccess({
                    ...seniorGrantedConsent1,
                    status: ConsentStatusEnum.WITHDRAWN,
                    withdrawnAt: '2026-12-11T12:00:00.000Z',
                    withdrawalChannel: 'SELF_UI',
                }),
            );
        });

        expect(
            screen.queryByTestId('withdraw-consent-modal'),
        ).not.toBeInTheDocument();
        expect(screen.getByTestId('consent-status-banner')).toHaveAttribute(
            'role',
            'status',
        );
        expect(
            screen.queryByTestId('consent-item-consent-senior-1'),
        ).not.toBeInTheDocument();
        expect(
            screen.getByTestId('consent-item-consent-senior-3'),
        ).toBeInTheDocument();
    });

    it('supports Cancel, Escape, initial focus, focus restore, and Tab/Shift+Tab loop in modal without dispatching withdrawal', () => {
        const store = createTestStore({
            myConsents: [seniorGrantedConsent1],
        });
        const dispatchSpy = vi.spyOn(store, 'dispatch');

        render(
            <Provider store={store}>
                <ConsentsCenter role={UserRoleEnum.SENIOR} />
            </Provider>,
        );

        const triggerButton = screen.getByTestId(
            'withdraw-consent-button-consent-senior-1',
        );
        triggerButton.focus();
        fireEvent.click(triggerButton);

        const modal = screen.getByTestId('withdraw-consent-modal');
        expect(modal).toHaveAttribute('role', 'dialog');
        expect(document.activeElement).toBe(modal);

        const confirmBtn = screen.getByTestId('withdraw-modal-confirm-button');
        const cancelBtn = screen.getByTestId('withdraw-modal-cancel-button');

        // Tab moves from modal to first focusable element (Confirm), then to Cancel, then loops to Confirm
        fireEvent.keyDown(window, { key: 'Tab' });
        expect(document.activeElement).toBe(confirmBtn);

        fireEvent.keyDown(window, { key: 'Tab' });
        expect(document.activeElement).toBe(cancelBtn);

        fireEvent.keyDown(window, { key: 'Tab' });
        expect(document.activeElement).toBe(confirmBtn);

        // Shift+Tab from Confirm wraps back to Cancel
        fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
        expect(document.activeElement).toBe(cancelBtn);

        // Escape closes modal and restores focus to triggerButton
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(
            screen.queryByTestId('withdraw-consent-modal'),
        ).not.toBeInTheDocument();
        expect(document.activeElement).toBe(triggerButton);

        // Cancel button also closes modal without dispatching
        fireEvent.click(triggerButton);
        fireEvent.click(screen.getByTestId('withdraw-modal-cancel-button'));
        expect(
            screen.queryByTestId('withdraw-consent-modal'),
        ).not.toBeInTheDocument();

        const withdrawDispatches = dispatchSpy.mock.calls.filter(
            ([action]) => action.type === PollActionTypes.WITHDRAW_CONSENT_START,
        );
        expect(withdrawDispatches).toHaveLength(0);
    });

    it('shows role="alert" inside modal on WITHDRAW_CONSENT_FAILURE and keeps modal open and consent active', () => {
        const store = createTestStore({
            myConsents: [seniorGrantedConsent1],
        });

        render(
            <Provider store={store}>
                <ConsentsCenter role={UserRoleEnum.SENIOR} />
            </Provider>,
        );

        fireEvent.click(
            screen.getByTestId('withdraw-consent-button-consent-senior-1'),
        );
        fireEvent.click(screen.getByTestId('withdraw-modal-confirm-button'));

        act(() => {
            store.dispatch(
                withdrawConsentFailure('Unable to withdraw consent right now.'),
            );
        });

        expect(screen.getByTestId('withdraw-consent-modal')).toBeInTheDocument();
        const modalError = screen.getByTestId('consent-modal-error-banner');
        expect(modalError).toHaveAttribute('role', 'alert');
        expect(modalError).toHaveTextContent('Unable to withdraw consent right now.');

        // Error is not duplicated behind overlay while modal is open
        expect(screen.queryByTestId('consent-error-banner')).not.toBeInTheDocument();

        // Consent remains active in list
        expect(
            screen.getByTestId('consent-item-consent-senior-1'),
        ).toBeInTheDocument();
    });

    it('renders Educator active consents with participant, date, pollId, GDPR contact hint, and enforces declaration checkbox', () => {
        const store = createTestStore({
            myConsents: [educatorGrantedConsent, educatorConsentWithoutName],
        });
        const dispatchSpy = vi.spyOn(store, 'dispatch');

        render(
            <Provider store={store}>
                <ConsentsCenter role={UserRoleEnum.MENTOR} />
            </Provider>,
        );

        expect(
            screen.getByRole('heading', {
                name: 'Consents for conducted assessments',
            }),
        ).toBeInTheDocument();

        const hint = screen.getByTestId('educator-admin-contact-hint');
        const emailLink = within(hint).getByRole('link', {
            name: GDPR_CONTACT_EMAIL,
        });
        expect(emailLink).toHaveAttribute('href', `mailto:${GDPR_CONTACT_EMAIL}`);

        // No search form for Educator
        expect(
            screen.queryByTestId('educator-consent-search-form'),
        ).not.toBeInTheDocument();

        const row1 = screen.getByTestId('consent-item-consent-educator-1');
        expect(within(row1).getByText('Maria Nowak')).toBeInTheDocument();
        expect(
            within(row1).getByText('Educator-assisted self-assessment'),
        ).toBeInTheDocument();
        expect(
            within(row1).getByText(formatPollDate(educatorGrantedConsent.surveyDate)),
        ).toBeInTheDocument();
        expect(within(row1).getByText('poll-edu-99')).toBeInTheDocument();

        const row2 = screen.getByTestId('consent-item-consent-educator-2');
        expect(within(row2).getByText('Participant')).toBeInTheDocument();

        fireEvent.click(
            screen.getByTestId('withdraw-consent-button-consent-educator-1'),
        );
        expect(screen.getByTestId('withdraw-consent-modal')).toHaveTextContent(
            GDPR_CONTACT_EMAIL,
        );

        // Confirm without checking educator declaration -> shows validation error and does NOT dispatch
        fireEvent.click(screen.getByTestId('withdraw-modal-confirm-button'));
        expect(
            screen.getByTestId('educator-withdrawal-declaration-error'),
        ).toHaveAttribute('role', 'alert');
        expect(
            dispatchSpy.mock.calls.filter(
                ([a]) => a.type === PollActionTypes.WITHDRAW_CONSENT_START,
            ),
        ).toHaveLength(0);

        const checkbox = document.getElementById(
            'educatorWithdrawDeclaration',
        ) as HTMLInputElement;
        fireEvent.click(checkbox);

        expect(
            screen.queryByTestId('educator-withdrawal-declaration-error'),
        ).not.toBeInTheDocument();

        fireEvent.click(screen.getByTestId('withdraw-modal-confirm-button'));
        expect(dispatchSpy).toHaveBeenCalledWith({
            type: PollActionTypes.WITHDRAW_CONSENT_START,
            payload: {
                consentId: 'consent-educator-1',
                confirmWithdrawal: true,
                educatorReceivedRequest: true,
            },
        });
    });

    it('renders consent-error-banner when fetchMyConsentsFailure occurs and clears feedback on unmount', () => {
        const store = createTestStore({ myConsents: [] });
        const dispatchSpy = vi.spyOn(store, 'dispatch');

        const { unmount } = render(
            <Provider store={store}>
                <ConsentsCenter role={UserRoleEnum.SENIOR} />
            </Provider>,
        );

        act(() => {
            store.dispatch(
                fetchMyConsentsFailure('Failed to load active consents.'),
            );
        });

        const errorBanner = screen.getByTestId('consent-error-banner');
        expect(errorBanner).toHaveAttribute('role', 'alert');
        expect(errorBanner).toHaveTextContent('Failed to load active consents.');

        unmount();
        expect(dispatchSpy).toHaveBeenCalledWith({
            type: PollActionTypes.CLEAR_CONSENT_FEEDBACK,
        });
    });
});
