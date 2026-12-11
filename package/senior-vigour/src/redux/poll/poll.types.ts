import type { IPlayerPoll, IQuestion, ISeniorDetails } from '../../types/poll';
import type { ConsentSummaryItem } from '../../types/rodo.contract';

export const PollActionTypes = {
    FETCH_QUESTIONS_START: 'FETCH_QUESTIONS_START',
    FETCH_QUESTIONS_SUCCESS: 'FETCH_QUESTIONS_SUCCESS',
    FETCH_QUESTIONS_FAILURE: 'FETCH_QUESTIONS_FAILURE',
    FETCH_PLAYER_POLL_START: 'FETCH_PLAYER_POLL_START',
    FETCH_PLAYER_POLL_SUCCESS: 'FETCH_PLAYER_POLL_SUCCESS',
    FETCH_PLAYER_POLL_FAILURE: 'FETCH_PLAYER_POLL_FAILURE',
    FETCH_PLAYER_POLLS_START: 'FETCH_PLAYER_POLLS_START',
    FETCH_PLAYER_POLLS_SUCCESS: 'FETCH_PLAYER_POLLS_SUCCESS',
    FETCH_PLAYER_POLLS_FAILURE: 'FETCH_PLAYER_POLLS_FAILURE',
    START_POLL_START: 'START_POLL_START',
    START_POLL_SUCCESS: 'START_POLL_SUCCESS',
    START_POLL_FAILURE: 'START_POLL_FAILURE',
    SUBMIT_ANSWER_START: 'SUBMIT_ANSWER_START',
    SUBMIT_ANSWER_SUCCESS: 'SUBMIT_ANSWER_SUCCESS',
    SUBMIT_ANSWER_FAILURE: 'SUBMIT_ANSWER_FAILURE',
    FETCH_MY_CONSENTS_START: 'FETCH_MY_CONSENTS_START',
    FETCH_MY_CONSENTS_SUCCESS: 'FETCH_MY_CONSENTS_SUCCESS',
    FETCH_MY_CONSENTS_FAILURE: 'FETCH_MY_CONSENTS_FAILURE',
    WITHDRAW_CONSENT_START: 'WITHDRAW_CONSENT_START',
    WITHDRAW_CONSENT_SUCCESS: 'WITHDRAW_CONSENT_SUCCESS',
    WITHDRAW_CONSENT_FAILURE: 'WITHDRAW_CONSENT_FAILURE',
    CLEAR_CONSENT_FEEDBACK: 'CLEAR_CONSENT_FEEDBACK',
    SET_SENIOR_DETAILS: 'SET_SENIOR_DETAILS',
    RESET_POLL_STATE: 'RESET_POLL_STATE',
    CLEAR_ACTIVE_POLL: 'CLEAR_ACTIVE_POLL',
} as const;

export interface IWithdrawConsentActionPayload {
    consentId: string;
    confirmWithdrawal: boolean;
    educatorReceivedRequest?: boolean;
}

export interface IPollState {
    questions: IQuestion[];
    currentQuestionIndex: number;
    activePoll: IPlayerPoll | null;
    playerPolls: IPlayerPoll[];
    seniorDetails: ISeniorDetails | null;
    isFetchingQuestions: boolean;
    isFetchingPlayerPoll: boolean;
    isFetchingPlayerPolls: boolean;
    isStartingPoll: boolean;
    isSubmittingAnswer: boolean;
    error: string | null;
    myConsents: ConsentSummaryItem[];
    isFetchingConsents: boolean;
    isWithdrawingConsent: boolean;
    consentError: string | null;
    lastWithdrawnConsentId: string | null;
}
