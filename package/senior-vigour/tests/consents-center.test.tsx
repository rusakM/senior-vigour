import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';

import * as Api from '../src/api';
import ConsentsCenter from '../src/components/consents-center/consents-center';
import { constantsUrls } from '../src/helpers/constants';
import rootReducer from '../src/redux/root-reducer';
import { INITIAL_STATE as POLL_INITIAL_STATE } from '../src/redux/poll/poll.reducer';
import { PollActionTypes, type IPollState } from '../src/redux/poll/poll.types';
import {
    fetchMyConsentsFailure,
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

const seniorGrantedConsent: ConsentSummaryItem = {
    id: 'consent-senior-1',
    pollId: 'poll-senior-1',
    surveyDate: '2026-12-01T10:15:00.000Z',
    grantedAt: '2026-12-01T10:10:00.000Z',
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

describe('ConsentsCenter Component', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('renders Senior consent list without health scores or survey answers and supports modal cancel', () => {
        const store = createTestStore({
            myConsents: [seniorGrantedConsent, seniorWithdrawnConsent],
        });
        const dispatchSpy = vi.spyOn(store, 'dispatch');

        render(
            <Provider store={store}>
                <ConsentsCenter role={UserRoleEnum.SENIOR} />
            </Provider>,
        );

        expect(
            screen.getByRole('heading', { name: 'Consents and data protection' }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole('heading', { name: 'Your survey consents' }),
        ).toBeInTheDocument();

        const list = screen.getByTestId('consents-list');
        expect(list).toBeInTheDocument();

        const grantedItem = screen.getByTestId('consent-item-consent-senior-1');
        expect(within(grantedItem).getByText('Active (Granted)')).toBeInTheDocument();
        expect(
            within(grantedItem).getByTestId(
                'withdraw-consent-button-consent-senior-1',
            ),
        ).toBeInTheDocument();

        const withdrawnItem = screen.getByTestId('consent-item-consent-senior-2');
        expect(within(withdrawnItem).getByText('Withdrawn')).toBeInTheDocument();
        expect(within(withdrawnItem).getByText('Withdrawn on')).toBeInTheDocument();
        expect(
            within(withdrawnItem).queryByTestId(
                'withdraw-consent-button-consent-senior-2',
            ),
        ).not.toBeInTheDocument();

        // Zero health scores or answer metrics rendered
        expect(screen.queryByText(/score|points|mental health/i)).not.toBeInTheDocument();

        // Open and cancel withdrawal modal -> no withdraw dispatch
        fireEvent.click(
            screen.getByTestId('withdraw-consent-button-consent-senior-1'),
        );
        const modal = screen.getByTestId('withdraw-consent-modal');
        expect(modal).toBeInTheDocument();
        expect(modal).toHaveAttribute('role', 'dialog');

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(
            screen.queryByTestId('withdraw-consent-modal'),
        ).not.toBeInTheDocument();

        const withdrawDispatches = dispatchSpy.mock.calls.filter(
            ([action]) => action.type === PollActionTypes.WITHDRAW_CONSENT_START,
        );
        expect(withdrawDispatches).toHaveLength(0);
    });

    it('confirms Senior withdrawal, updates item status, shows status banner, and closes modal', () => {
        const store = createTestStore({
            myConsents: [seniorGrantedConsent],
        });
        const dispatchSpy = vi.spyOn(store, 'dispatch');

        render(
            <Provider store={store}>
                <ConsentsCenter role={UserRoleEnum.SENIOR} />
            </Provider>,
        );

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

        // Simulate saga completing with withdrawn item
        act(() => {
            store.dispatch(
                withdrawConsentSuccess({
                    ...seniorGrantedConsent,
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
            within(screen.getByTestId('consent-item-consent-senior-1')).getByText(
                'Withdrawn',
            ),
        ).toBeInTheDocument();
    });

    it('renders Educator subsection with search and enforces declaration checkbox before withdrawal confirm', () => {
        const store = createTestStore({
            myConsents: [educatorGrantedConsent],
        });
        const dispatchSpy = vi.spyOn(store, 'dispatch');

        render(
            <Provider store={store}>
                <ConsentsCenter role={UserRoleEnum.MENTOR} />
            </Provider>,
        );

        const subsection = screen.getByTestId('educator-consents-subsection');
        expect(subsection).toBeInTheDocument();
        expect(within(subsection).getByText('poll-edu-99')).toBeInTheDocument();
        expect(within(subsection).getByText('Maria Nowak')).toBeInTheDocument();
        expect(within(subsection).getByText('Form-2026-04')).toBeInTheDocument();
        expect(
            within(subsection).getByText('Signed paper statement'),
        ).toBeInTheDocument();

        // Submit search query
        const searchInput = screen.getByTestId('educator-consent-search-input');
        fireEvent.change(searchInput, { target: { value: '  Maria Nowak  ' } });
        fireEvent.submit(screen.getByTestId('educator-consent-search-form'));

        expect(dispatchSpy).toHaveBeenCalledWith({
            type: PollActionTypes.FETCH_MY_CONSENTS_START,
            payload: 'Maria Nowak',
        });

        // Open Educator withdrawal modal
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

        // Check declaration and confirm -> dispatches with educatorReceivedRequest: true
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

    it('renders empty state, error banner, GDPR email contact, and clears feedback on unmount', () => {
        const store = createTestStore({
            myConsents: [],
        });
        const dispatchSpy = vi.spyOn(store, 'dispatch');

        const { unmount } = render(
            <Provider store={store}>
                <ConsentsCenter role={UserRoleEnum.SENIOR} />
            </Provider>,
        );

        act(() => {
            store.dispatch(
                fetchMyConsentsFailure('Consent withdrawal failed on server'),
            );
        });

        expect(screen.getByTestId('consents-empty-state')).toBeInTheDocument();

        const errorBanner = screen.getByTestId('consent-error-banner');
        expect(errorBanner).toHaveAttribute('role', 'alert');
        expect(errorBanner).toHaveTextContent(
            'Consent withdrawal failed on server',
        );

        const adminContact = screen.getByTestId('consent-admin-contact');
        const emailLink = within(adminContact).getByRole('link', {
            name: GDPR_CONTACT_EMAIL,
        });
        expect(emailLink).toHaveAttribute(
            'href',
            `mailto:${GDPR_CONTACT_EMAIL}`,
        );

        unmount();
        expect(dispatchSpy).toHaveBeenCalledWith({
            type: PollActionTypes.CLEAR_CONSENT_FEEDBACK,
        });
    });

    it('exports personal data via privacyExport endpoint and triggers JSON download without displaying scores inline', async () => {
        const exportPayload = {
            exportedAt: '2026-12-11T22:00:00.000Z',
            profile: { email: 'senior@example.com' },
            assessments: [{ id: 'poll-1', score: 85 }],
        };
        let resolveExport!: (value: unknown) => void;
        const pendingExport = new Promise((resolve) => {
            resolveExport = resolve;
        });
        const getDataSpy = vi
            .spyOn(Api, 'getData')
            .mockReturnValue(pendingExport as Promise<unknown>);

        const originalCreateObjectURL = window.URL.createObjectURL;
        const originalRevokeObjectURL = window.URL.revokeObjectURL;
        window.URL.createObjectURL = vi
            .fn()
            .mockReturnValue('blob:http://localhost/export-json');
        window.URL.revokeObjectURL = vi.fn();

        const clickSpy = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(() => {});

        try {
            const store = createTestStore({ myConsents: [] });
            render(
                <Provider store={store}>
                    <ConsentsCenter role={UserRoleEnum.SENIOR} />
                </Provider>,
            );

            const createdAnchors: HTMLAnchorElement[] = [];
            const originalCreateElement = document.createElement.bind(document);
            vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
                const el = originalCreateElement(tagName);
                if (tagName.toLowerCase() === 'a') {
                    createdAnchors.push(el as HTMLAnchorElement);
                }
                return el;
            });

            const exportButton = screen.getByTestId('export-my-data-button');
            expect(exportButton).toBeEnabled();

            fireEvent.click(exportButton);

            expect(getDataSpy).toHaveBeenCalledWith(constantsUrls.User.privacyExport);
            expect(exportButton).toBeDisabled();
            expect(exportButton).toHaveTextContent('Preparing export...');

            await act(async () => {
                resolveExport(exportPayload);
                await pendingExport;
            });

            await waitFor(() => {
                expect(exportButton).toBeEnabled();
            });

            expect(window.URL.createObjectURL).toHaveBeenCalledTimes(1);
            const createdBlob = (
                window.URL.createObjectURL as unknown as {
                    mock: { calls: [[Blob]] };
                }
            ).mock.calls[0][0];
            expect(createdBlob).toBeInstanceOf(Blob);
            expect(createdBlob.type).toBe('application/json');

            expect(createdAnchors).toHaveLength(1);
            expect(createdAnchors[0].download).toBe('senior-vigour-personal-data.json');
            expect(createdAnchors[0].href).toBe('blob:http://localhost/export-json');
            expect(clickSpy).toHaveBeenCalledTimes(1);
            expect(window.URL.revokeObjectURL).toHaveBeenCalledWith(
                'blob:http://localhost/export-json',
            );

            // Zero health scores displayed inline on Consents Center screen
            expect(screen.queryByText(/score|85|points/i)).not.toBeInTheDocument();
        } finally {
            window.URL.createObjectURL = originalCreateObjectURL;
            window.URL.revokeObjectURL = originalRevokeObjectURL;
        }
    });

    it('renders inline role="alert" error when GDPR data export fails without crashing', async () => {
        const getDataSpy = vi
            .spyOn(Api, 'getData')
            .mockRejectedValue(new Error('Export service unavailable'));

        const store = createTestStore({ myConsents: [] });
        render(
            <Provider store={store}>
                <ConsentsCenter role={UserRoleEnum.SENIOR} />
            </Provider>,
        );

        const exportButton = screen.getByTestId('export-my-data-button');
        fireEvent.click(exportButton);

        expect(getDataSpy).toHaveBeenCalledWith(constantsUrls.User.privacyExport);

        const alert = await screen.findByTestId('export-my-data-error');
        expect(alert).toHaveAttribute('role', 'alert');
        expect(alert).toHaveTextContent('Export service unavailable');
        expect(exportButton).toBeEnabled();
    });
});
