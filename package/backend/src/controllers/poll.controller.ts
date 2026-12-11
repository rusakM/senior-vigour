import { Request, Response, Router } from 'express';
import { appResponse, appRoute } from '../shared/route';
import { security } from '../shared/security';
import * as ErrorsAdapter from '../core/errorAdapter';
import { playerPollService, questionService } from '../services';
import { ConstantsCourse, ConstantsGlobal } from '../core/constants';
import {
    ConsentStatusEnum,
    SurveyConsentSubmissionPayload,
} from '../shared/rodo.contract';
import {
    validateGetQuestion,
    validateStartPoll,
    validateSendAnswer,
    validateGetMyConsents,
    validateWithdrawConsent,
} from '../middlewares/validators/poll';
import { useRequestTime } from '../middlewares/requestTime';

export async function getQuestions(req: Request, res: Response) {
    const questions = await questionService.Helpers.getAllSorted();
    return appResponse.prepareJsonResponse(res, questions);
}

export async function getQuestion(req: Request, res: Response) {
    const questionNumber = Number(req.params.questionNumber);
    const question = await questionService.Helpers.getByQuestionNumber(questionNumber);

    if (!question) {
        return appResponse.prepareErrorResponse(
            res,
            ErrorsAdapter.Poll.createError(ErrorsAdapter.Poll.ErrorsEnum.QUESTION_NOT_FOUND)
        );
    }

    return appResponse.prepareJsonResponse(res, question);
}

export async function startPoll(req: Request, res: Response) {
    const userId = req.params.userId?.toString();
    const role = req.params.role as ConstantsGlobal.Account.ROLES_ENUM;
    const { firstName, lastName, consent } = req.body as {
        firstName?: string;
        lastName?: string;
        consent?: SurveyConsentSubmissionPayload;
    };

    const playerPoll = await playerPollService.Helpers.createPlayerPoll({
        playerId: userId,
        role,
        firstName,
        lastName,
        ...(consent !== undefined ? { consent } : {}),
    });

    return appResponse.prepareJsonResponse(res, playerPoll);
}

export async function getPlayerPolls(req: Request, res: Response) {
    const userId = req.params.userId?.toString();
    const role = req.params.role as ConstantsGlobal.Account.ROLES_ENUM;

    const conditions =
        role === ConstantsGlobal.Account.ROLES_ENUM.MENTOR
            ? {
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                $or: [{ mentorId: userId }, { playerId: userId }],
            }
            : {
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                playerId: userId,
            };

    const polls = ((await playerPollService.DB.Find.byQuery(conditions)) ?? []).filter(
        (poll) =>
            poll.status === ConstantsCourse.Game.STATUS_ENUM.FINISHED &&
            poll.consentStatus !== ConsentStatusEnum.WITHDRAWN
    );
    polls.sort(
        (a, b) =>
            new Date(b.createdAt || 0).getTime() -
            new Date(a.createdAt || 0).getTime()
    );

    return appResponse.prepareJsonResponse(res, polls);
}

export async function getPlayerPoll(req: Request, res: Response) {
    const playerPollId = req.params.playerPollId?.toString();
    const userId = req.params.userId?.toString();
    const role = req.params.role as ConstantsGlobal.Account.ROLES_ENUM;

    const playerPoll = await playerPollService.DB.Find.byId(playerPollId);

    if (!playerPoll || playerPoll.consentStatus === ConsentStatusEnum.WITHDRAWN) {
        return appResponse.prepareErrorResponse(
            res,
            ErrorsAdapter.Poll.createError(ErrorsAdapter.Poll.ErrorsEnum.PLAYER_POLL_NOT_FOUND)
        );
    }

    const isOwner =
        role === ConstantsGlobal.Account.ROLES_ENUM.MENTOR
            ? playerPoll.mentorId?.toString() === userId || playerPoll.playerId?.toString() === userId
            : playerPoll.playerId?.toString() === userId;

    if (!isOwner) {
        return appResponse.prepareErrorResponse(
            res,
            ErrorsAdapter.Poll.createError(ErrorsAdapter.Poll.ErrorsEnum.PLAYER_POLL_NOT_FOUND)
        );
    }

    return appResponse.prepareJsonResponse(res, playerPoll);
}

export async function sendAnswer(req: Request, res: Response) {
    const playerPollId = req.params.playerPollId?.toString();
    const userId = req.params.userId?.toString();
    const requestTime = req.params.requestTime?.toString();

    if (!playerPollId) {
        return appResponse.prepareErrorResponse(
            res,
            ErrorsAdapter.Poll.createError(ErrorsAdapter.Poll.ErrorsEnum.PLAYER_POLL_NOT_FOUND)
        );
    }

    const { questionNumber, response } = req.body as {
        questionNumber: number;
        response?: string;
    };

    const updatedPoll = await playerPollService.Helpers.processAnswer({
        playerPollId,
        playerId: userId,
        questionNumber: Number(questionNumber),
        respondAt: requestTime ?? new Date().toISOString(),
        response,
    });

    return appResponse.prepareJsonResponse(res, updatedPoll);
}

export async function getMyConsents(req: Request, res: Response) {
    const userId = req.params.userId?.toString();
    const role = req.params.role as ConstantsGlobal.Account.ROLES_ENUM;
    const query =
        typeof req.query?.query === 'string' ? req.query.query.trim() : undefined;

    const consents = await playerPollService.Helpers.getMyConsents(userId, role, query);

    return appResponse.prepareJsonResponse(res, consents);
}

export async function withdrawConsent(req: Request, res: Response) {
    const consentId = req.params.consentId?.toString();
    const userId = req.params.userId?.toString();
    const role = req.params.role as ConstantsGlobal.Account.ROLES_ENUM;
    const { educatorReceivedRequest } = (req.body ?? {}) as {
        educatorReceivedRequest?: boolean;
    };

    const consent = await playerPollService.Helpers.withdrawConsent({
        consentId,
        userId,
        role,
        educatorReceivedRequest,
    });

    return appResponse.prepareJsonResponse(res, consent);
}

export default function setup(router: Router) {
    router.get(
        appRoute.getMap().poll.getQuestions,
        security.validateAuthenticatedRequest,
        getQuestions
    );

    router.get(
        appRoute.getMap().poll.getQuestion,
        security.validateAuthenticatedRequest,
        validateGetQuestion,
        getQuestion
    );

    router.post(
        appRoute.getMap().poll.startPoll,
        security.validateAuthenticatedRequest,
        validateStartPoll,
        startPoll
    );

    router.get(
        appRoute.getMap().poll.getPlayerPolls,
        security.validateAuthenticatedRequest,
        getPlayerPolls
    );

    router.get(
        appRoute.getMap().poll.getPlayerPoll,
        security.validateAuthenticatedRequest,
        security.validateParams,
        getPlayerPoll
    );

    router.post(
        appRoute.getMap().poll.sendAnswer,
        security.validateAuthenticatedRequest,
        security.validateParams,
        useRequestTime,
        validateSendAnswer,
        sendAnswer
    );

    router.get(
        appRoute.getMap().consents.getMy,
        security.validateAuthenticatedRequest,
        validateGetMyConsents,
        getMyConsents
    );

    router.post(
        appRoute.getMap().consents.withdraw,
        security.validateAuthenticatedRequest,
        validateWithdrawConsent,
        withdrawConsent
    );
}
