import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import rootReducer from '../src/redux/root-reducer';
import SignUp from '../src/pages/sign-up/sign-up';
import { signUpSuccess, signUpFailure } from '../src/redux/user/user.actions';
import { UserActionTypes } from '../src/redux/user/user.types';
import { UserRoleEnum } from '../src/types/user';

let mockTolgeeLanguage = 'en';

vi.mock('@tolgee/react', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@tolgee/react')>();
    return {
        ...actual,
        useTranslate: () => ({
            t: (key: string, defaultValue?: string) => defaultValue || key,
        }),
        useTolgee: () => ({
            getLanguage: () => mockTolgeeLanguage,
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

vi.mock('react-pdf', () => ({
    Document: ({
        file,
        children,
        onLoadSuccess,
        onLoadError,
    }: {
        file?: string;
        children?: ReactNode;
        onLoadSuccess?: (info: { numPages: number }) => void;
        onLoadError?: (error: Error) => void;
    }) => (
        <div data-testid="mock-legal-pdf-document" data-file={file}>
            <button
                type="button"
                tabIndex={-1}
                data-testid="mock-trigger-load-success"
                onClick={() => onLoadSuccess?.({ numPages: 2 })}
            >
                trigger success
            </button>
            <button
                type="button"
                tabIndex={-1}
                data-testid="mock-trigger-load-error"
                onClick={() => onLoadError?.(new Error('Failed to load PDF'))}
            >
                trigger error
            </button>
            {children}
        </div>
    ),
    Page: ({ pageNumber }: { pageNumber?: number }) => (
        <div data-testid="mock-legal-pdf-page" data-page={pageNumber}>
            Page {pageNumber}
        </div>
    ),
    pdfjs: {
        GlobalWorkerOptions: {
            workerSrc: '',
        },
    },
}));

const createTestStore = (overrides = {}) => {
    return configureStore({
        reducer: rootReducer,
        preloadedState: {
            user: {
                currentUser: null,
                isFetching: false,
                signInEmail: '',
                userError: '',
                ...overrides,
            },
        },
    });
};

const fillValidSignUpForm = (
    main: HTMLElement,
    options: {
        firstName?: string;
        lastName?: string;
        email?: string;
        countryLabel?: string;
        isEducator?: boolean;
        acceptTerms?: boolean;
    } = {},
) => {
    const {
        firstName = 'Jan',
        lastName = 'Kowalski',
        email = 'newuser@example.com',
        countryLabel = 'Poland',
        isEducator = false,
        acceptTerms = true,
    } = options;

    if (firstName !== '') {
        const firstNameInput = within(main).getByPlaceholderText(/first name/i);
        fireEvent.change(firstNameInput, { target: { value: firstName } });
    }

    if (lastName !== '') {
        const lastNameInput = within(main).getByPlaceholderText(/last name/i);
        fireEvent.change(lastNameInput, { target: { value: lastName } });
    }

    if (email !== '') {
        const emailInput = within(main).getByPlaceholderText(/email/i);
        fireEvent.change(emailInput, { target: { value: email } });
    }

    if (countryLabel !== '') {
        const countryInput = within(main).getByPlaceholderText(/country/i);
        fireEvent.click(countryInput);
        fireEvent.change(countryInput, { target: { value: countryLabel } });
        const option = within(main).getByRole('option', { name: countryLabel });
        fireEvent.click(option);
    }

    if (isEducator) {
        const educatorCheckbox = within(main).getByRole('checkbox', { name: /i am an educator/i });
        fireEvent.click(educatorCheckbox);
    }

    if (acceptTerms) {
        const termsCheckbox = within(main).getByRole('checkbox', { name: /i accept the/i });
        fireEvent.click(termsCheckbox);
    }
};

describe('SignUp Page Component', () => {
    beforeEach(() => {
        mockTolgeeLanguage = 'en';
        localStorage.clear();
        vi.clearAllMocks();
    });

    it('renders Header, illustration, title, all registration fields, role checkbox + notice, legal checkbox + language note, signin link, action buttons, and Footer', () => {
        const testStore = createTestStore();
        render(
            <Provider store={testStore}>
                <BrowserRouter>
                    <SignUp />
                </BrowserRouter>
            </Provider>
        );

        expect(screen.getByAltText('Senior Vigour Logo')).toBeInTheDocument();
        expect(screen.getByTestId('background-shapes')).toBeInTheDocument();

        const main = screen.getByRole('main');

        expect(screen.getByRole('presentation')).toBeInTheDocument();
        expect(within(main).getByRole('heading', { name: /sign up/i })).toBeInTheDocument();

        // Name, email, country inputs
        const firstNameInput = within(main).getByPlaceholderText(/first name/i);
        const lastNameInput = within(main).getByPlaceholderText(/last name/i);
        const emailInput = within(main).getByPlaceholderText(/email/i);
        const countryInput = within(main).getByPlaceholderText(/country/i);

        expect(firstNameInput).toHaveAttribute('autocomplete', 'given-name');
        expect(lastNameInput).toHaveAttribute('autocomplete', 'family-name');
        expect(emailInput).toHaveAttribute('autocomplete', 'email');
        expect(countryInput).toBeInTheDocument();

        // Educator role checkbox (unchecked by default) and Senior notice
        const educatorCheckbox = within(main).getByRole('checkbox', { name: /i am an educator/i });
        expect(educatorCheckbox).not.toBeChecked();

        const roleNotice = within(main).getByTestId('signup-role-notice');
        expect(roleNotice).toHaveAttribute('aria-live', 'polite');
        expect(roleNotice).toHaveTextContent(
            'You are creating a Senior account for your own self-assessment and educational materials.'
        );

        // Legal checkbox (unchecked by default) and language note
        const termsCheckbox = within(main).getByRole('checkbox', { name: /i accept the/i });
        expect(termsCheckbox).not.toBeChecked();

        const languageNote = within(main).getByTestId('signup-legal-language-note');
        expect(languageNote).toBeInTheDocument();
        expect(languageNote).toHaveTextContent(/english/i);
        expect(languageNote).toHaveTextContent(/health data|marketing/i);

        // Sign in prompt and link
        expect(within(main).getByText(/already have an account\?/i)).toBeInTheDocument();
        expect(within(main).getByRole('link', { name: /log in/i })).toBeInTheDocument();

        // Buttons inside form
        expect(within(main).getByRole('button', { name: /^sign up$/i })).toBeInTheDocument();
        expect(within(main).getByRole('button', { name: /^back$/i })).toBeInTheDocument();

        // Footer
        expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    });

    it('navigates to landing page when Back button is clicked', () => {
        const testStore = createTestStore();
        render(
            <Provider store={testStore}>
                <BrowserRouter>
                    <SignUp />
                </BrowserRouter>
            </Provider>
        );

        const main = screen.getByRole('main');
        const backBtn = within(main).getByRole('button', { name: /^back$/i });
        fireEvent.click(backBtn);

        expect(mockedNavigate).toHaveBeenCalledWith('/');
    });

    it('updates role notice when toggling the "I am an educator" checkbox', () => {
        const testStore = createTestStore();
        render(
            <Provider store={testStore}>
                <BrowserRouter>
                    <SignUp />
                </BrowserRouter>
            </Provider>
        );

        const main = screen.getByRole('main');
        const educatorCheckbox = within(main).getByRole('checkbox', { name: /i am an educator/i });
        const roleNotice = within(main).getByTestId('signup-role-notice');

        expect(roleNotice).toHaveTextContent(
            'You are creating a Senior account for your own self-assessment and educational materials.'
        );

        fireEvent.click(educatorCheckbox);
        expect(educatorCheckbox).toBeChecked();
        expect(roleNotice).toHaveTextContent(
            'You are creating an Educator account. Educators conduct self-assessments and process personal data of seniors in accordance with privacy protection rules.'
        );

        fireEvent.click(educatorCheckbox);
        expect(educatorCheckbox).not.toBeChecked();
        expect(roleNotice).toHaveTextContent(
            'You are creating a Senior account for your own self-assessment and educational materials.'
        );
    });

    it('opens separate Terms of Use and Privacy Policy links in LegalDocumentModal in current language without toggling checkbox or losing form input', async () => {
        mockTolgeeLanguage = 'pl';
        const testStore = createTestStore();

        render(
            <Provider store={testStore}>
                <BrowserRouter>
                    <SignUp />
                </BrowserRouter>
            </Provider>
        );

        const main = screen.getByRole('main');

        // Enter full form data before opening modals
        fillValidSignUpForm(main, {
            firstName: 'Maria',
            lastName: 'Zielińska',
            email: 'maria@example.com',
            countryLabel: 'Poland',
            isEducator: true,
            acceptTerms: false,
        });

        const termsCheckbox = within(main).getByRole('checkbox', { name: /i accept the/i });
        expect(termsCheckbox).not.toBeChecked();

        const termsLink = within(main).getByRole('link', { name: /terms of use/i });
        const privacyLink = within(main).getByRole('link', { name: /privacy policy/i });

        expect(termsLink).toHaveAttribute(
            'href',
            '/cdn/legal/terms-of-use/SeniorVigour_Terms_of_Use_pl.pdf',
        );
        expect(termsLink).toHaveAttribute('target', '_blank');
        expect(termsLink).toHaveAttribute('rel', 'noopener noreferrer');
        expect(termsLink).toHaveAttribute('data-a11y-link', 'true');

        expect(privacyLink).toHaveAttribute(
            'href',
            '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_pl.pdf',
        );
        expect(privacyLink).toHaveAttribute('target', '_blank');
        expect(privacyLink).toHaveAttribute('rel', 'noopener noreferrer');
        expect(privacyLink).toHaveAttribute('data-a11y-link', 'true');

        // Ctrl+Click does not open modal and does not toggle checkbox
        fireEvent.click(termsLink, { ctrlKey: true });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(termsCheckbox).not.toBeChecked();

        // Left-click Terms of Use -> opens modal in PL without toggling checkbox
        fireEvent.click(termsLink);
        const termsDialog = await screen.findByRole('dialog');
        expect(termsDialog).toBeInTheDocument();
        expect(screen.getByTestId('mock-legal-pdf-document')).toHaveAttribute(
            'data-file',
            '/cdn/legal/terms-of-use/SeniorVigour_Terms_of_Use_pl.pdf',
        );
        expect(termsCheckbox).not.toBeChecked();

        // Close modal
        fireEvent.click(screen.getByTestId('legal-modal-close'));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        // Left-click Privacy Policy -> opens modal in PL without toggling checkbox
        fireEvent.click(privacyLink);
        const privacyDialog = await screen.findByRole('dialog');
        expect(privacyDialog).toBeInTheDocument();
        expect(screen.getByTestId('mock-legal-pdf-document')).toHaveAttribute(
            'data-file',
            '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_pl.pdf',
        );
        expect(termsCheckbox).not.toBeChecked();

        // Close modal
        fireEvent.click(screen.getByTestId('legal-modal-close'));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        // Confirm ALL entered form values are preserved after closing modals
        expect(within(main).getByPlaceholderText(/first name/i)).toHaveValue('Maria');
        expect(within(main).getByPlaceholderText(/last name/i)).toHaveValue('Zielińska');
        expect(within(main).getByPlaceholderText(/email/i)).toHaveValue('maria@example.com');
        expect(within(main).getByPlaceholderText(/country/i)).toHaveValue('Poland');
        expect(within(main).getByRole('checkbox', { name: /i am an educator/i })).toBeChecked();
        expect(termsCheckbox).not.toBeChecked();
    });

    it('opens LegalDocumentModal in EN and falls back to EN in ES locale while recording en as documentLocale in legalAcceptance', async () => {
        mockTolgeeLanguage = 'es';
        const testStore = createTestStore();
        const dispatchSpy = vi.spyOn(testStore, 'dispatch');

        render(
            <Provider store={testStore}>
                <BrowserRouter>
                    <SignUp />
                </BrowserRouter>
            </Provider>
        );

        const main = screen.getByRole('main');
        fillValidSignUpForm(main, {
            firstName: 'Carlos',
            lastName: 'Lopez',
            email: 'carlos@example.com',
            countryLabel: 'Spain',
            acceptTerms: false,
        });

        const privacyLink = within(main).getByRole('link', { name: /privacy policy/i });
        expect(privacyLink).toHaveAttribute(
            'href',
            '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_es.pdf',
        );

        fireEvent.click(privacyLink);
        await screen.findByRole('dialog');

        expect(screen.getByTestId('mock-legal-pdf-document')).toHaveAttribute(
            'data-file',
            '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_es.pdf',
        );

        // Simulate missing ES PDF on CDN -> modal falls back to EN
        fireEvent.click(screen.getByTestId('mock-trigger-load-error'));
        expect(screen.getByTestId('legal-modal-fallback-banner')).toBeInTheDocument();
        expect(screen.getByTestId('mock-legal-pdf-document')).toHaveAttribute(
            'data-file',
            '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_en.pdf',
        );

        fireEvent.click(screen.getByTestId('legal-modal-close'));

        // Accept terms and submit
        const termsCheckbox = within(main).getByRole('checkbox', { name: /i accept the/i });
        fireEvent.click(termsCheckbox);

        const signUpBtn = within(main).getByRole('button', { name: /^sign up$/i });
        fireEvent.click(signUpBtn);

        expect(dispatchSpy).toHaveBeenCalledWith({
            type: UserActionTypes.SIGN_UP_START,
            payload: {
                email: 'carlos@example.com',
                firstName: 'Carlos',
                lastName: 'Lopez',
                countryCode: 'ES',
                role: UserRoleEnum.SENIOR,
                legalAcceptance: {
                    accepted: true,
                    documentLocale: 'en',
                },
            },
        });
    });

    it('shows required validation errors for firstName, lastName, email, countryCode, and terms when empty', () => {
        const testStore = createTestStore();
        const dispatchSpy = vi.spyOn(testStore, 'dispatch');

        render(
            <Provider store={testStore}>
                <BrowserRouter>
                    <SignUp />
                </BrowserRouter>
            </Provider>
        );

        const main = screen.getByRole('main');
        const signUpBtn = within(main).getByRole('button', { name: /^sign up$/i });
        fireEvent.click(signUpBtn);

        const alerts = within(main).getAllByRole('alert');
        const alertTexts = alerts.map((el) => el.textContent);

        expect(alertTexts).toContain('Please enter your first name.');
        expect(alertTexts).toContain('Please enter your last name.');
        expect(alertTexts).toContain('Please enter your email address.');
        expect(alertTexts).toContain('Please select your country.');
        expect(alertTexts).toContain('Please accept the Terms and Conditions to proceed.');

        expect(within(main).getByPlaceholderText(/first name/i)).toHaveAttribute('aria-invalid', 'true');
        expect(within(main).getByPlaceholderText(/last name/i)).toHaveAttribute('aria-invalid', 'true');
        expect(within(main).getByPlaceholderText(/email/i)).toHaveAttribute('aria-invalid', 'true');
        expect(within(main).getByPlaceholderText(/country/i)).toHaveAttribute('aria-invalid', 'true');

        expect(dispatchSpy).not.toHaveBeenCalledWith(
            expect.objectContaining({ type: UserActionTypes.SIGN_UP_START })
        );
    });

    it('requires terms checkbox before submitting even when all other fields are valid', () => {
        const testStore = createTestStore();
        const dispatchSpy = vi.spyOn(testStore, 'dispatch');

        render(
            <Provider store={testStore}>
                <BrowserRouter>
                    <SignUp />
                </BrowserRouter>
            </Provider>
        );

        const main = screen.getByRole('main');
        fillValidSignUpForm(main, { acceptTerms: false });

        const signUpBtn = within(main).getByRole('button', { name: /^sign up$/i });
        fireEvent.click(signUpBtn);

        expect(within(main).getByRole('alert')).toHaveTextContent(
            'Please accept the Terms and Conditions to proceed.'
        );
        expect(dispatchSpy).not.toHaveBeenCalledWith(
            expect.objectContaining({ type: UserActionTypes.SIGN_UP_START })
        );
    });

    it('shows invalid email error, sets aria-invalid, and prevents submission when email is invalid', () => {
        const testStore = createTestStore();
        const dispatchSpy = vi.spyOn(testStore, 'dispatch');

        render(
            <Provider store={testStore}>
                <BrowserRouter>
                    <SignUp />
                </BrowserRouter>
            </Provider>
        );

        const main = screen.getByRole('main');
        fillValidSignUpForm(main, { email: 'aaaa' });

        const signUpBtn = within(main).getByRole('button', { name: /^sign up$/i });
        fireEvent.click(signUpBtn);

        expect(within(main).getByRole('alert')).toHaveTextContent(
            'Please enter a valid email address (e.g. name@domain.com).'
        );
        expect(within(main).getByPlaceholderText(/email/i)).toHaveAttribute('aria-invalid', 'true');
        expect(dispatchSpy).not.toHaveBeenCalledWith(
            expect.objectContaining({ type: UserActionTypes.SIGN_UP_START })
        );
    });

    it('dispatches signUpStart with SENIOR role and full legalAcceptance by default when educator checkbox is unchecked', () => {
        const testStore = createTestStore();
        const dispatchSpy = vi.spyOn(testStore, 'dispatch');
        const onSubmitMock = vi.fn();

        render(
            <Provider store={testStore}>
                <BrowserRouter>
                    <SignUp onSubmitEmail={onSubmitMock} />
                </BrowserRouter>
            </Provider>
        );

        const main = screen.getByRole('main');
        fillValidSignUpForm(main, {
            firstName: 'Jan',
            lastName: 'Kowalski',
            email: 'newuser@example.com',
            countryLabel: 'Poland',
            isEducator: false,
            acceptTerms: true,
        });

        const signUpBtn = within(main).getByRole('button', { name: /^sign up$/i });
        fireEvent.click(signUpBtn);

        expect(onSubmitMock).toHaveBeenCalledWith('newuser@example.com');
        expect(dispatchSpy).toHaveBeenCalledWith({
            type: UserActionTypes.SIGN_UP_START,
            payload: {
                email: 'newuser@example.com',
                firstName: 'Jan',
                lastName: 'Kowalski',
                countryCode: 'PL',
                role: UserRoleEnum.SENIOR,
                legalAcceptance: {
                    accepted: true,
                    documentLocale: 'en',
                },
            },
        });
    });

    it('dispatches signUpStart with MENTOR role when educator checkbox is checked', () => {
        mockTolgeeLanguage = 'pl';
        const testStore = createTestStore();
        const dispatchSpy = vi.spyOn(testStore, 'dispatch');

        render(
            <Provider store={testStore}>
                <BrowserRouter>
                    <SignUp />
                </BrowserRouter>
            </Provider>
        );

        const main = screen.getByRole('main');
        fillValidSignUpForm(main, {
            firstName: 'Anna',
            lastName: 'Nowak',
            email: 'educator@example.com',
            countryLabel: 'Germany',
            isEducator: true,
            acceptTerms: true,
        });

        const signUpBtn = within(main).getByRole('button', { name: /^sign up$/i });
        fireEvent.click(signUpBtn);

        expect(dispatchSpy).toHaveBeenCalledWith({
            type: UserActionTypes.SIGN_UP_START,
            payload: {
                email: 'educator@example.com',
                firstName: 'Anna',
                lastName: 'Nowak',
                countryCode: 'DE',
                role: UserRoleEnum.MENTOR,
                legalAcceptance: {
                    accepted: true,
                    documentLocale: 'pl',
                },
            },
        });
    });

    it('navigates to /confirm when signUp succeeds (200)', async () => {
        const testStore = createTestStore();

        render(
            <Provider store={testStore}>
                <BrowserRouter>
                    <SignUp />
                </BrowserRouter>
            </Provider>
        );

        const main = screen.getByRole('main');
        fillValidSignUpForm(main);

        const signUpBtn = within(main).getByRole('button', { name: /^sign up$/i });
        fireEvent.click(signUpBtn);

        act(() => {
            testStore.dispatch(signUpSuccess('newuser@example.com'));
        });

        await waitFor(() => {
            expect(mockedNavigate).toHaveBeenCalledWith('/confirm');
        });
    });

    it('displays error message when signUp fails', async () => {
        const testStore = createTestStore();

        render(
            <Provider store={testStore}>
                <BrowserRouter>
                    <SignUp />
                </BrowserRouter>
            </Provider>
        );

        const main = screen.getByRole('main');
        fillValidSignUpForm(main, { email: 'existing@example.com' });

        const signUpBtn = within(main).getByRole('button', { name: /^sign up$/i });
        fireEvent.click(signUpBtn);

        act(() => {
            testStore.dispatch(signUpFailure('Account already exists'));
        });

        await waitFor(() => {
            expect(within(main).getByRole('alert')).toHaveTextContent('Account already exists');
        });
        expect(mockedNavigate).not.toHaveBeenCalledWith('/confirm');
    });

    it('redirects to landing page if user is already logged in', () => {
        const loggedInStore = createTestStore({
            currentUser: { _id: '123', email: 'logged@example.com' },
        });

        render(
            <Provider store={loggedInStore}>
                <BrowserRouter>
                    <SignUp />
                </BrowserRouter>
            </Provider>
        );

        expect(mockedNavigate).toHaveBeenCalledWith('/');
    });

    it('maps backend VALIDATION_ERROR and USER_EMAIL_EXIST to friendly messages', async () => {
        const testStore = createTestStore();

        render(
            <Provider store={testStore}>
                <BrowserRouter>
                    <SignUp />
                </BrowserRouter>
            </Provider>
        );

        const main = screen.getByRole('main');
        fillValidSignUpForm(main, { email: 'valid@example.com' });

        const signUpBtn = within(main).getByRole('button', { name: /^sign up$/i });
        fireEvent.click(signUpBtn);

        act(() => {
            testStore.dispatch(signUpFailure('VALIDATION_ERROR'));
        });
        await waitFor(() => {
            expect(within(main).getByRole('alert')).toHaveTextContent(
                'Please enter a valid email address (e.g. name@domain.com).'
            );
        });

        act(() => {
            testStore.dispatch(signUpFailure('USER_EMAIL_EXIST'));
        });
        await waitFor(() => {
            expect(within(main).getByRole('alert')).toHaveTextContent(
                'An account with this email address already exists. Try logging in.'
            );
        });
    });
});
