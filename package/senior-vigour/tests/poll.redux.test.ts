import { describe, it, expect } from 'vitest';
import { call, put } from 'redux-saga/effects';
import * as actions from '../src/redux/poll/poll.actions';
import pollReducer, { INITIAL_STATE } from '../src/redux/poll/poll.reducer';
import { PollActionTypes, type IPollState } from '../src/redux/poll/poll.types';
import { UserActionTypes } from '../src/redux/user/user.types';
import * as selectors from '../src/redux/poll/poll.selectors';
import {
    startPoll,
    fetchQuestions,
    fetchPlayerPoll,
    fetchPlayerPolls,
    submitAnswer,
    fetchMyConsents,
    withdrawConsent,
} from '../src/redux/poll/poll.sagas';
import * as Api from '../src/api/index';
import type { RootState } from '../src/redux/store.types';
import {
    type IPlayerPoll,
    type IQuestion,
    PollStatusEnum,
    QuestionCategoryEnum,
    QuestionTypeEnum,
} from '../src/types/poll';
import {
    ConsentMethodEnum,
    ConsentStatusEnum,
    type ConsentSummaryItem,
} from '../src/types/rodo.contract';
import { constantsUrls } from '../src/helpers/constants';

const mockQuestions: IQuestion[] = [
    {
        _id: 'q-1',
        questionNumber: 1,
        category: QuestionCategoryEnum.MENTAL_HEALTH,
        type: QuestionTypeEnum.SINGLE_CHOOSE,
        question: 'How often do you practice mindfulness?',
        answers: ['Daily', 'Weekly', 'Rarely', 'Never'],
        correctAnswer: '0',
    },
    {
        _id: 'q-2',
        questionNumber: 2,
        category: QuestionCategoryEnum.PHYSICAL_HEALTH,
        type: QuestionTypeEnum.TRUE_FALSE,
        question: 'Walking 30 minutes a day improves cardiovascular health.',
        answers: ['True', 'False'],
        correctAnswer: '0',
    },
];

const mockActivePoll: IPlayerPoll = {
    _id: 'poll-123',
    playerId: 'user-1',
    firstName: 'Jan',
    lastName: 'Kowalski',
    status: PollStatusEnum.STARTED,
    answers: [],
    categoryScores: [],
    score: 0,
};

const mockGrantedConsent: ConsentSummaryItem = {
    id: 'consent-1',
    pollId: 'poll-123',
    surveyDate: '2026-12-01T10:00:00.000Z',
    grantedAt: '2026-12-01T09:58:00.000Z',
    status: ConsentStatusEnum.GRANTED,
    method: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
    language: 'pl',
};

const mockWithdrawnConsent: ConsentSummaryItem = {
    ...mockGrantedConsent,
    status: ConsentStatusEnum.WITHDRAWN,
    withdrawnAt: '2026-12-11T12:00:00.000Z',
    withdrawalChannel: 'SELF_UI',
};

