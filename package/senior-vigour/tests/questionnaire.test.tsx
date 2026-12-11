import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import rootReducer from '../src/redux/root-reducer';
import Questionnaire from '../src/pages/questionnaire/questionnaire';
import * as legalHelpers from '../src/helpers/legalDocuments.functions';
import { PollActionTypes, type IPollState } from '../src/redux/poll/poll.types';
import { UserRoleEnum, type IUser } from '../src/types/user';
import { PollStatusEnum, type IPlayerPoll } from '../src/types/poll';
import { ConsentMethodEnum } from '../src/types/rodo.contract';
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

    describe('MENTOR Role Flow (Senior Details Form -> Introduction)', () => {
        const mentorUser: Partial<IUser> = {
            _id: 'user-mentor-1',
            email: 'mentor@example.com',
            firstName: 'Mentor',
            lastName: 'User',
            role: UserRoleEnum.MENTOR,
        };

        it('initially renders Senior Details Form for MENTOR user', () => {
            const store = createTestStore(mentorUser);

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            expect(mockedNavigate).not.toHaveBeenCalled();

            expect(
                screen.getByRole('heading', {
                    name: "Enter the senior's details",
                })
            ).toBeInTheDocument();

            expect(screen.getByPlaceholderText('First name')).toBeInTheDocument();
            expect(screen.getByPlaceholderText('Last name')).toBeInTheDocument();
            expect(screen.getByRole('textbox', { name: 'First name' })).toBeInTheDocument();
            expect(screen.getByRole('textbox', { name: 'Last name' })).toBeInTheDocument();
            expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
            expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
        });

        it('shows validation error when submitting empty senior details and clears error on input', () => {
            const store = createTestStore(mentorUser);

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            const confirmBtn = screen.getByRole('button', { name: 'Confirm' });
            fireEvent.click(confirmBtn);

            expect(screen.getByRole('alert')).toHaveTextContent(
                'Please fill in all fields to proceed.'
            );

            // Typing clears validation error
            const nameInput = screen.getByPlaceholderText('First name');
            fireEvent.change(nameInput, { target: { value: 'Jan' } });

            expect(screen.queryByRole('alert')).not.toBeInTheDocument();

            // Submitting with only first name still triggers validation error
            fireEvent.click(confirmBtn);
            expect(screen.getByRole('alert')).toBeInTheDocument();
        });

        it('navigates to materials page when Back button is clicked on Senior Details Form', () => {
            const store = createTestStore(mentorUser);

            render(
                <Provider store={store}>
                    <MemoryRouter initialEntries={[constantsUrls.Main.diagnosticTest]}>
                        <Questionnaire />
                    </MemoryRouter>
                </Provider>
            );

            const backBtn = screen.getByRole('button', { name: 'Back' });
            fireEvent.click(backBtn);

            expect(mockedNavigate).toHaveBeenCalledWith(constantsUrls.Main.materials);
        });

        it('transitions to Questionnaire Introduction screen without senior self-consent checkbox and starts poll for MENTOR', () => {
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

            fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

            expect(handleSeniorDetailsSubmit).toHaveBeenCalledWith({
                firstName: 'Anna',
                lastName: 'Kowalska',
            });

            // Now on the Questionnaire Introduction screen (Mentor flow stays without Etap 3 self-consent)
            expect(
                screen.queryByRole('heading', { name: "Enter the senior's details" })
            ).not.toBeInTheDocument();
            expect(
                screen.getByRole('heading', { name: 'Introduction' })
            ).toBeInTheDocument();
            expect(
                screen.getByRole('heading', { name: 'Discover Your Learning Needs' })
            ).toBeInTheDocument();
            expect(screen.queryByTestId('rodo-notice-panel')).not.toBeInTheDocument();
            expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();

            fireEvent.click(screen.getByTestId('questionnaire-start-button'));
            expect(handleStartTest).toHaveBeenCalledTimes(1);
            expect(dispatchSpy).toHaveBeenCalledWith({
                type: PollActionTypes.START_POLL_START,
                payload: {
                    firstName: 'Anna',
                    lastName: 'Kowalska',
                },
            });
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

        it('clears completed poll and renders senior details form for MENTOR when visited with existing FINISHED poll', () => {
            const mentorUser: IUser = {
                _id: 'user-mentor-1',
                email: 'mentor@example.com',
                firstName: 'Mentor',
                lastName: 'User',
                role: UserRoleEnum.MENTOR,
            };

            const store = createTestStore(mentorUser, {
                activePoll: finishedPoll,
                seniorDetails: { firstName: 'Jan', lastName: 'Kowalski' },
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

            // Senior details form is rendered
            expect(
                screen.getByRole('heading', {
                    name: "Enter the senior's details",
                })
            ).toBeInTheDocument();
        });
    });
});
