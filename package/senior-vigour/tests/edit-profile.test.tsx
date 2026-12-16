import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';

import * as Api from '../src/api';
import rootReducer from '../src/redux/root-reducer';
import { INITIAL_STATE as POLL_INITIAL_STATE } from '../src/redux/poll/poll.reducer';
import type { IPollState } from '../src/redux/poll/poll.types';
import EditProfile from '../src/pages/edit-profile/edit-profile';
import { UserRoleEnum, type IUser } from '../src/types/user';
import { UserActionTypes } from '../src/redux/user/user.types';
import {
    ConsentMethodEnum,
    ConsentStatusEnum,
    type ConsentSummaryItem,
} from '../src/types/rodo.contract';
import { constantsUrls } from '../src/helpers/constants';

vi.mock('../src/helpers/responsiveContainers', () => ({
    useMobile: () => false,
}));

vi.mock('@tolgee/react', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@tolgee/react')>();
    return {
        ...actual,
        useTranslate: () => ({
            t: (_key: string, defaultValue?: string) => defaultValue || _key,
        }),
    };
});

const mockedNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => {
    const actual = await importOriginal<typeof import('react-router-dom')>();
    return {
        ...actual,
        useNavigate: () => mockedNavigate,
    };
});

const mockUser: IUser = {
    _id: 'user-123',
    email: 'jan.kowalski@example.com',
    firstName: 'Jan',
    lastName: 'Kowalski',
    countryCode: 'PL',
    role: UserRoleEnum.SENIOR,
    confirmed: true,
    isEnabled: true,
};

const mockGrantedConsent: ConsentSummaryItem = {
    id: 'consent-profile-1',
    pollId: 'poll-profile-1',
    surveyDate: '2026-12-01T10:15:00.000Z',
    grantedAt: '2026-12-01T10:10:00.000Z',
    status: ConsentStatusEnum.GRANTED,
    method: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
    language: 'en',
};

const createTestStore = (
    currentUser: IUser | null = mockUser,
    pollOverrides: Partial<IPollState> = {}
) => {
    return configureStore({
        reducer: rootReducer,
        preloadedState: {
            user: {
                currentUser,
                isFetching: false,
                signInEmail: '',
                userError: '',
            },
            poll: {
                ...POLL_INITIAL_STATE,
                ...pollOverrides,
            },
        },
    });
};

