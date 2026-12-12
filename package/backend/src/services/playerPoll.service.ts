import { dbConnector } from '../core';
import * as model from '../models/PlayerPoll';
export import Model = model;
import { accountService, questionService } from '.';
import { ConstantsCourse, ConstantsGlobal } from '../core/constants';
import * as ErrorsAdapter from '../core/errorAdapter';
import {
    ConsentMethod,
    ConsentMethodEnum,
    ConsentStatusEnum,
    ConsentSummaryItem,
    SurveyConsentSubmissionPayload,
} from '../shared/rodo.contract';

class dbConnectorPlayerPoll extends dbConnector<
    Model.IDBPlayerPoll,
    Model.IPlayerPoll,
    Model.TIndexes
> {
    constructor() {
        super(Model.PlayerPoll);
    }
}

export const DB = new dbConnectorPlayerPoll();

const basicQuestionChecker = (answer: string, correctAnswer: string) =>
    answer === correctAnswer;

export const checkAnswersFunctions: {
    [key in ConstantsCourse.Question.TYPES_ENUM]: (
        answer: string,
        correctAnswer: string
    ) => boolean;
} = {
    [ConstantsCourse.Question.TYPES_ENUM.IMG_CHOOSE]: basicQuestionChecker,
    [ConstantsCourse.Question.TYPES_ENUM.MULTI_CHOOSE]: (
        answer: string,
        correctAnswer: string
    ) => {
        try {
            if (!answer || !correctAnswer) return false;
            const ansArr = JSON.parse(answer) as Array<number | string>;
            const corrAnsArr = JSON.parse(correctAnswer) as Array<number | string>;
            if (!Array.isArray(ansArr) || !Array.isArray(corrAnsArr)) return false;
            if (corrAnsArr.length !== ansArr.length || !ansArr.length) return false;
            for (let i = 0; i < ansArr.length; i++) {
                if (!corrAnsArr.includes(ansArr[i])) return false;
            }
            return true;
        } catch {
            return false;
        }
    },
    [ConstantsCourse.Question.TYPES_ENUM.SELECT_CORRECT_ORDER]: (
        answer: string,
        correctAnswer: string
    ) => {
        try {
            if (!answer || !correctAnswer) return false;
            const ansArr = JSON.parse(answer) as Array<number | string>;
            const corrAnsArr = JSON.parse(correctAnswer) as Array<number | string>;
            if (!Array.isArray(ansArr) || !Array.isArray(corrAnsArr)) return false;
            if (corrAnsArr.length !== ansArr.length || ansArr.length <= 1) return false;
            for (let i = 0; i < ansArr.length; i++) {
                if (ansArr[i] !== corrAnsArr[i]) return false;
            }
            return true;
        } catch {
            return false;
        }
    },
    [ConstantsCourse.Question.TYPES_ENUM.SINGLE_CHOOSE]: basicQuestionChecker,
    [ConstantsCourse.Question.TYPES_ENUM.TRUE_FALSE]: basicQuestionChecker,
};

export function checkAnswer(
    question: questionService.Model.IQuestion,
    answer?: string
): boolean {
    if (!question?.type) return false;
    if (question.correctAnswer === undefined || question.correctAnswer === null) {
        return false;
    }
    const checker = checkAnswersFunctions[question.type];
    if (!checker) return false;
    return checker(answer ?? '', question.correctAnswer);
}

export function calculateCategoryScores(
    answers: Model.IPlayerAnswer[]
): Model.ICategoryScore[] {
    return Object.values(ConstantsCourse.Module.CATEGORY).map((category) => {
        const points = answers
            .filter((ans) => ans.category === category)
            .reduce((sum, ans) => sum + (ans.points ?? 0), 0);

        return {
            category,
            points,
        };
    });
}

/**
 * Validates and normalizes an explicit survey consent submission against the allowed consent methods.
 */
