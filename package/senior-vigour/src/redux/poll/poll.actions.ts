import {
    type IWithdrawConsentActionPayload,
    PollActionTypes,
} from './poll.types';
import type {
    IPlayerPoll,
    IQuestion,
    ISeniorDetails,
    IStartPollPayload,
    ISubmitAnswerPayload,
} from '../../types/poll';
import type { ConsentSummaryItem } from '../../types/rodo.contract';

export const fetchQuestionsStart = () => ({
    type: PollActionTypes.FETCH_QUESTIONS_START,
});

export const fetchQuestionsSuccess = (questions: IQuestion[]) => ({
    type: PollActionTypes.FETCH_QUESTIONS_SUCCESS,
    payload: questions,
});

export const fetchQuestionsFailure = (error: string) => ({
    type: PollActionTypes.FETCH_QUESTIONS_FAILURE,
    payload: error,
});

export const fetchPlayerPollStart = (playerPollId: string) => ({
    type: PollActionTypes.FETCH_PLAYER_POLL_START,
    payload: playerPollId,
});

export const fetchPlayerPollSuccess = (poll: IPlayerPoll) => ({
    type: PollActionTypes.FETCH_PLAYER_POLL_SUCCESS,
    payload: poll,
});

export const fetchPlayerPollFailure = (error: string) => ({
    type: PollActionTypes.FETCH_PLAYER_POLL_FAILURE,
    payload: error,
});

export const fetchPlayerPollsStart = () => ({
    type: PollActionTypes.FETCH_PLAYER_POLLS_START,
});

export const fetchPlayerPollsSuccess = (polls: IPlayerPoll[]) => ({
    type: PollActionTypes.FETCH_PLAYER_POLLS_SUCCESS,
    payload: polls,
});

export const fetchPlayerPollsFailure = (error: string) => ({
    type: PollActionTypes.FETCH_PLAYER_POLLS_FAILURE,
    payload: error,
});

export const startPollStart = (payload?: IStartPollPayload) => ({
    type: PollActionTypes.START_POLL_START,
    payload,
});

export const startPollSuccess = (payload: {
    activePoll: IPlayerPoll;
    questions: IQuestion[];
}) => ({
    type: PollActionTypes.START_POLL_SUCCESS,
    payload,
});

export const startPollFailure = (error: string) => ({
    type: PollActionTypes.START_POLL_FAILURE,
    payload: error,
});

export const submitAnswerStart = (payload: ISubmitAnswerPayload) => ({
    type: PollActionTypes.SUBMIT_ANSWER_START,
    payload,
});

export const submitAnswerSuccess = (updatedPoll: IPlayerPoll) => ({
    type: PollActionTypes.SUBMIT_ANSWER_SUCCESS,
    payload: updatedPoll,
});

export const submitAnswerFailure = (error: string) => ({
    type: PollActionTypes.SUBMIT_ANSWER_FAILURE,
    payload: error,
});

export const setSeniorDetails = (details: ISeniorDetails | null) => ({
    type: PollActionTypes.SET_SENIOR_DETAILS,
    payload: details,
});

export const resetPollState = () => ({
    type: PollActionTypes.RESET_POLL_STATE,
});

export const clearActivePoll = () => ({
    type: PollActionTypes.CLEAR_ACTIVE_POLL,
});

export const fetchMyConsentsStart = (query?: string) => ({
    type: PollActionTypes.FETCH_MY_CONSENTS_START,
    payload: query,
});

export const fetchMyConsentsSuccess = (consents: ConsentSummaryItem[]) => ({
    type: PollActionTypes.FETCH_MY_CONSENTS_SUCCESS,
    payload: consents,
});

export const fetchMyConsentsFailure = (error: string) => ({
    type: PollActionTypes.FETCH_MY_CONSENTS_FAILURE,
    payload: error,
});

export const withdrawConsentStart = (payload: IWithdrawConsentActionPayload) => ({
    type: PollActionTypes.WITHDRAW_CONSENT_START,
    payload,
});

export const withdrawConsentSuccess = (updatedItem: ConsentSummaryItem) => ({
    type: PollActionTypes.WITHDRAW_CONSENT_SUCCESS,
    payload: updatedItem,
});

export const withdrawConsentFailure = (error: string) => ({
    type: PollActionTypes.WITHDRAW_CONSENT_FAILURE,
    payload: error,
});

export const clearConsentFeedback = () => ({
    type: PollActionTypes.CLEAR_CONSENT_FEEDBACK,
});