describe('EditProfile Page Component', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('redirects unauthenticated user to /signin', () => {
        const store = createTestStore(null);

        const { container } = render(
            <Provider store={store}>
                <MemoryRouter initialEntries={[constantsUrls.Main.myProfile]}>
                    <EditProfile />
                </MemoryRouter>
            </Provider>
        );

        expect(mockedNavigate).toHaveBeenCalledWith(
            constantsUrls.LandingPage.signIn,
            { replace: true }
        );
        expect(container).toBeEmptyDOMElement();
    });

    it('renders First Name, Last Name, Email, Country populated from currentUser with all inputs disabled initially and Change button hidden', () => {
        const store = createTestStore(mockUser);

        render(
            <Provider store={store}>
                <MemoryRouter initialEntries={[constantsUrls.Main.myProfile]}>
                    <EditProfile />
                </MemoryRouter>
            </Provider>
        );

        expect(
            screen.getByRole('heading', { name: 'Your Profile' })
        ).toBeInTheDocument();

        const firstNameInput = screen.getByLabelText('First Name') as HTMLInputElement;
        const lastNameInput = screen.getByLabelText('Last Name') as HTMLInputElement;
        const emailInput = screen.getByLabelText('Email') as HTMLInputElement;
        const countryInput = screen.getByLabelText('Country') as HTMLInputElement;

        expect(firstNameInput.value).toBe('Jan');
        expect(lastNameInput.value).toBe('Kowalski');
        expect(emailInput.value).toBe('jan.kowalski@example.com');
        expect(countryInput.value).toBe('Poland');

        expect(firstNameInput).toBeDisabled();
        expect(lastNameInput).toBeDisabled();
        expect(emailInput).toBeDisabled();
        expect(countryInput).toBeDisabled();

        // Change button is hidden when Edit Profile toggle is off
        expect(
            screen.queryByTestId('profile-change-button')
        ).not.toBeInTheDocument();
    });

    it('enables First Name, Last Name, and Country (keeping Email disabled) and shows Change button when Edit Profile toggle is switched on', () => {
        const store = createTestStore(mockUser);

        render(
            <Provider store={store}>
                <MemoryRouter initialEntries={[constantsUrls.Main.myProfile]}>
                    <EditProfile />
                </MemoryRouter>
            </Provider>
        );

        const toggle = screen.getByTestId('edit-profile-toggle');
        expect(toggle).toHaveAttribute('aria-checked', 'false');

        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute('aria-checked', 'true');

        expect(screen.getByLabelText('First Name')).not.toBeDisabled();
        expect(screen.getByLabelText('Last Name')).not.toBeDisabled();
        expect(screen.getByLabelText('Country')).not.toBeDisabled();
        expect(screen.getByLabelText('Email')).toBeDisabled();

        expect(screen.getByTestId('profile-change-button')).toBeInTheDocument();
    });

    it('restores original currentUser values and disables inputs when Edit Profile toggle is switched off without saving', () => {
        const store = createTestStore(mockUser);

        render(
            <Provider store={store}>
                <MemoryRouter initialEntries={[constantsUrls.Main.myProfile]}>
                    <EditProfile />
                </MemoryRouter>
            </Provider>
        );

        const toggle = screen.getByTestId('edit-profile-toggle');
        fireEvent.click(toggle);

        const firstNameInput = screen.getByLabelText('First Name') as HTMLInputElement;
        const lastNameInput = screen.getByLabelText('Last Name') as HTMLInputElement;

        fireEvent.change(firstNameInput, { target: { value: 'UnsavedFirst' } });
        fireEvent.change(lastNameInput, { target: { value: 'UnsavedLast' } });
        expect(firstNameInput.value).toBe('UnsavedFirst');
        expect(lastNameInput.value).toBe('UnsavedLast');

        // Turn toggle off without clicking Change
        fireEvent.click(toggle);

        expect(toggle).toHaveAttribute('aria-checked', 'false');
        expect(firstNameInput.value).toBe('Jan');
        expect(lastNameInput.value).toBe('Kowalski');
        expect(firstNameInput).toBeDisabled();
        expect(lastNameInput).toBeDisabled();
        expect(screen.queryByTestId('profile-change-button')).not.toBeInTheDocument();
    });

    it('dispatches editUserStart with updated First Name, Last Name, and Country and exits edit mode when Change is clicked', () => {
        const store = createTestStore(mockUser);
        const dispatchSpy = vi.spyOn(store, 'dispatch');

        render(
            <Provider store={store}>
                <MemoryRouter initialEntries={[constantsUrls.Main.myProfile]}>
                    <EditProfile />
                </MemoryRouter>
            </Provider>
        );

        fireEvent.click(screen.getByTestId('edit-profile-toggle'));

        const firstNameInput = screen.getByLabelText('First Name');
        const lastNameInput = screen.getByLabelText('Last Name');
        const countryInput = screen.getByLabelText('Country');

        fireEvent.change(firstNameInput, { target: { value: '  Anna  ' } });
        fireEvent.change(lastNameInput, { target: { value: '  Nowak  ' } });

        // Open country dropdown and select Germany (DE)
        fireEvent.click(countryInput);
        fireEvent.click(screen.getByRole('option', { name: 'Germany' }));

        const changeBtn = screen.getByTestId('profile-change-button');
        fireEvent.click(changeBtn);

        expect(dispatchSpy).toHaveBeenCalledWith({
            type: UserActionTypes.EDIT_USER_START,
            payload: {
                firstName: 'Anna',
                lastName: 'Nowak',
                countryCode: 'DE',
            },
        });

        // Edit mode is turned off and Change button disappears
        expect(screen.getByTestId('edit-profile-toggle')).toHaveAttribute(
            'aria-checked',
            'false'
        );
        expect(
            screen.queryByTestId('profile-change-button')
        ).not.toBeInTheDocument();
    });

    it('opens Delete my data modal on DELETE ACCOUNT click, closes on Back, and dispatches disableUserStart + navigates to / on Confirm', () => {
        const store = createTestStore(mockUser);
        const dispatchSpy = vi.spyOn(store, 'dispatch');
        localStorage.setItem('token', 'mock-jwt-token');

        render(
            <Provider store={store}>
                <MemoryRouter initialEntries={[constantsUrls.Main.myProfile]}>
                    <EditProfile />
                </MemoryRouter>
            </Provider>
        );

        expect(
            screen.queryByTestId('delete-account-modal')
        ).not.toBeInTheDocument();

        // Click DELETE ACCOUNT button
        fireEvent.click(screen.getByTestId('delete-account-button'));

        expect(screen.getByTestId('delete-account-modal')).toBeInTheDocument();
        expect(
            screen.getByRole('heading', { name: 'Delete my data' })
        ).toBeInTheDocument();

        // Click Back button to close modal
        fireEvent.click(screen.getByTestId('cancel-delete-account-button'));
        expect(
            screen.queryByTestId('delete-account-modal')
        ).not.toBeInTheDocument();

        // Re-open modal and click Confirm
        fireEvent.click(screen.getByTestId('delete-account-button'));
        fireEvent.click(screen.getByTestId('confirm-delete-account-button'));

        expect(dispatchSpy).toHaveBeenCalledWith({
            type: UserActionTypes.DISABLE_USER_START,
        });
        expect(localStorage.getItem('token')).toBeNull();
        expect(mockedNavigate).toHaveBeenCalledWith(
            constantsUrls.LandingPage.main
        );
    });

    it('does not render an empty consents panel on a clean account, and displays My consents when active consent exists in Redux', () => {
        const emptyStore = createTestStore(mockUser, { myConsents: [] });

        const { unmount } = render(
            <Provider store={emptyStore}>
                <MemoryRouter initialEntries={[constantsUrls.Main.myProfile]}>
                    <EditProfile />
                </MemoryRouter>
            </Provider>
        );

        expect(screen.getByRole('contentinfo')).toBeInTheDocument();
        expect(screen.queryByTestId('consents-center')).not.toBeInTheDocument();
        expect(screen.queryByTestId('consents-empty-state')).not.toBeInTheDocument();

        unmount();

        const storeWithConsent = createTestStore(mockUser, {
            myConsents: [mockGrantedConsent],
        });

        render(
            <Provider store={storeWithConsent}>
                <MemoryRouter initialEntries={[constantsUrls.Main.myProfile]}>
                    <EditProfile />
                </MemoryRouter>
            </Provider>
        );

        expect(screen.getByTestId('consents-center')).toBeInTheDocument();
        expect(
            screen.getByRole('heading', { name: 'My consents' })
        ).toBeInTheDocument();
    });

    it('exports personal data via privacyExport endpoint and triggers JSON download without displaying scores inline', async () => {
        const exportPayload = {
            exportedAt: '2026-12-11T22:00:00.000Z',
            profile: { email: 'jan.kowalski@example.com' },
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
            const store = createTestStore(mockUser);
            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.myProfile]}>
                        <EditProfile />
                    </MemoryRouter>
                </Provider>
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
                'blob:http://localhost/export-json'
            );

            // Zero health scores displayed inline on profile screen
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

        const store = createTestStore(mockUser);
        render(
            <Provider store={store}>
                <MemoryRouter initialEntries={[constantsUrls.Main.myProfile]}>
                    <EditProfile />
                </MemoryRouter>
            </Provider>
        );

        const exportButton = screen.getByTestId('export-my-data-button');
        fireEvent.click(exportButton);

        expect(getDataSpy).toHaveBeenCalledWith(constantsUrls.User.privacyExport);

        const alert = await screen.findByTestId('export-my-data-error');
        expect(alert).toHaveAttribute('role', 'alert');
        expect(alert).toHaveTextContent('Export service unavailable');
        expect(exportButton).toBeEnabled();
    });

    it('displays mapped API error when userError is present in Redux store', () => {
        const store = configureStore({
            reducer: rootReducer,
            preloadedState: {
                user: {
                    currentUser: mockUser,
                    isFetching: false,
                    signInEmail: '',
                    userError: 'PATCH_ERROR',
                },
            },
        });

        render(
            <Provider store={store}>
                <MemoryRouter initialEntries={[constantsUrls.Main.myProfile]}>
                    <EditProfile />
                </MemoryRouter>
            </Provider>
        );

        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent(
            'An unexpected error occurred. Please try again later.'
        );
    });
});