export function parseConsentSubmission(
    consent: SurveyConsentSubmissionPayload | undefined,
    allowedMethods: readonly ConsentMethod[]
): {
    language: string;
    method: ConsentMethod;
    paperDocumentReference?: string;
} {
    const language =
        typeof consent?.language === 'string' ? consent.language.trim().toLowerCase() : '';

    if (
        consent?.accepted !== true ||
        !consent?.method ||
        !allowedMethods.includes(consent.method) ||
        language.length < 2
    ) {
        throw ErrorsAdapter.Poll.createError(ErrorsAdapter.Poll.ErrorsEnum.CONSENT_REQUIRED);
    }

    const trimmedRef =
        consent.method === ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT &&
        typeof consent.paperDocumentReference === 'string'
            ? consent.paperDocumentReference.trim()
            : '';

    return {
        language,
        method: consent.method,
        ...(trimmedRef ? { paperDocumentReference: trimmedRef } : {}),
    };
}

function toIsoDateString(value?: string | Date): string {
    if (!value) return '';
    return value instanceof Date ? value.toISOString() : value;
}

/**
 * Maps a PlayerPoll document into a non-health ConsentSummaryItem (never exposes answers, scores, or categoryScores).
 */
export function toConsentSummaryItem(poll: Model.IPlayerPoll): ConsentSummaryItem {
    const createdAtIso = toIsoDateString(poll.createdAt);

    return {
        id: poll._id?.toString() ?? '',
        pollId: poll._id?.toString() ?? '',
        surveyDate: createdAtIso || poll.consentGrantedAt || '',
        grantedAt: poll.consentGrantedAt || createdAtIso,
        ...(poll.consentWithdrawnAt ? { withdrawnAt: poll.consentWithdrawnAt } : {}),
        status: poll.consentStatus!,
        method: poll.consentMethod!,
        language: poll.consentLanguage || 'en',
        ...(poll.paperDocumentReference
            ? { paperDocumentReference: poll.paperDocumentReference }
            : {}),
        ...(poll.mentorId
            ? { subjectDisplayName: `${poll.firstName || ''} ${poll.lastName || ''}`.trim() }
            : {}),
        ...(poll.withdrawalChannel ? { withdrawalChannel: poll.withdrawalChannel } : {}),
    };
}

function isConsentOwner(
    poll: Model.IPlayerPoll,
    userId: string,
    role: ConstantsGlobal.Account.ROLES_ENUM
): boolean {
    if (role === ConstantsGlobal.Account.ROLES_ENUM.MENTOR) {
        return (
            poll.mentorId?.toString() === userId ||
            poll.playerId?.toString() === userId
        );
    }
    if (role === ConstantsGlobal.Account.ROLES_ENUM.SENIOR) {
        return poll.playerId?.toString() === userId && !poll.mentorId;
    }
    return false;
}

export namespace Helpers {
    export async function createPlayerPoll(
        dto: Model.StartPollDTO
    ): Promise<Model.IPlayerPoll | null> {
        const isMentor = dto.role === ConstantsGlobal.Account.ROLES_ENUM.MENTOR;
        let firstName = dto.firstName?.trim() ?? '';
        let lastName = dto.lastName?.trim() ?? '';

        if (isMentor && (!firstName || !lastName)) {
            throw ErrorsAdapter.Poll.createError(
                ErrorsAdapter.Poll.ErrorsEnum.SENIOR_DETAILS_REQUIRED
            );
        }

        const allowedMethods: readonly ConsentMethod[] = isMentor
            ? [
                ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT,
            ]
            : [ConsentMethodEnum.SENIOR_SELF_CHECKBOX];

        const { language, method, paperDocumentReference } = parseConsentSubmission(
            dto.consent,
            allowedMethods
        );

        if (!isMentor && (!firstName || !lastName)) {
            const account = await accountService.DB.Find.byId(dto.playerId);
            if (!account) {
                throw ErrorsAdapter.Global.createError(
                    ErrorsAdapter.Global.ErrorsEnum.USER_NOT_FOUND
                );
            }
            firstName = firstName || account.firstName || '';
            lastName = lastName || account.lastName || '';
        }

        const initialCategoryScores = calculateCategoryScores([]);

        return await DB.create({
            answers: [],
            categoryScores: initialCategoryScores,
            consentGrantedAt: new Date().toISOString(),
            consentLanguage: language,
            consentMethod: method,
            consentStatus: ConsentStatusEnum.GRANTED,
            ...(paperDocumentReference ? { paperDocumentReference } : {}),
            firstName,
            lastName,
            ...(isMentor ? { mentorId: dto.playerId } : {}),
            playerId: dto.playerId,
            score: 0,
            status: ConstantsCourse.Game.STATUS_ENUM.STARTED,
        });
    }

