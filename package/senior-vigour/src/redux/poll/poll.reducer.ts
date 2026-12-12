import type { UnknownAction } from '@reduxjs/toolkit';
import { type IPollState, PollActionTypes } from './poll.types';
import { UserActionTypes } from '../user/user.types';
import type { IPlayerPoll, IQuestion, ISeniorDetails } from '../../types/poll';
import type { ConsentSummaryItem } from '../../types/rodo.contract';

export const INITIAL_STATE: IPollState = {
    questions: [],
    currentQuestionIndex: 0,
    activePoll: null,
    playerPolls: [],
    seniorDetails: null,
    isFetchingQuestions: false,
    isFetchingPlayerPoll: false,
    isFetchingPlayerPolls: false,
    isStartingPoll: false,
    isSubmittingAnswer: false,
    error: null,
    myConsents: [],
    isFetchingConsents: false,
    isWithdrawingConsent: false,
    consentError: null,
    lastWithdrawnConsentId: null,
};

const pollReducer = (
    state: IPollState = INITIAL_STATE,
    action: UnknownAction
): IPollState => {
    switch (action.type) {
        case PollActionTypes.FETCH_QUESTIONS_START:
            return {
                ...state,
                isFetchingQuestions: true,
                error: null,
            };
        case PollActionTypes.FETCH_QUESTIONS_SUCCESS:
            return {
                ...state,
                isFetchingQuestions: false,
                questions: action.payload as IQuestion[],
                error: null,
            };
        case PollActionTypes.FETCH_QUESTIONS_FAILURE:
            return {
                ...state,
                isFetchingQuestions: false,
                error: action.payload as string,
            };
        case PollActionTypes.FETCH_PLAYER_POLL_START:
            return {
                ...state,
                isFetchingPlayerPoll: true,
                error: null,
            };
        case PollActionTypes.FETCH_PLAYER_POLL_SUCCESS:
            return {
                ...state,
                isFetchingPlayerPoll: false,
                activePoll: action.payload as IPlayerPoll,
                error: null,
            };
        case PollActionTypes.FETCH_PLAYER_POLL_FAILURE:
            return {
                ...state,
                isFetchingPlayerPoll: false,
                error: action.payload as string,
            };
        case PollActionTypes.FETCH_PLAYER_POLLS_START:
            return {
                ...state,
                isFetchingPlayerPolls: true,
                error: null,
            };
        case PollActionTypes.FETCH_PLAYER_POLLS_SUCCESS:
            return {
                ...state,
                isFetchingPlayerPolls: false,
                playerPolls: action.payload as IPlayerPoll[],
                error: null,
            };
        case PollActionTypes.FETCH_PLAYER_POLLS_FAILURE:
            return {
                ...state,
                isFetchingPlayerPolls: false,
                error: action.payload as string,
            };
        case PollActionTypes.START_POLL_START:
            return {
                ...state,
                isStartingPoll: true,
                error: null,
            };
        case PollActionTypes.START_POLL_SUCCESS: {
            const { activePoll, questions } = action.payload as {
                activePoll: IPlayerPoll;
                questions: IQuestion[];
            };
            return {
                ...state,
                isStartingPoll: false,
                activePoll,
                questions,
                currentQuestionIndex: 0,
                error: null,
            };
        }
        case PollActionTypes.START_POLL_FAILURE:
            return {
                ...state,
                isStartingPoll: false,
                error: action.payload as string,
            };
        case PollActionTypes.SUBMIT_ANSWER_START:
            return {
                ...state,
                isSubmittingAnswer: true,
                error: null,
            };
        case PollActionTypes.SUBMIT_ANSWER_SUCCESS:
            return {
                ...state,
                isSubmittingAnswer: false,
                activePoll: action.payload as IPlayerPoll,
                currentQuestionIndex: state.currentQuestionIndex + 1,
                error: null,
            };
        case PollActionTypes.SUBMIT_ANSWER_FAILURE:
            return {
                ...state,
                isSubmittingAnswer: false,
                error: action.payload as string,
            };
        case PollActionTypes.FETCH_MY_CONSENTS_START:
            return {
                ...state,
                isFetchingConsents: true,
                consentError: null,
            };
        case PollActionTypes.FETCH_MY_CONSENTS_SUCCESS:
            return {
                ...state,
                isFetchingConsents: false,
                myConsents: action.payload as ConsentSummaryItem[],
                consentError: null,
            };
        case PollActionTypes.FETCH_MY_CONSENTS_FAILURE:
            return {
                ...state,
                isFetchingConsents: false,
                consentError: action.payload as string,
            };
        case PollActionTypes.WITHDRAW_CONSENT_START:
            return {
                ...state,
                isWithdrawingConsent: true,
                consentError: null,
                lastWithdrawnConsentId: null,
            };
        case PollActionTypes.WITHDRAW_CONSENT_SUCCESS: {
            const updatedItem = action.payload as ConsentSummaryItem;
            return {
                ...state,
                isWithdrawingConsent: false,
                myConsents: state.myConsents.map((item) =>
                    item.id === updatedItem.id ? updatedItem : item
                ),
                playerPolls: state.playerPolls.filter(
                    (poll) => poll._id !== updatedItem.pollId
                ),
                activePoll:
                    state.activePoll?._id === updatedItem.pollId
                        ? null
                        : state.activePoll,
                consentError: null,
                lastWithdrawnConsentId: updatedItem.id,
            };
        }
        case PollActionTypes.WITHDRAW_CONSENT_FAILURE:
            return {
                ...state,
                isWithdrawingConsent: false,
                consentError: action.payload as string,
            };
        case PollActionTypes.CLEAR_CONSENT_FEEDBACK:
            return {
                ...state,
                consentError: null,
                lastWithdrawnConsentId: null,
            };
        case PollActionTypes.SET_SENIOR_DETAILS:
            return {
                ...state,
                seniorDetails: action.payload as ISeniorDetails | null,
            };
        case PollActionTypes.CLEAR_ACTIVE_POLL:
            return {
                ...state,
                activePoll: null,
                currentQuestionIndex: 0,
                seniorDetails: null,
                isStartingPoll: false,
                isSubmittingAnswer: false,
                error: null,
            };
        case PollActionTypes.RESET_POLL_STATE:
        case UserActionTypes.SIGN_OUT:
        case UserActionTypes.DISABLE_USER_SUCCESS:
            return INITIAL_STATE;
        default:
            return state;
    }
};

export default pollReducer;