describe('Poll Redux Module', () => {
    describe('Actions', () => {
        it('creates fetchQuestionsStart action', () => {
            expect(actions.fetchQuestionsStart()).toEqual({
                type: PollActionTypes.FETCH_QUESTIONS_START,
            });
        });

        it('creates fetchQuestionsSuccess action', () => {
            expect(actions.fetchQuestionsSuccess(mockQuestions)).toEqual({
                type: PollActionTypes.FETCH_QUESTIONS_SUCCESS,
                payload: mockQuestions,
            });
        });

        it('creates fetchQuestionsFailure action', () => {
            expect(actions.fetchQuestionsFailure('Error loading questions')).toEqual({
                type: PollActionTypes.FETCH_QUESTIONS_FAILURE,
                payload: 'Error loading questions',
            });
        });

        it('creates fetchPlayerPollStart, fetchPlayerPollSuccess, and fetchPlayerPollFailure actions', () => {
            expect(actions.fetchPlayerPollStart('poll-123')).toEqual({
                type: PollActionTypes.FETCH_PLAYER_POLL_START,
                payload: 'poll-123',
            });
            expect(actions.fetchPlayerPollSuccess(mockActivePoll)).toEqual({
                type: PollActionTypes.FETCH_PLAYER_POLL_SUCCESS,
                payload: mockActivePoll,
            });
            expect(actions.fetchPlayerPollFailure('Poll not found')).toEqual({
                type: PollActionTypes.FETCH_PLAYER_POLL_FAILURE,
                payload: 'Poll not found',
            });
        });

        it('creates fetchPlayerPollsStart, fetchPlayerPollsSuccess, and fetchPlayerPollsFailure actions', () => {
            expect(actions.fetchPlayerPollsStart()).toEqual({
                type: PollActionTypes.FETCH_PLAYER_POLLS_START,
            });
            expect(actions.fetchPlayerPollsSuccess([mockActivePoll])).toEqual({
                type: PollActionTypes.FETCH_PLAYER_POLLS_SUCCESS,
                payload: [mockActivePoll],
            });
            expect(actions.fetchPlayerPollsFailure('Error loading polls')).toEqual({
                type: PollActionTypes.FETCH_PLAYER_POLLS_FAILURE,
                payload: 'Error loading polls',
            });
        });

        it('creates startPollStart action', () => {
            const payload = { firstName: 'Anna', lastName: 'Nowak' };
            expect(actions.startPollStart(payload)).toEqual({
                type: PollActionTypes.START_POLL_START,
                payload,
            });
        });

        it('creates startPollSuccess action', () => {
            const payload = { activePoll: mockActivePoll, questions: mockQuestions };
            expect(actions.startPollSuccess(payload)).toEqual({
                type: PollActionTypes.START_POLL_SUCCESS,
                payload,
            });
        });

        it('creates startPollFailure action', () => {
            expect(actions.startPollFailure('Start error')).toEqual({
                type: PollActionTypes.START_POLL_FAILURE,
                payload: 'Start error',
            });
        });

        it('creates submitAnswerStart action', () => {
            const payload = {
                playerPollId: 'poll-123',
                questionNumber: 1,
                response: '0',
            };
            expect(actions.submitAnswerStart(payload)).toEqual({
                type: PollActionTypes.SUBMIT_ANSWER_START,
                payload,
            });
        });

        it('creates submitAnswerSuccess action', () => {
            expect(actions.submitAnswerSuccess(mockActivePoll)).toEqual({
                type: PollActionTypes.SUBMIT_ANSWER_SUCCESS,
                payload: mockActivePoll,
            });
        });

        it('creates submitAnswerFailure action', () => {
            expect(actions.submitAnswerFailure('Submit error')).toEqual({
                type: PollActionTypes.SUBMIT_ANSWER_FAILURE,
                payload: 'Submit error',
            });
        });

        it('creates setSeniorDetails action with optional consent', () => {
            const details = {
                firstName: 'Anna',
                lastName: 'Nowak',
                consent: {
                    accepted: true,
                    method: ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT,
                    language: 'pl',
                    paperDocumentReference: 'Form-12',
                },
            };
            expect(actions.setSeniorDetails(details)).toEqual({
                type: PollActionTypes.SET_SENIOR_DETAILS,
                payload: details,
            });
        });

        it('creates resetPollState action', () => {
            expect(actions.resetPollState()).toEqual({
                type: PollActionTypes.RESET_POLL_STATE,
            });
        });

        it('creates clearActivePoll action', () => {
            expect(actions.clearActivePoll()).toEqual({
                type: PollActionTypes.CLEAR_ACTIVE_POLL,
            });
        });
    });

    describe('Reducer', () => {
        it('returns initial state by default', () => {
            expect(pollReducer(undefined, { type: 'UNKNOWN' })).toEqual(INITIAL_STATE);
        });

        it('handles FETCH_QUESTIONS_START, SUCCESS, and FAILURE', () => {
            const loadingState = pollReducer(
                INITIAL_STATE,
                actions.fetchQuestionsStart()
            );
            expect(loadingState.isFetchingQuestions).toBe(true);
            expect(loadingState.error).toBeNull();

            const successState = pollReducer(
                loadingState,
                actions.fetchQuestionsSuccess(mockQuestions)
            );
            expect(successState.isFetchingQuestions).toBe(false);
            expect(successState.questions).toEqual(mockQuestions);

            const failState = pollReducer(
                loadingState,
                actions.fetchQuestionsFailure('Failed')
            );
            expect(failState.isFetchingQuestions).toBe(false);
            expect(failState.error).toBe('Failed');
        });

        it('handles FETCH_PLAYER_POLL_START, SUCCESS, and FAILURE', () => {
            const loadingState = pollReducer(
                INITIAL_STATE,
                actions.fetchPlayerPollStart('poll-123')
            );
            expect(loadingState.isFetchingPlayerPoll).toBe(true);
            expect(loadingState.error).toBeNull();

            const successState = pollReducer(
                loadingState,
                actions.fetchPlayerPollSuccess(mockActivePoll)
            );
            expect(successState.isFetchingPlayerPoll).toBe(false);
            expect(successState.activePoll).toEqual(mockActivePoll);

            const failState = pollReducer(
                loadingState,
                actions.fetchPlayerPollFailure('Poll not found')
            );
            expect(failState.isFetchingPlayerPoll).toBe(false);
            expect(failState.error).toBe('Poll not found');
        });

        it('handles FETCH_PLAYER_POLLS_START, SUCCESS, and FAILURE', () => {
            const loadingState = pollReducer(
                INITIAL_STATE,
                actions.fetchPlayerPollsStart()
            );
            expect(loadingState.isFetchingPlayerPolls).toBe(true);
            expect(loadingState.error).toBeNull();

            const successState = pollReducer(
                loadingState,
                actions.fetchPlayerPollsSuccess([mockActivePoll])
            );
            expect(successState.isFetchingPlayerPolls).toBe(false);
            expect(successState.playerPolls).toEqual([mockActivePoll]);

            const failState = pollReducer(
                loadingState,
                actions.fetchPlayerPollsFailure('Error loading polls')
            );
            expect(failState.isFetchingPlayerPolls).toBe(false);
            expect(failState.error).toBe('Error loading polls');
        });

        it('handles START_POLL_START, SUCCESS, and FAILURE', () => {
            const startingState = pollReducer(
                { ...INITIAL_STATE, currentQuestionIndex: 3 },
                actions.startPollStart({ firstName: 'Jan', lastName: 'Kowalski' })
            );
            expect(startingState.isStartingPoll).toBe(true);

            const startedState = pollReducer(
                startingState,
                actions.startPollSuccess({
                    activePoll: mockActivePoll,
                    questions: mockQuestions,
                })
            );
            expect(startedState.isStartingPoll).toBe(false);
            expect(startedState.activePoll).toEqual(mockActivePoll);
            expect(startedState.questions).toEqual(mockQuestions);
            expect(startedState.currentQuestionIndex).toBe(0);

            const failedState = pollReducer(
                startingState,
                actions.startPollFailure('Cannot start poll')
            );
            expect(failedState.isStartingPoll).toBe(false);
            expect(failedState.error).toBe('Cannot start poll');
        });

        it('handles SUBMIT_ANSWER_START, SUCCESS (increments currentQuestionIndex), and FAILURE', () => {
            const activeState: IPollState = {
                ...INITIAL_STATE,
                activePoll: mockActivePoll,
                questions: mockQuestions,
                currentQuestionIndex: 0,
            };

            const submittingState = pollReducer(
                activeState,
                actions.submitAnswerStart({
                    playerPollId: 'poll-123',
                    questionNumber: 1,
                    response: '0',
                })
            );
            expect(submittingState.isSubmittingAnswer).toBe(true);

            const updatedPoll: IPlayerPoll = {
                ...mockActivePoll,
                answers: [{ questionNumber: 1, response: '0', points: 1 }],
            };

            const submittedState = pollReducer(
                submittingState,
                actions.submitAnswerSuccess(updatedPoll)
            );
            expect(submittedState.isSubmittingAnswer).toBe(false);
            expect(submittedState.activePoll).toEqual(updatedPoll);
            expect(submittedState.currentQuestionIndex).toBe(1);

            const failedState = pollReducer(
                submittingState,
                actions.submitAnswerFailure('Failed to submit')
            );
            expect(failedState.isSubmittingAnswer).toBe(false);
            expect(failedState.error).toBe('Failed to submit');
        });

        it('handles SET_SENIOR_DETAILS and RESET_POLL_STATE', () => {
            const withSenior = pollReducer(
                INITIAL_STATE,
                actions.setSeniorDetails({ firstName: 'Maria', lastName: 'Wisniewska' })
            );
            expect(withSenior.seniorDetails).toEqual({
                firstName: 'Maria',
                lastName: 'Wisniewska',
            });

            const reset = pollReducer(withSenior, actions.resetPollState());
            expect(reset).toEqual(INITIAL_STATE);
        });

        it('handles CLEAR_ACTIVE_POLL by clearing active poll session while preserving questions and history', () => {
            const stateWithData: IPollState = {
                ...INITIAL_STATE,
                questions: mockQuestions,
                playerPolls: [mockActivePoll],
                activePoll: mockActivePoll,
                currentQuestionIndex: 2,
                seniorDetails: { firstName: 'Maria', lastName: 'Wisniewska' },
                isStartingPoll: true,
                isSubmittingAnswer: true,
                error: 'Some error',
            };

            const cleared = pollReducer(stateWithData, actions.clearActivePoll());
            expect(cleared).toEqual({
                ...stateWithData,
                activePoll: null,
                currentQuestionIndex: 0,
                seniorDetails: null,
                isStartingPoll: false,
                isSubmittingAnswer: false,
                error: null,
            });
            expect(cleared.questions).toEqual(mockQuestions);
            expect(cleared.playerPolls).toEqual([mockActivePoll]);
        });

        it('handles FETCH_MY_CONSENTS_START, SUCCESS, and FAILURE', () => {
            const loadingState = pollReducer(
                { ...INITIAL_STATE, consentError: 'Old error' },
                actions.fetchMyConsentsStart()
            );
            expect(loadingState.isFetchingConsents).toBe(true);
            expect(loadingState.consentError).toBeNull();

            const successState = pollReducer(
                loadingState,
                actions.fetchMyConsentsSuccess([mockGrantedConsent])
            );
            expect(successState.isFetchingConsents).toBe(false);
            expect(successState.myConsents).toEqual([mockGrantedConsent]);
            expect(successState.consentError).toBeNull();

            const failureState = pollReducer(
                loadingState,
                actions.fetchMyConsentsFailure('Fetch error')
            );
            expect(failureState.isFetchingConsents).toBe(false);
            expect(failureState.consentError).toBe('Fetch error');
        });

        it('handles WITHDRAW_CONSENT_START, SUCCESS (updates myConsents, removes poll from playerPolls, clears matching activePoll), FAILURE, and CLEAR_CONSENT_FEEDBACK', () => {
            const unrelatedPoll: IPlayerPoll = {
                ...mockActivePoll,
                _id: 'poll-999',
            };
            const baseState: IPollState = {
                ...INITIAL_STATE,
                myConsents: [mockGrantedConsent],
                playerPolls: [mockActivePoll, unrelatedPoll],
                activePoll: mockActivePoll,
                consentError: 'Previous error',
                lastWithdrawnConsentId: 'old-id',
            };

            const withdrawingState = pollReducer(
                baseState,
                actions.withdrawConsentStart({
                    consentId: 'consent-1',
                    confirmWithdrawal: true,
                })
            );
            expect(withdrawingState.isWithdrawingConsent).toBe(true);
            expect(withdrawingState.consentError).toBeNull();
            expect(withdrawingState.lastWithdrawnConsentId).toBeNull();

            const withdrawnState = pollReducer(
                withdrawingState,
                actions.withdrawConsentSuccess(mockWithdrawnConsent)
            );
            expect(withdrawnState.isWithdrawingConsent).toBe(false);
            expect(withdrawnState.myConsents).toEqual([mockWithdrawnConsent]);
            expect(withdrawnState.playerPolls).toEqual([unrelatedPoll]);
            expect(withdrawnState.activePoll).toBeNull();
            expect(withdrawnState.lastWithdrawnConsentId).toBe('consent-1');
            expect(withdrawnState.consentError).toBeNull();

            const failState = pollReducer(
                withdrawingState,
                actions.withdrawConsentFailure('Cannot withdraw')
            );
            expect(failState.isWithdrawingConsent).toBe(false);
            expect(failState.consentError).toBe('Cannot withdraw');

            const clearedFeedback = pollReducer(
                withdrawnState,
                actions.clearConsentFeedback()
            );
            expect(clearedFeedback.consentError).toBeNull();
            expect(clearedFeedback.lastWithdrawnConsentId).toBeNull();
        });

        it('resets state to INITIAL_STATE on SIGN_OUT and DISABLE_USER_SUCCESS', () => {
            const populatedState: IPollState = {
                ...INITIAL_STATE,
                questions: mockQuestions,
                currentQuestionIndex: 1,
                activePoll: mockActivePoll,
                playerPolls: [mockActivePoll],
                seniorDetails: { firstName: 'Jan', lastName: 'Kowalski' },
                isFetchingQuestions: true,
                isFetchingPlayerPoll: true,
                isFetchingPlayerPolls: true,
                isStartingPoll: true,
                isSubmittingAnswer: true,
                error: 'Some poll error',
                myConsents: [mockGrantedConsent],
                isFetchingConsents: true,
                isWithdrawingConsent: true,
                consentError: 'Some consent error',
                lastWithdrawnConsentId: 'consent-1',
            };

            expect(
                pollReducer(populatedState, { type: UserActionTypes.SIGN_OUT })
            ).toEqual(INITIAL_STATE);
            expect(
                pollReducer(populatedState, {
                    type: UserActionTypes.DISABLE_USER_SUCCESS,
                })
            ).toEqual(INITIAL_STATE);
        });
    });

    describe('Selectors', () => {
        const mockRootState: RootState = {
            user: {
                currentUser: null,
                isFetching: false,
                signInEmail: '',
                userError: '',
            },
            materials: {
                materialsByCategory: {},
                selectedCategory: 'MENTAL_HEALTH',
                isFetching: false,
                error: null,
            },
            poll: {
                questions: mockQuestions,
                currentQuestionIndex: 1,
                activePoll: mockActivePoll,
                seniorDetails: { firstName: 'Jan', lastName: 'Kowalski' },
                isFetchingQuestions: false,
                isFetchingPlayerPoll: true,
                isFetchingPlayerPolls: false,
                playerPolls: [mockActivePoll],
                isStartingPoll: false,
                isSubmittingAnswer: true,
                error: 'Sample error',
                myConsents: [mockGrantedConsent],
                isFetchingConsents: true,
                isWithdrawingConsent: false,
                consentError: 'Consent sample error',
                lastWithdrawnConsentId: 'consent-1',
            },
        };

        it('selects poll state slices accurately', () => {
            expect(selectors.selectPollQuestions(mockRootState)).toEqual(mockQuestions);
            expect(selectors.selectCurrentQuestionIndex(mockRootState)).toBe(1);
            expect(selectors.selectCurrentQuestion(mockRootState)).toEqual(
                mockQuestions[1]
            );
            expect(selectors.selectActivePoll(mockRootState)).toEqual(mockActivePoll);
            expect(selectors.selectPlayerPolls(mockRootState)).toEqual([mockActivePoll]);
            expect(selectors.selectSeniorDetails(mockRootState)).toEqual({
                firstName: 'Jan',
                lastName: 'Kowalski',
            });
            expect(selectors.selectIsFetchingQuestions(mockRootState)).toBe(false);
            expect(selectors.selectIsFetchingPlayerPoll(mockRootState)).toBe(true);
            expect(selectors.selectIsFetchingPlayerPolls(mockRootState)).toBe(false);
            expect(selectors.selectIsStartingPoll(mockRootState)).toBe(false);
            expect(selectors.selectIsSubmittingAnswer(mockRootState)).toBe(true);
            expect(selectors.selectPollError(mockRootState)).toBe('Sample error');
            expect(selectors.selectMyConsents(mockRootState)).toEqual([
                mockGrantedConsent,
            ]);
            expect(selectors.selectIsFetchingConsents(mockRootState)).toBe(true);
            expect(selectors.selectIsWithdrawingConsent(mockRootState)).toBe(false);
            expect(selectors.selectConsentError(mockRootState)).toBe(
                'Consent sample error'
            );
            expect(selectors.selectLastWithdrawnConsentId(mockRootState)).toBe(
                'consent-1'
            );
        });

        it('returns null for selectCurrentQuestion when index is out of bounds', () => {
            const outOfBoundsState: RootState = {
                ...mockRootState,
                poll: {
                    ...mockRootState.poll,
                    currentQuestionIndex: 5,
                },
            };
            expect(selectors.selectCurrentQuestion(outOfBoundsState)).toBeNull();
        });
    });

    describe('Sagas', () => {
        it('startPoll saga starts poll and fetches questions on success', () => {
            const payload = { firstName: 'Anna', lastName: 'Kowalska' };
            const gen = startPoll({
                type: PollActionTypes.START_POLL_START,
                payload,
            });

            expect(gen.next().value).toEqual(
                call(Api.sendData, constantsUrls.Poll.start, payload, 'POST')
            );
            expect(gen.next(mockActivePoll).value).toEqual(
                call(Api.getData, constantsUrls.Poll.questions)
            );
            expect(gen.next(mockQuestions).value).toEqual(
                put(
                    actions.startPollSuccess({
                        activePoll: mockActivePoll,
                        questions: mockQuestions,
                    })
                )
            );
            expect(gen.next().done).toBe(true);
        });

        it('startPoll saga forwards mentor senior details and consent payload to POST /api/poll/start', () => {
            const payload = {
                firstName: 'Anna',
                lastName: 'Nowak',
                consent: {
                    accepted: true,
                    method: ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT,
                    language: 'pl',
                    paperDocumentReference: 'Binder-2026-01',
                },
            };
            const gen = startPoll({
                type: PollActionTypes.START_POLL_START,
                payload,
            });

            expect(gen.next().value).toEqual(
                call(Api.sendData, constantsUrls.Poll.start, payload, 'POST')
            );
            expect(gen.next(mockActivePoll).value).toEqual(
                call(Api.getData, constantsUrls.Poll.questions)
            );
            expect(gen.next(mockQuestions).value).toEqual(
                put(
                    actions.startPollSuccess({
                        activePoll: mockActivePoll,
                        questions: mockQuestions,
                    })
                )
            );
            expect(gen.next().done).toBe(true);
        });

        it('startPoll saga forwards consent payload to POST /api/poll/start', () => {
            const payload = {
                consent: {
                    accepted: true,
                    method: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
                    language: 'pl',
                },
            };
            const gen = startPoll({
                type: PollActionTypes.START_POLL_START,
                payload,
            });

            expect(gen.next().value).toEqual(
                call(Api.sendData, constantsUrls.Poll.start, payload, 'POST')
            );
            expect(gen.next(mockActivePoll).value).toEqual(
                call(Api.getData, constantsUrls.Poll.questions)
            );
            expect(gen.next(mockQuestions).value).toEqual(
                put(
                    actions.startPollSuccess({
                        activePoll: mockActivePoll,
                        questions: mockQuestions,
                    })
                )
            );
            expect(gen.next().done).toBe(true);
        });

        it('startPoll saga dispatches startPollFailure on error', () => {
            const gen = startPoll({
                type: PollActionTypes.START_POLL_START,
                payload: undefined,
            });

            expect(gen.next().value).toEqual(
                call(Api.sendData, constantsUrls.Poll.start, {}, 'POST')
            );
            expect(gen.throw({ message: 'Failed to start' }).value).toEqual(
                put(actions.startPollFailure('Failed to start'))
            );
            expect(gen.next().done).toBe(true);
        });

        it('fetchQuestions saga fetches questions and dispatches success', () => {
            const gen = fetchQuestions();
            expect(gen.next().value).toEqual(
                call(Api.getData, constantsUrls.Poll.questions)
            );
            expect(gen.next(mockQuestions).value).toEqual(
                put(actions.fetchQuestionsSuccess(mockQuestions))
            );
            expect(gen.next().done).toBe(true);
        });

        it('fetchPlayerPoll saga fetches poll by id and dispatches success or failure', () => {
            const gen = fetchPlayerPoll({
                type: PollActionTypes.FETCH_PLAYER_POLL_START,
                payload: 'poll-123',
            });

            expect(gen.next().value).toEqual(
                call(Api.getData, `${constantsUrls.Poll.pollById}/poll-123`)
            );
            expect(gen.next(mockActivePoll).value).toEqual(
                put(actions.fetchPlayerPollSuccess(mockActivePoll))
            );
            expect(gen.next().done).toBe(true);

            const errGen = fetchPlayerPoll({
                type: PollActionTypes.FETCH_PLAYER_POLL_START,
                payload: 'poll-404',
            });
            expect(errGen.next().value).toEqual(
                call(Api.getData, `${constantsUrls.Poll.pollById}/poll-404`)
            );
            expect(errGen.throw({ message: 'Poll not found' }).value).toEqual(
                put(actions.fetchPlayerPollFailure('Poll not found'))
            );
            expect(errGen.next().done).toBe(true);
        });

        it('fetchPlayerPolls saga fetches polls list and dispatches success or failure', () => {
            const gen = fetchPlayerPolls();

            expect(gen.next().value).toEqual(
                call(Api.getData, constantsUrls.Poll.playerPolls)
            );
            expect(gen.next([mockActivePoll]).value).toEqual(
                put(actions.fetchPlayerPollsSuccess([mockActivePoll]))
            );
            expect(gen.next().done).toBe(true);

            const errGen = fetchPlayerPolls();
            expect(errGen.next().value).toEqual(
                call(Api.getData, constantsUrls.Poll.playerPolls)
            );
            expect(errGen.throw({ message: 'Network error' }).value).toEqual(
                put(actions.fetchPlayerPollsFailure('Network error'))
            );
            expect(errGen.next().done).toBe(true);
        });

        it('submitAnswer saga sends answer and dispatches submitAnswerSuccess', () => {
            const payload = {
                playerPollId: 'poll-123',
                questionNumber: 1,
                response: '0',
            };
            const gen = submitAnswer({
                type: PollActionTypes.SUBMIT_ANSWER_START,
                payload,
            });

            expect(gen.next().value).toEqual(
                call(
                    Api.sendData,
                    `${constantsUrls.Poll.pollById}/poll-123/answer`,
                    { questionNumber: 1, response: '0' },
                    'POST'
                )
            );
            expect(gen.next(mockActivePoll).value).toEqual(
                put(actions.submitAnswerSuccess(mockActivePoll))
            );
            expect(gen.next().done).toBe(true);
        });

        it('fetchMyConsents saga fetches without query and with encoded query, and dispatches failure on error', () => {
            const gen = fetchMyConsents({
                type: PollActionTypes.FETCH_MY_CONSENTS_START,
                payload: undefined,
            });
            expect(gen.next().value).toEqual(
                call(Api.getData, constantsUrls.Consents.my)
            );
            expect(gen.next([mockGrantedConsent]).value).toEqual(
                put(actions.fetchMyConsentsSuccess([mockGrantedConsent]))
            );
            expect(gen.next().done).toBe(true);

            const searchGen = fetchMyConsents({
                type: PollActionTypes.FETCH_MY_CONSENTS_START,
                payload: '  Jan Kowalski  ',
            });
            expect(searchGen.next().value).toEqual(
                call(
                    Api.getData,
                    `${constantsUrls.Consents.my}?query=Jan%20Kowalski`
                )
            );
            expect(searchGen.next([mockGrantedConsent]).value).toEqual(
                put(actions.fetchMyConsentsSuccess([mockGrantedConsent]))
            );
            expect(searchGen.next().done).toBe(true);

            const errGen = fetchMyConsents({
                type: PollActionTypes.FETCH_MY_CONSENTS_START,
                payload: undefined,
            });
            expect(errGen.next().value).toEqual(
                call(Api.getData, constantsUrls.Consents.my)
            );
            expect(errGen.throw({ message: 'Forbidden' }).value).toEqual(
                put(actions.fetchMyConsentsFailure('Forbidden'))
            );
            expect(errGen.next().done).toBe(true);
        });

        it('withdrawConsent saga posts withdrawal payload and dispatches success or failure', () => {
            const seniorGen = withdrawConsent({
                type: PollActionTypes.WITHDRAW_CONSENT_START,
                payload: {
                    consentId: 'consent-1',
                    confirmWithdrawal: true,
                },
            });
            expect(seniorGen.next().value).toEqual(
                call(
                    Api.sendData,
                    `${constantsUrls.Consents.withdraw}/consent-1/withdraw`,
                    { confirmWithdrawal: true },
                    'POST'
                )
            );
            expect(seniorGen.next(mockWithdrawnConsent).value).toEqual(
                put(actions.withdrawConsentSuccess(mockWithdrawnConsent))
            );
            expect(seniorGen.next().done).toBe(true);

            const educatorGen = withdrawConsent({
                type: PollActionTypes.WITHDRAW_CONSENT_START,
                payload: {
                    consentId: 'consent-2',
                    confirmWithdrawal: true,
                    educatorReceivedRequest: true,
                },
            });
            expect(educatorGen.next().value).toEqual(
                call(
                    Api.sendData,
                    `${constantsUrls.Consents.withdraw}/consent-2/withdraw`,
                    { confirmWithdrawal: true, educatorReceivedRequest: true },
                    'POST'
                )
            );
            expect(educatorGen.throw({ message: 'Withdraw failed' }).value).toEqual(
                put(actions.withdrawConsentFailure('Withdraw failed'))
            );
            expect(educatorGen.next().done).toBe(true);
        });
    });
});