    export async function processAnswer(
        answerDTO: Model.ProcessAnswerDTO
    ): Promise<Model.IPlayerPoll | null> {
        const question = await questionService.Helpers.getByQuestionNumber(
            answerDTO.questionNumber
        );
        if (!question) {
            throw ErrorsAdapter.Poll.createError(
                ErrorsAdapter.Poll.ErrorsEnum.QUESTION_NOT_FOUND
            );
        }

        const playerPoll = await DB.Find.byId(answerDTO.playerPollId);
        if (!playerPoll) {
            throw ErrorsAdapter.Poll.createError(
                ErrorsAdapter.Poll.ErrorsEnum.PLAYER_POLL_NOT_FOUND
            );
        }

        const isOwner =
            playerPoll.playerId?.toString() === answerDTO.playerId ||
            playerPoll.mentorId?.toString() === answerDTO.playerId;

        if (!isOwner) {
            throw ErrorsAdapter.Poll.createError(
                ErrorsAdapter.Poll.ErrorsEnum.PLAYER_POLL_NOT_FOUND
            );
        }

        if (playerPoll.status === ConstantsCourse.Game.STATUS_ENUM.FINISHED) {
            throw ErrorsAdapter.Poll.createError(
                ErrorsAdapter.Poll.ErrorsEnum.POLL_ALREADY_FINISHED
            );
        }

        if (!playerPoll.consentStatus) {
            throw ErrorsAdapter.Poll.createError(ErrorsAdapter.Poll.ErrorsEnum.CONSENT_REQUIRED);
        }
        if (playerPoll.consentStatus !== ConsentStatusEnum.GRANTED) {
            throw ErrorsAdapter.Poll.createError(ErrorsAdapter.Poll.ErrorsEnum.CONSENT_WITHDRAWN);
        }

        const isCorrect = checkAnswer(question, answerDTO.response);
        const points = isCorrect ? 1 : 0;

        const answers = [...(playerPoll.answers ?? [])];
        const existingIndex = answers.findIndex(
            (ans) => ans.questionNumber === answerDTO.questionNumber
        );

        const answerEntry: Model.IPlayerAnswer = {
            category: question.category,
            correctAnswer: question.correctAnswer,
            points,
            questionNumber: answerDTO.questionNumber,
            respondAt: answerDTO.respondAt,
            response: answerDTO.response ?? '',
        };

        if (existingIndex >= 0) {
            answers[existingIndex] = answerEntry;
        } else {
            answers.push(answerEntry);
        }

        const categoryScores = calculateCategoryScores(answers);
        const score = answers.reduce((sum, ans) => sum + (ans.points ?? 0), 0);

        const allQuestions = (await questionService.DB.Get.all()) ?? [];
        const totalQuestionsCount = allQuestions.length;
        const isFinished =
            totalQuestionsCount > 0 && answers.length >= totalQuestionsCount;

        const status = isFinished
            ? ConstantsCourse.Game.STATUS_ENUM.FINISHED
            : ConstantsCourse.Game.STATUS_ENUM.STARTED;

        return await DB.update(playerPoll._id!, {
            ...playerPoll,
            answers: isFinished ? [] : answers,
            categoryScores,
            score,
            status,
        });
    }

