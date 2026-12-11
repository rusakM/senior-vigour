import { takeLatest, put, all, call } from 'redux-saga/effects';
import { createAction } from '@reduxjs/toolkit';
import {
    type IWithdrawConsentActionPayload,
    PollActionTypes,
} from './poll.types';
import * as Api from '../../api/index';
import {
    fetchQuestionsSuccess,
    fetchQuestionsFailure,
    fetchPlayerPollSuccess,
    fetchPlayerPollFailure,
    fetchPlayerPollsSuccess,
    fetchPlayerPollsFailure,
    startPollSuccess,
    startPollFailure,
    submitAnswerSuccess,
    submitAnswerFailure,
    fetchMyConsentsSuccess,
    fetchMyConsentsFailure,
    withdrawConsentSuccess,
    withdrawConsentFailure,
} from './poll.actions';
import type {
    IPlayerPoll,
    IQuestion,
    IStartPollPayload,
    ISubmitAnswerPayload,
} from '../../types/poll';
import type {
    ConsentSummaryItem,
    WithdrawConsentPayload,
} from '../../types/rodo.contract';
import { constantsUrls } from '../../helpers/constants';

const startPollStartAction = createAction<IStartPollPayload | undefined>(
    PollActionTypes.START_POLL_START
);

const fetchQuestionsStartAction = createAction(PollActionTypes.FETCH_QUESTIONS_START);

const fetchPlayerPollStartAction = createAction<string>(
    PollActionTypes.FETCH_PLAYER_POLL_START
);

const fetchPlayerPollsStartAction = createAction(
    PollActionTypes.FETCH_PLAYER_POLLS_START
);

const submitAnswerStartAction = createAction<ISubmitAnswerPayload>(
    PollActionTypes.SUBMIT_ANSWER_START
);

const fetchMyConsentsStartAction = createAction<string | undefined>(
    PollActionTypes.FETCH_MY_CONSENTS_START
);

const withdrawConsentStartAction = createAction<IWithdrawConsentActionPayload>(
    PollActionTypes.WITHDRAW_CONSENT_START
);

function getErrorMessage(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null) {
        const errObj = error as { name?: string; message?: string; error?: string };
        if (errObj.error) return errObj.error;
        if (errObj.message) return errObj.message;
        if (errObj.name) return errObj.name;
    }
    if (typeof error === 'string') return error;
    return fallback;
}

export function* startPoll({ payload }: ReturnType<typeof startPollStartAction>) {
    try {
        const activePoll: IPlayerPoll = yield call(
            Api.sendData,
            constantsUrls.Poll.start,
            payload ?? {},
            'POST'
        );
        const questions: IQuestion[] = yield call(
            Api.getData,
            constantsUrls.Poll.questions
        );
        yield put(startPollSuccess({ activePoll, questions: questions || [] }));
    } catch (error: unknown) {
        yield put(startPollFailure(getErrorMessage(error, 'Failed to start poll')));
    }
}

export function* fetchQuestions() {
    try {
        const questions: IQuestion[] = yield call(
            Api.getData,
            constantsUrls.Poll.questions
        );
        yield put(fetchQuestionsSuccess(questions || []));
    } catch (error: unknown) {
        yield put(
            fetchQuestionsFailure(getErrorMessage(error, 'Failed to fetch questions'))
        );
    }
}

export function* fetchPlayerPoll({
    payload,
}: ReturnType<typeof fetchPlayerPollStartAction>) {
    try {
        const poll: IPlayerPoll = yield call(
            Api.getData,
            `${constantsUrls.Poll.pollById}/${payload}`
        );
        yield put(fetchPlayerPollSuccess(poll));
    } catch (error: unknown) {
        yield put(
            fetchPlayerPollFailure(
                getErrorMessage(error, 'Failed to fetch player poll')
            )
        );
    }
}

export function* fetchPlayerPolls() {
    try {
        const polls: IPlayerPoll[] = yield call(
            Api.getData,
            constantsUrls.Poll.playerPolls
        );
        yield put(fetchPlayerPollsSuccess(polls || []));
    } catch (error: unknown) {
        yield put(
            fetchPlayerPollsFailure(
                getErrorMessage(error, 'Failed to fetch player polls')
            )
        );
    }
}

export function* submitAnswer({ payload }: ReturnType<typeof submitAnswerStartAction>) {
    try {
        const updatedPoll: IPlayerPoll = yield call(
            Api.sendData,
            `${constantsUrls.Poll.pollById}/${payload.playerPollId}/answer`,
            {
                questionNumber: payload.questionNumber,
                response: payload.response,
            },
            'POST'
        );
        yield put(submitAnswerSuccess(updatedPoll));
    } catch (error: unknown) {
        yield put(
            submitAnswerFailure(getErrorMessage(error, 'Failed to submit answer'))
        );
    }
}

export function* fetchMyConsents({
    payload,
}: ReturnType<typeof fetchMyConsentsStartAction>) {
    try {
        const trimmedQuery = payload?.trim();
        const url = trimmedQuery
            ? `${constantsUrls.Consents.my}?query=${encodeURIComponent(trimmedQuery)}`
            : constantsUrls.Consents.my;
        const consents: ConsentSummaryItem[] = yield call(Api.getData, url);
        yield put(fetchMyConsentsSuccess(consents || []));
    } catch (error: unknown) {
        yield put(
            fetchMyConsentsFailure(
                getErrorMessage(error, 'Failed to fetch consents')
            )
        );
    }
}

export function* withdrawConsent({
    payload,
}: ReturnType<typeof withdrawConsentStartAction>) {
    try {
        const requestBody: WithdrawConsentPayload = {
            confirmWithdrawal: payload.confirmWithdrawal,
            ...(typeof payload.educatorReceivedRequest === 'boolean'
                ? { educatorReceivedRequest: payload.educatorReceivedRequest }
                : {}),
        };
        const updatedItem: ConsentSummaryItem = yield call(
            Api.sendData,
            `${constantsUrls.Consents.withdraw}/${payload.consentId}/withdraw`,
            requestBody,
            'POST'
        );
        yield put(withdrawConsentSuccess(updatedItem));
    } catch (error: unknown) {
        yield put(
            withdrawConsentFailure(
                getErrorMessage(error, 'Failed to withdraw consent')
            )
        );
    }
}

function* onStartPollStart() {
    yield takeLatest(startPollStartAction.type, startPoll);
}

function* onFetchQuestionsStart() {
    yield takeLatest(fetchQuestionsStartAction.type, fetchQuestions);
}

function* onFetchPlayerPollStart() {
    yield takeLatest(fetchPlayerPollStartAction.type, fetchPlayerPoll);
}

function* onFetchPlayerPollsStart() {
    yield takeLatest(fetchPlayerPollsStartAction.type, fetchPlayerPolls);
}

function* onSubmitAnswerStart() {
    yield takeLatest(submitAnswerStartAction.type, submitAnswer);
}

function* onFetchMyConsentsStart() {
    yield takeLatest(fetchMyConsentsStartAction.type, fetchMyConsents);
}

function* onWithdrawConsentStart() {
    yield takeLatest(withdrawConsentStartAction.type, withdrawConsent);
}

export function* pollSagas() {
    yield all([
        call(onStartPollStart),
        call(onFetchQuestionsStart),
        call(onFetchPlayerPollStart),
        call(onFetchPlayerPollsStart),
        call(onSubmitAnswerStart),
        call(onFetchMyConsentsStart),
        call(onWithdrawConsentStart),
    ]);
}
