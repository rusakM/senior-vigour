import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import rootReducer from '../src/redux/root-reducer';
import Questionnaire from '../src/pages/questionnaire/questionnaire';
import * as legalHelpers from '../src/helpers/legalDocuments.functions';
import { PollActionTypes, type IPollState } from '../src/redux/poll/poll.types';
import { startPollFailure, startPollSuccess } from '../src/redux/poll/poll.actions';
import { UserRoleEnum, type IUser } from '../src/types/user';
import {
    PollStatusEnum,
    QuestionCategoryEnum,
    QuestionTypeEnum,
    type IPlayerPoll,
} from '../src/types/poll';
import { ConsentMethodEnum, GDPR_CONTACT_EMAIL } from '../src/types/rodo.contract';
import { constantsUrls } from '../src/helpers/constants';
import { INITIAL_STATE as POLL_INITIAL_STATE } from '../src/redux/poll/poll.reducer';

let mockIsMobile = false;
let mockTolgeeLanguage = 'en';

vi.mock('../src/helpers/responsiveContainers', () => ({
    useMobile: () => mockIsMobile,
}));

vi.mock('@tolgee/react', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@tolgee/react')>();
    return {
        ...actual,
        useTranslate: () => ({
            t: (_key: string, defaultValue?: string) => defaultValue || _key,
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

const createTestStore = (
    currentUser: Partial<IUser> | null = null,
    pollOverrides: Partial<IPollState> = {}
) => {
    return configureStore({
        reducer: rootReducer,
        preloadedState: {
            user: {
                currentUser: currentUser as IUser | null,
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

describe('Questionnaire (Self-Assessment) Page Component', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockIsMobile = false;
        mockTolgeeLanguage = 'en';
        localStorage.clear();
    });

    describe('Access Control', () => {
        it('redirects unauthenticated user (currentUser === null) to sign-in page', () => {
            const store = createTestStore(null);

            const { container } = render(
                <Provider store={store}>
                    <BrowserRouter>
                        <Questionnaire />
                    </BrowserRouter>
                </Provider>
            );

            expect(mockedNavigate).toHaveBeenCalledWith(constantsUrls.LandingPage.signIn, {
                replace: true,
            });
            expect(container).toBeEmptyDOMElement();
        });
    });

    describe('MENTOR Role Flow (Single-Screen Participant Details & Educator Consent)', () => {
        const mentorUser: Partial<IUser> = {
            _id: 'user-mentor-1',
            email: 'mentor@example.com',
            firstName: 'Mentor',
            lastName: 'User',
            role: UserRoleEnum.MENTOR,
        };

        it('renders single-screen form from top to bottom with empty autoComplete="off" inputs, RODO clauses, unchecked checkboxes, unselected radios, and only Start/Back buttons', () => {
            const store = createTestStore(mentorUser);

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            expect(mockedNavigate).not.toHaveBeenCalled();

            // Participant details inputs visible immediately at top
            const firstNameInput = screen.getByPlaceholderText('First name');
            const lastNameInput = screen.getByPlaceholderText('Last name');
            expect(firstNameInput).toHaveValue('');
            expect(lastNameInput).toHaveValue('');
            expect(firstNameInput).toHaveAttribute('autocomplete', 'off');
            expect(lastNameInput).toHaveAttribute('autocomplete', 'off');

            expect(screen.getByTestId('educator-enter-data-hint')).toHaveTextContent(
                /before entering details, provide the participant with the data protection notice/i
            );

            // Read-aloud notice with unified GDPR contact email
            const readAloud = screen.getByTestId('educator-read-aloud-notice');
            expect(readAloud).toHaveTextContent(GDPR_CONTACT_EMAIL);
            expect(readAloud).toHaveTextContent('gdpr@seniorvigour-platform.eu');

            // Controller / purpose / retention clause with inline links
            const clauseSummary = screen.getByTestId('educator-clause-summary');
            expect(clauseSummary).toHaveTextContent('Stowarzyszenie EuroLider');
            expect(clauseSummary).toHaveTextContent('5 years');
            expect(screen.getByTestId('educator-data-notice-link')).toHaveAttribute(
                'data-a11y-link',
                'true'
            );
            expect(screen.getByTestId('rodo-preview-privacy-policy')).toHaveAttribute(
                'data-a11y-link',
                'true'
            );

            // Two unchecked educator confirmation checkboxes
            const checkboxes = screen.getAllByRole('checkbox');
            expect(checkboxes).toHaveLength(2);
            expect(checkboxes[0]).toHaveAttribute('id', 'educatorConsentInfoConfirmed');
            expect(checkboxes[1]).toHaveAttribute(
                'id',
                'educatorConsentExplicitConfirmed'
            );
            expect(checkboxes[0]).not.toBeChecked();
            expect(checkboxes[1]).not.toBeChecked();

            // Unselected consent method radiogroup
            expect(screen.getByRole('radiogroup')).toBeInTheDocument();
            const oralRadio = screen.getByRole('radio', {
                name: 'Explicit oral statement',
            });
            const paperRadio = screen.getByRole('radio', {
                name: 'Signed paper statement',
            });
            expect(oralRadio).not.toBeChecked();
            expect(paperRadio).not.toBeChecked();

            // Exclusively Start and Back action buttons at bottom
            const startBtn = screen.getByTestId('educator-start-button');
            const backBtn = screen.getByTestId('educator-back-button');
            expect(startBtn).toHaveTextContent('Start');
            expect(backBtn).toHaveTextContent('Back');
            expect(
                screen.queryByTestId('questionnaire-introduction')
            ).not.toBeInTheDocument();
        });

        it('validates participant names (including whitespace-only), both checkboxes, and consent method near their fields', () => {
            const store = createTestStore(mentorUser);
            const dispatchSpy = vi.spyOn(store, 'dispatch');

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            // Submitting completely empty form shows errors in all 3 sections
            fireEvent.click(screen.getByTestId('educator-start-button'));
            expect(screen.getByTestId('senior-details-name-error')).toHaveAttribute(
                'role',
                'alert'
            );
            expect(screen.getByTestId('educator-attestation-error')).toHaveAttribute(
                'role',
                'alert'
            );
            expect(screen.getByTestId('educator-method-error')).toHaveAttribute(
                'role',
                'alert'
            );
            expect(dispatchSpy).not.toHaveBeenCalled();

            // Whitespace-only names remain invalid
            fireEvent.change(screen.getByPlaceholderText('First name'), {
                target: { value: '   ' },
            });
            fireEvent.change(screen.getByPlaceholderText('Last name'), {
                target: { value: '  ' },
            });
            fireEvent.click(screen.getByRole('radio', { name: 'Explicit oral statement' }));
            expect(screen.queryByTestId('educator-method-error')).not.toBeInTheDocument();

            // Checking only first checkbox is insufficient
            const [infoCheckbox, explicitCheckbox] = screen.getAllByRole('checkbox');
            fireEvent.click(infoCheckbox);
            fireEvent.click(screen.getByTestId('educator-start-button'));
            expect(screen.getByTestId('senior-details-name-error')).toBeInTheDocument();
            expect(screen.getByTestId('educator-attestation-error')).toBeInTheDocument();

            // Checking only second checkbox (with first unchecked) is also insufficient
            fireEvent.click(infoCheckbox); // uncheck first
            fireEvent.click(explicitCheckbox); // check second
            fireEvent.click(screen.getByTestId('educator-start-button'));
            expect(screen.getByTestId('educator-attestation-error')).toBeInTheDocument();

            // Checking both clears attestation error
            fireEvent.click(infoCheckbox);
            expect(
                screen.queryByTestId('educator-attestation-error')
            ).not.toBeInTheDocument();
            expect(dispatchSpy).not.toHaveBeenCalled();
        });

        it('skips QuestionnaireIntroduction on Start, dispatches START_POLL_START once with trimmed details and consent, and transitions directly to Question 1', () => {
            mockTolgeeLanguage = 'pl-PL';
            const store = createTestStore(mentorUser);
            const dispatchSpy = vi.spyOn(store, 'dispatch');
            const handleSeniorDetailsSubmit = vi.fn();
            const handleStartTest = vi.fn();

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire
                            onSubmitSeniorDetails={handleSeniorDetailsSubmit}
                            onStartTest={handleStartTest}
                        />
                    </MemoryRouter>
                </Provider>
            );

            fireEvent.change(screen.getByPlaceholderText('First name'), {
                target: { value: '  Anna  ' },
            });
            fireEvent.change(screen.getByPlaceholderText('Last name'), {
                target: { value: '  Kowalska  ' },
            });

            // Typing never dispatches to Redux prematurely
            expect(dispatchSpy).not.toHaveBeenCalled();

            const [infoCheckbox, explicitCheckbox] = screen.getAllByRole('checkbox');
            fireEvent.click(infoCheckbox);
            fireEvent.click(explicitCheckbox);
            fireEvent.click(screen.getByRole('radio', { name: 'Explicit oral statement' }));

            fireEvent.click(screen.getByTestId('educator-start-button'));

            const expectedPayload = {
                firstName: 'Anna',
                lastName: 'Kowalska',
                consent: {
                    accepted: true,
                    method: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                    language: 'pl',
                },
            };

            expect(handleSeniorDetailsSubmit).toHaveBeenCalledWith(expectedPayload);
            expect(handleStartTest).toHaveBeenCalledTimes(1);
            expect(dispatchSpy).toHaveBeenCalledTimes(1);
            expect(dispatchSpy).toHaveBeenCalledWith({
                type: PollActionTypes.START_POLL_START,
                payload: expectedPayload,
            });
            expect(
                screen.queryByTestId('questionnaire-introduction')
            ).not.toBeInTheDocument();

            // Simulate startPollSuccess -> immediately renders Question 1
            act(() => {
                store.dispatch(
                    startPollSuccess({
                        activePoll: {
                            _id: 'poll-mentor-1',
                            playerId: 'user-mentor-1',
                            firstName: 'Anna',
                            lastName: 'Kowalska',
                            status: PollStatusEnum.STARTED,
                        },
                        questions: [
                            {
                                questionNumber: 1,
                                category: QuestionCategoryEnum.MENTAL_HEALTH,
                                type: QuestionTypeEnum.TRUE_FALSE,
                                question: 'Question 1 for Anna?',
                                answers: ['True', 'False'],
                                correctAnswer: '0',
                            },
                        ],
                    })
                );
            });

            expect(
                screen.queryByTestId('senior-details-form-page')
            ).not.toBeInTheDocument();
            expect(
                screen.queryByTestId('questionnaire-introduction')
            ).not.toBeInTheDocument();
            expect(
                screen.getByRole('heading', { name: 'Question 1 for Anna?' })
            ).toBeInTheDocument();
            expect(
                screen.getByTestId('questionnaire-question-counter')
            ).toHaveTextContent('QUESTION 1 of 1');
        });

        it('resets both consent checkboxes, radio selection, paper reference, and consent errors when First name or Last name is edited', () => {
            const store = createTestStore(mentorUser);

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            const firstNameInput = screen.getByPlaceholderText('First name');
            const lastNameInput = screen.getByPlaceholderText('Last name');

            fireEvent.change(firstNameInput, { target: { value: 'Anna' } });
            fireEvent.change(lastNameInput, { target: { value: 'Nowak' } });

            const [infoCheckbox, explicitCheckbox] = screen.getAllByRole('checkbox');
            const paperRadio = screen.getByRole('radio', {
                name: 'Signed paper statement',
            });

            fireEvent.click(infoCheckbox);
            fireEvent.click(explicitCheckbox);
            fireEvent.click(paperRadio);
            fireEvent.change(screen.getByLabelText(/Paper statement reference/i), {
                target: { value: 'Form-01' },
            });

            expect(infoCheckbox).toBeChecked();
            expect(explicitCheckbox).toBeChecked();
            expect(paperRadio).toBeChecked();

            // Editing First name resets consent selections
            fireEvent.change(firstNameInput, { target: { value: 'Maria' } });
            expect(infoCheckbox).not.toBeChecked();
            expect(explicitCheckbox).not.toBeChecked();
            expect(paperRadio).not.toBeChecked();
            expect(
                screen.queryByLabelText(/Paper statement reference/i)
            ).not.toBeInTheDocument();

            // Re-select and test editing Last name also resets consent selections
            fireEvent.click(infoCheckbox);
            fireEvent.click(explicitCheckbox);
            fireEvent.click(screen.getByRole('radio', { name: 'Explicit oral statement' }));

            fireEvent.change(lastNameInput, { target: { value: 'Kowalska' } });
            expect(infoCheckbox).not.toBeChecked();
            expect(explicitCheckbox).not.toBeChecked();
            expect(
                screen.getByRole('radio', { name: 'Explicit oral statement' })
            ).not.toBeChecked();
        });

        it('opens Data processing notice modal (with Print) and Privacy Policy modal (with EN fallback, download, and Print) without losing form state', async () => {
            mockTolgeeLanguage = 'es';
            const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
            const downloadSpy = vi
                .spyOn(legalHelpers, 'downloadLegalDocument')
                .mockImplementation(() => {});
            const store = createTestStore(mentorUser);

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            fireEvent.change(screen.getByPlaceholderText('First name'), {
                target: { value: 'Jan' },
            });
            fireEvent.change(screen.getByPlaceholderText('Last name'), {
                target: { value: 'Nowak' },
            });
            const [infoCheckbox, explicitCheckbox] = screen.getAllByRole('checkbox');
            fireEvent.click(infoCheckbox);
            fireEvent.click(explicitCheckbox);
            fireEvent.click(screen.getByRole('radio', { name: 'Explicit oral statement' }));

            // Open Data processing notice modal, print, and close
            fireEvent.click(screen.getByTestId('educator-data-notice-link'));
            const noticeModal = screen.getByTestId('educator-data-notice-modal');
            expect(noticeModal).toHaveAttribute('role', 'dialog');
            expect(noticeModal).toHaveAttribute('aria-modal', 'true');
            expect(noticeModal).toHaveTextContent('Stowarzyszenie EuroLider');
            expect(noticeModal).toHaveTextContent('5 years');
            expect(noticeModal).toHaveTextContent(GDPR_CONTACT_EMAIL);

            fireEvent.click(screen.getByTestId('educator-print-notice-button'));
            expect(printSpy).toHaveBeenCalledTimes(1);

            fireEvent.click(screen.getByTestId('educator-notice-modal-close'));
            expect(
                screen.queryByTestId('educator-data-notice-modal')
            ).not.toBeInTheDocument();

            // Open Privacy Policy PDF modal -> trigger EN fallback -> Print -> Download -> Close
            fireEvent.click(screen.getByTestId('rodo-preview-privacy-policy'));
            await screen.findByTestId('legal-modal');
            fireEvent.click(screen.getByTestId('mock-trigger-load-error'));
            expect(screen.getByTestId('legal-modal-fallback-banner')).toBeInTheDocument();

            fireEvent.click(screen.getByTestId('legal-modal-print'));
            expect(printSpy).toHaveBeenCalledTimes(2);

            fireEvent.click(screen.getByTestId('legal-modal-download'));
            expect(downloadSpy).toHaveBeenCalledWith(
                '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_en.pdf',
                'SeniorVigour_Privacy_Policy_en.pdf'
            );

            fireEvent.click(screen.getByTestId('legal-modal-close'));
            expect(screen.getByTestId('rodo-fallback-warning')).toHaveAttribute(
                'role',
                'status'
            );

            // All entered fields and consent confirmations were preserved
            expect(screen.getByPlaceholderText('First name')).toHaveValue('Jan');
            expect(screen.getByPlaceholderText('Last name')).toHaveValue('Nowak');
            expect(infoCheckbox).toBeChecked();
            expect(explicitCheckbox).toBeChecked();
            expect(
                screen.getByRole('radio', { name: 'Explicit oral statement' })
            ).toBeChecked();

            printSpy.mockRestore();
        });

        it('clears form state, dispatches RESET_POLL_STATE, and navigates to /materials when Back is clicked', () => {
            const store = createTestStore(mentorUser);
            const dispatchSpy = vi.spyOn(store, 'dispatch');

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            const firstNameInput = screen.getByPlaceholderText('First name');
            fireEvent.change(firstNameInput, { target: { value: 'Anna' } });
            const [infoCheckbox] = screen.getAllByRole('checkbox');
            fireEvent.click(infoCheckbox);

            fireEvent.click(screen.getByTestId('educator-back-button'));

            expect(firstNameInput).toHaveValue('');
            expect(infoCheckbox).not.toBeChecked();
            expect(dispatchSpy).toHaveBeenCalledWith({
                type: PollActionTypes.RESET_POLL_STATE,
            });
            expect(dispatchSpy).not.toHaveBeenCalledWith(
                expect.objectContaining({
                    type: PollActionTypes.START_POLL_START,
                })
            );
            expect(mockedNavigate).toHaveBeenCalledWith(constantsUrls.Main.materials);
        });

        it('shows optional paperDocumentReference text input (no file upload) for Signed paper statement and forwards payload on Start', () => {
            const store = createTestStore(mentorUser);
            const dispatchSpy = vi.spyOn(store, 'dispatch');

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            expect(
                screen.queryByLabelText(/Paper statement reference/i)
            ).not.toBeInTheDocument();

            fireEvent.change(screen.getByPlaceholderText('First name'), {
                target: { value: 'Jan' },
            });
            fireEvent.change(screen.getByPlaceholderText('Last name'), {
                target: { value: 'Nowak' },
            });

            const [infoCheckbox, explicitCheckbox] = screen.getAllByRole('checkbox');
            fireEvent.click(infoCheckbox);
            fireEvent.click(explicitCheckbox);
            fireEvent.click(
                screen.getByRole('radio', { name: 'Signed paper statement' })
            );

            const paperRefInput = screen.getByLabelText(/Paper statement reference/i);
            expect(paperRefInput).toHaveAttribute('type', 'text');
            expect(document.querySelector('input[type="file"]')).toBeNull();

            fireEvent.change(paperRefInput, { target: { value: '  Binder-2026-07  ' } });
            fireEvent.click(screen.getByTestId('educator-start-button'));

            expect(dispatchSpy).toHaveBeenCalledWith({
                type: PollActionTypes.START_POLL_START,
                payload: {
                    firstName: 'Jan',
                    lastName: 'Nowak',
                    consent: {
                        accepted: true,
                        method: ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT,
                        language: 'en',
                        paperDocumentReference: 'Binder-2026-07',
                    },
                },
            });
        });

        it('disables Start and Back while isStartingPoll is true and displays educator-start-error without losing form values', () => {
            const store = createTestStore(mentorUser, {
                isStartingPoll: true,
            });
            const dispatchSpy = vi.spyOn(store, 'dispatch');

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            fireEvent.change(screen.getByPlaceholderText('First name'), {
                target: { value: 'Jan' },
            });
            fireEvent.change(screen.getByPlaceholderText('Last name'), {
                target: { value: 'Nowak' },
            });
            const [infoCheckbox, explicitCheckbox] = screen.getAllByRole('checkbox');
            fireEvent.click(infoCheckbox);
            fireEvent.click(explicitCheckbox);
            fireEvent.click(screen.getByRole('radio', { name: 'Explicit oral statement' }));

            const startBtn = screen.getByTestId('educator-start-button');
            const backBtn = screen.getByTestId('educator-back-button');
            expect(startBtn).toBeDisabled();
            expect(backBtn).toBeDisabled();

            // Clicking disabled / submitting while starting does not dispatch START_POLL_START
            fireEvent.click(startBtn);
            fireEvent.submit(startBtn.closest('form')!);
            expect(dispatchSpy).not.toHaveBeenCalled();

            // Simulate API error returned in store -> error shown, form values preserved
            act(() => {
                store.dispatch(startPollFailure('Consent verification failed.'));
            });

            const errorAlert = screen.getByTestId('educator-start-error');
            expect(errorAlert).toHaveAttribute('role', 'alert');
            expect(errorAlert).toHaveTextContent('Consent verification failed.');
            expect(screen.getByPlaceholderText('First name')).toHaveValue('Jan');
            expect(screen.getByPlaceholderText('Last name')).toHaveValue('Nowak');
            expect(screen.getAllByRole('checkbox')[0]).toBeChecked();
            expect(screen.getAllByRole('checkbox')[1]).toBeChecked();
        });
    });

    describe('SENIOR Role Flow & Questionnaire Introduction Screen', () => {
        const seniorUser: Partial<IUser> = {
            _id: 'user-senior-1',
            email: 'senior@example.com',
            firstName: 'Senior',
            lastName: 'User',
            role: UserRoleEnum.SENIOR,
        };

        it('skips Senior Details Form and directly renders Questionnaire Introduction with RODO notice and unchecked consent checkbox for SENIOR user', () => {
            const store = createTestStore(seniorUser);

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            expect(
                screen.queryByRole('heading', { name: "Enter the senior's details" })
            ).not.toBeInTheDocument();

            // QuestionnaireHeader elements
            expect(
                screen.getByRole('heading', { name: 'Introduction' })
            ).toBeInTheDocument();
            expect(screen.getByTestId('questionnaire-quit-button')).toHaveTextContent(
                'QUIT TEST'
            );
            expect(
                screen.queryByTestId('questionnaire-progress-bar')
            ).not.toBeInTheDocument();

            // Universal content container & QuestionnaireIntroduction elements
            expect(
                screen.getByTestId('questionnaire-content-container')
            ).toBeInTheDocument();
            expect(
                screen.getByRole('heading', { name: 'Discover Your Learning Needs' })
            ).toBeInTheDocument();
            expect(
                screen.getByText(
                    'Complete the diagnostic test to identify which areas of knowledge may be most relevant to you. Based on your answers, the platform will suggest a suitable educational path.'
                )
            ).toBeInTheDocument();

            const intro = screen.getByTestId('questionnaire-introduction');
            const introItems = intro.querySelectorAll(':scope > ul > li');
            expect(introItems).toHaveLength(3);
            expect(introItems[0]).toHaveTextContent('60 questions and activities');
            expect(introItems[1]).toHaveTextContent(
                '6 areas of everyday well-being and development'
            );
            expect(introItems[2]).toHaveTextContent(
                'Personalized educational path based on your answers'
            );

            // RODO notice & explicit consent checkbox
            const rodoPanel = screen.getByTestId('rodo-notice-panel');
            expect(rodoPanel).toBeInTheDocument();
            expect(rodoPanel).toHaveTextContent('Privacy Notice & Explicit Consent');
            expect(rodoPanel).toHaveTextContent(/Purpose:/i);
            expect(rodoPanel).toHaveTextContent(/Scope of data:/i);
            expect(rodoPanel).toHaveTextContent(/Data controller & voluntariness:/i);
            expect(rodoPanel).toHaveTextContent(
                /Do not accept documents in a language you do not understand/i
            );

            const consentCheckbox = screen.getByRole('checkbox');
            expect(consentCheckbox).toHaveAttribute('id', 'selfAssessmentConsent');
            expect(consentCheckbox).not.toBeChecked();

            expect(screen.getByTestId('questionnaire-start-button')).toHaveTextContent(
                'Discover Your Learning Needs'
            );
            expect(screen.getByTestId('questionnaire-decline-button')).toHaveTextContent(
                'Decline and go back'
            );
        });

        it('navigates to materials page when QUIT TEST button in QuestionnaireHeader is clicked', () => {
            const store = createTestStore(seniorUser);

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            const quitBtn = screen.getByTestId('questionnaire-quit-button');
            fireEvent.click(quitBtn);

            expect(mockedNavigate).toHaveBeenCalledWith(constantsUrls.Main.materials);
        });

        it('blocks start and shows consent-validation-error alert when clicking Start without checking consent', () => {
            const store = createTestStore(seniorUser);
            const dispatchSpy = vi.spyOn(store, 'dispatch');
            const handleStartTest = vi.fn();

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire onStartTest={handleStartTest} />
                    </MemoryRouter>
                </Provider>
            );

            const startBtn = screen.getByTestId('questionnaire-start-button');
            fireEvent.click(startBtn);

            expect(handleStartTest).not.toHaveBeenCalled();
            expect(dispatchSpy).not.toHaveBeenCalled();

            const alert = screen.getByTestId('consent-validation-error');
            expect(alert).toHaveAttribute('role', 'alert');
            expect(alert).toHaveTextContent(
                'Please check the explicit consent box above before starting the self-assessment.'
            );

            // Checking consent clears the validation alert
            fireEvent.click(screen.getByRole('checkbox'));
            expect(screen.queryByTestId('consent-validation-error')).not.toBeInTheDocument();
        });

        it('allows Start after checking consent, calls onStartTest, and dispatches startPollStart with SENIOR_SELF_CHECKBOX consent', () => {
            mockTolgeeLanguage = 'pl-PL';
            const store = createTestStore(seniorUser);
            const dispatchSpy = vi.spyOn(store, 'dispatch');
            const handleStartTest = vi.fn();

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire onStartTest={handleStartTest} />
                    </MemoryRouter>
                </Provider>
            );

            const consentCheckbox = screen.getByRole('checkbox');
            fireEvent.click(consentCheckbox);
            expect(consentCheckbox).toBeChecked();

            const startBtn = screen.getByTestId('questionnaire-start-button');
            fireEvent.click(startBtn);

            expect(handleStartTest).toHaveBeenCalledTimes(1);
            expect(dispatchSpy).toHaveBeenCalledWith({
                type: PollActionTypes.START_POLL_START,
                payload: {
                    consent: {
                        accepted: true,
                        method: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
                        language: 'pl',
                    },
                },
            });
        });

        it('handles clicking start button safely when onStartTest callback is not provided', () => {
            const store = createTestStore(seniorUser);

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            fireEvent.click(screen.getByRole('checkbox'));
            const startBtn = screen.getByTestId('questionnaire-start-button');
            expect(() => {
                fireEvent.click(startBtn);
            }).not.toThrow();
        });

        it('calls resetPollState and navigates to /materials without dispatching startPollStart when Decline button is clicked', () => {
            const store = createTestStore(seniorUser);
            const dispatchSpy = vi.spyOn(store, 'dispatch');

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            fireEvent.click(screen.getByTestId('questionnaire-decline-button'));

            expect(dispatchSpy).toHaveBeenCalledWith({
                type: PollActionTypes.RESET_POLL_STATE,
            });
            expect(dispatchSpy).not.toHaveBeenCalledWith(
                expect.objectContaining({
                    type: PollActionTypes.START_POLL_START,
                })
            );
            expect(mockedNavigate).toHaveBeenCalledWith(constantsUrls.Main.materials);
        });

        it('opens Privacy Policy and Terms modals, displays EN fallback warning in non-EN locale, downloads PDF, and preserves checkbox state', async () => {
            mockTolgeeLanguage = 'es';
            const downloadSpy = vi
                .spyOn(legalHelpers, 'downloadLegalDocument')
                .mockImplementation(() => {});
            const store = createTestStore(seniorUser);

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            const consentCheckbox = screen.getByRole('checkbox');
            fireEvent.click(consentCheckbox);
            expect(consentCheckbox).toBeChecked();

            const previewPrivacyLink = screen.getByTestId('rodo-preview-privacy-policy');
            const previewTermsLink = screen.getByTestId('rodo-preview-terms');
            expect(previewPrivacyLink).toHaveAttribute('data-a11y-link', 'true');
            expect(previewTermsLink).toHaveAttribute('data-a11y-link', 'true');

            // Open Privacy Policy modal -> load error triggers EN fallback
            fireEvent.click(previewPrivacyLink);
            const dialog = await screen.findByRole('dialog');
            expect(dialog).toBeInTheDocument();
            expect(screen.getByTestId('mock-legal-pdf-document')).toHaveAttribute(
                'data-file',
                '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_es.pdf'
            );

            fireEvent.click(screen.getByTestId('mock-trigger-load-error'));
            expect(screen.getByTestId('legal-modal-fallback-banner')).toBeInTheDocument();
            expect(screen.getByTestId('mock-legal-pdf-document')).toHaveAttribute(
                'data-file',
                '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_en.pdf'
            );

            fireEvent.click(screen.getByTestId('legal-modal-close'));
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

            // Extra fallback warning banner is shown on the consent panel
            const fallbackWarning = screen.getByTestId('rodo-fallback-warning');
            expect(fallbackWarning).toHaveAttribute('role', 'status');
            expect(fallbackWarning).toHaveTextContent(
                'The full document was opened in English because a translation in your selected language is unavailable. Proceed only if you understand its content.'
            );

            // Open Terms of Use modal
            fireEvent.click(previewTermsLink);
            await screen.findByRole('dialog');
            expect(screen.getByTestId('mock-legal-pdf-document')).toHaveAttribute(
                'data-file',
                '/cdn/legal/terms-of-use/SeniorVigour_Terms_of_Use_es.pdf'
            );
            fireEvent.click(screen.getByTestId('legal-modal-close'));

            // Download buttons trigger downloadLegalDocument (with EN fallback after fallback observed)
            fireEvent.click(screen.getByTestId('rodo-download-privacy-policy'));
            expect(downloadSpy).toHaveBeenCalledWith(
                '/cdn/legal/privacy-policy/SeniorVigour_Privacy_Policy_en.pdf',
                'SeniorVigour_Privacy_Policy_en.pdf'
            );

            fireEvent.click(screen.getByTestId('rodo-download-terms'));
            expect(downloadSpy).toHaveBeenCalledWith(
                '/cdn/legal/terms-of-use/SeniorVigour_Terms_of_Use_en.pdf',
                'SeniorVigour_Terms_of_Use_en.pdf'
            );

            // Checkbox state was preserved across modal opens and downloads
            expect(consentCheckbox).toBeChecked();
        });

        it('renders start-poll-error alert when poll.error is set and keeps user on intro screen', () => {
            const store = createTestStore(seniorUser, {
                error: 'Consent is required to start the assessment.',
            });

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            expect(screen.getByTestId('questionnaire-introduction')).toBeInTheDocument();
            const errorAlert = screen.getByTestId('start-poll-error');
            expect(errorAlert).toHaveAttribute('role', 'alert');
            expect(errorAlert).toHaveTextContent(
                'Consent is required to start the assessment.'
            );
        });

        it('disables start button while poll is starting', () => {
            const store = createTestStore(seniorUser, {
                isStartingPoll: true,
            });

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            expect(screen.getByTestId('questionnaire-start-button')).toBeDisabled();
        });

        it('renders properly in mobile layout mode', () => {
            mockIsMobile = true;
            const store = createTestStore(seniorUser);

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            expect(
                screen.getByRole('heading', { name: 'Introduction' })
            ).toBeInTheDocument();
            expect(
                screen.getByRole('heading', { name: 'Discover Your Learning Needs' })
            ).toBeInTheDocument();
            expect(screen.getByTestId('rodo-notice-panel')).toBeInTheDocument();
        });
    });

    describe('Resetting Completed Poll Session', () => {
        const seniorUser: Partial<IUser> = {
            _id: 'user-senior-1',
            email: 'senior@example.com',
            firstName: 'Senior',
            lastName: 'User',
            role: UserRoleEnum.SENIOR,
        };

        const finishedPoll: IPlayerPoll = {
            _id: 'poll-completed-999',
            playerId: 'user-senior-1',
            firstName: 'Senior',
            lastName: 'User',
            status: PollStatusEnum.FINISHED,
            score: 8,
            categoryScores: [],
            answers: [],
        };

        it('clears completed poll and renders introduction with unchecked consent checkbox for a 2nd assessment', () => {
            const store = createTestStore(seniorUser, {
                activePoll: finishedPoll,
                currentQuestionIndex: 2,
            });

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            // Must NOT redirect to pollResults
            expect(mockedNavigate).not.toHaveBeenCalled();

            // activePoll in store is cleared
            expect(store.getState().poll.activePoll).toBeNull();
            expect(store.getState().poll.currentQuestionIndex).toBe(0);

            // Introduction is rendered with unchecked consent checkbox
            expect(
                screen.getByRole('heading', { name: 'Discover Your Learning Needs' })
            ).toBeInTheDocument();
            expect(screen.getByRole('checkbox')).not.toBeChecked();
        });

        it('clears completed poll and renders fresh single-screen Educator form for MENTOR when visited with existing FINISHED poll', () => {
            const mentorUser: IUser = {
                _id: 'user-mentor-1',
                email: 'mentor@example.com',
                firstName: 'Mentor',
                lastName: 'User',
                role: UserRoleEnum.MENTOR,
            };

            const store = createTestStore(mentorUser, {
                activePoll: finishedPoll,
                seniorDetails: {
                    firstName: 'Jan',
                    lastName: 'Kowalski',
                    consent: {
                        accepted: true,
                        method: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                        language: 'en',
                    },
                },
                currentQuestionIndex: 5,
            });

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            // Must NOT redirect
            expect(mockedNavigate).not.toHaveBeenCalled();

            // activePoll and seniorDetails in store are cleared
            expect(store.getState().poll.activePoll).toBeNull();
            expect(store.getState().poll.seniorDetails).toBeNull();

            // Fresh single-screen Educator form is rendered with empty fields and unchecked confirmations
            expect(screen.getByPlaceholderText('First name')).toHaveValue('');
            expect(screen.getByPlaceholderText('Last name')).toHaveValue('');
            expect(screen.getByTestId('educator-read-aloud-notice')).toBeInTheDocument();
            expect(
                screen.getByRole('radio', { name: 'Explicit oral statement' })
            ).not.toBeChecked();
            expect(
                screen.getByRole('radio', { name: 'Signed paper statement' })
            ).not.toBeChecked();
            const checkboxes = screen.getAllByRole('checkbox');
            expect(checkboxes).toHaveLength(2);
            expect(checkboxes[0]).not.toBeChecked();
            expect(checkboxes[1]).not.toBeChecked();
        });
    });
});