    /**
     * Lists consent summaries owned by the authenticated user without exposing any health or score fields.
     */
    export async function getMyConsents(
        userId: string,
        role: ConstantsGlobal.Account.ROLES_ENUM,
        query?: string
    ): Promise<ConsentSummaryItem[]> {
        const conditions =
            role === ConstantsGlobal.Account.ROLES_ENUM.MENTOR
                ? { $or: [{ mentorId: userId }, { playerId: userId }] }
                : { playerId: userId };

        const polls = (await DB.Find.byQuery(conditions)) ?? [];
        const ownedConsentedPolls = polls.filter(
            (poll) =>
                Boolean(poll.consentStatus) && isConsentOwner(poll, userId, role)
        );

        const normalizedQuery = query?.trim().toLowerCase() ?? '';
        const filteredPolls = normalizedQuery
            ? ownedConsentedPolls.filter((poll) => {
                const idMatch = (poll._id?.toString() ?? '')
                    .toLowerCase()
                    .includes(normalizedQuery);
                const nameMatch = `${poll.firstName || ''} ${poll.lastName || ''}`
                    .trim()
                    .toLowerCase()
                    .includes(normalizedQuery);
                const paperRefMatch = (poll.paperDocumentReference ?? '')
                    .toLowerCase()
                    .includes(normalizedQuery);
                return idMatch || nameMatch || paperRefMatch;
            })
            : ownedConsentedPolls;

        return filteredPolls
            .map(toConsentSummaryItem)
            .sort(
                (a, b) =>
                    new Date(b.grantedAt || b.surveyDate || 0).getTime() -
                    new Date(a.grantedAt || a.surveyDate || 0).getTime()
            );
    }

    /**
     * Irreversibly withdraws consent on a PlayerPoll and wipes all health/answer/score fields.
     */
    export async function withdrawConsent({
        consentId,
        userId,
        role,
        educatorReceivedRequest,
    }: {
        consentId: string;
        userId: string;
        role: ConstantsGlobal.Account.ROLES_ENUM;
        educatorReceivedRequest?: boolean;
    }): Promise<ConsentSummaryItem> {
        const poll = await DB.Find.byId(consentId);
        if (!poll || !poll.consentStatus || !isConsentOwner(poll, userId, role)) {
            throw ErrorsAdapter.Poll.createError(
                ErrorsAdapter.Poll.ErrorsEnum.CONSENT_NOT_FOUND
            );
        }

        if (poll.consentStatus === ConsentStatusEnum.WITHDRAWN) {
            throw ErrorsAdapter.Poll.createError(
                ErrorsAdapter.Poll.ErrorsEnum.CONSENT_ALREADY_WITHDRAWN
            );
        }

        const isMentorAssisted = Boolean(poll.mentorId);
        if (isMentorAssisted && educatorReceivedRequest !== true) {
            throw ErrorsAdapter.Poll.createError(
                ErrorsAdapter.Poll.ErrorsEnum.EDUCATOR_WITHDRAWAL_DECLARATION_REQUIRED
            );
        }

        const withdrawalChannel: ConsentSummaryItem['withdrawalChannel'] =
            poll.mentorId?.toString() === userId ? 'EDUCATOR_UI' : 'SELF_UI';
        const isSeniorSelf =
            role === ConstantsGlobal.Account.ROLES_ENUM.SENIOR && !poll.mentorId;
        const nowIso = new Date().toISOString();

        const updatedPoll = await DB.update((poll._id ?? consentId).toString(), {
            ...poll,
            consentStatus: ConsentStatusEnum.WITHDRAWN,
            consentWithdrawnAt: nowIso,
            withdrawalChannel,
            answers: [],
            categoryScores: [],
            score: 0,
            ...(isSeniorSelf ? { firstName: '', lastName: '' } : {}),
        });

        if (!updatedPoll) {
            throw ErrorsAdapter.Poll.createError(
                ErrorsAdapter.Poll.ErrorsEnum.CONSENT_NOT_FOUND
            );
        }

        return toConsentSummaryItem(updatedPoll);
    }
}
