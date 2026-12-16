import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Request, Response, NextFunction, Router } from 'express';
import {
    getQuestions,
    getQuestion,
    startPoll,
    getPlayerPolls,
    getPlayerPoll,
    sendAnswer,
    getMyConsents,
    withdrawConsent,
    default as setupPoll,
} from '../../src/controllers/poll.controller';
import {
    validateGetQuestion,
    validateStartPoll,
    validateSendAnswer,
    validateGetMyConsents,
    validateWithdrawConsent,
} from '../../src/middlewares/validators/poll';
import { accountService, playerPollService, questionService } from '../../src/services';
import { ConstantsCourse, ConstantsGlobal } from '../../src/core/constants';
import { ApiError } from '../../src/core/errorAdapter';
import {
    ConsentMethodEnum,
    ConsentStatusEnum,
} from '../../src/shared/rodo.contract';

function createMockReqRes(reqOptions: Partial<Request> = {}) {
    const req = {
        body: {},
        params: {},
        headers: {},
        ...reqOptions,
    } as unknown as Request;

    const res = {} as Response;
    res.status = vi.fn().mockReturnValue(res);
    res.json = vi.fn().mockReturnValue(res);
    res.send = vi.fn().mockReturnValue(res);

    return { req, res };
}

describe('poll.controller', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    describe('getQuestions', () => {
        it('should return all sorted questions', async () => {
            const mockQuestions = [
                {
                    _id: 'q1',
                    questionNumber: 1,
                    question: 'poll.q1',
                    category: ConstantsCourse.Module.CATEGORY.MENTAL_HEALTH,
                    type: ConstantsCourse.Question.TYPES_ENUM.SINGLE_CHOOSE,
                    correctAnswer: '0',
                },
            ];

            vi.spyOn(questionService.Helpers, 'getAllSorted').mockResolvedValue(
                mockQuestions
            );

            const { req, res } = createMockReqRes();
            await getQuestions(req, res);

            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(mockQuestions);
        });
    });

    describe('getQuestion', () => {
        it('should return a question by questionNumber', async () => {
            const mockQuestion = {
                _id: 'q1',
                questionNumber: 1,
                question: 'poll.q1',
                category: ConstantsCourse.Module.CATEGORY.MENTAL_HEALTH,
                type: ConstantsCourse.Question.TYPES_ENUM.SINGLE_CHOOSE,
                correctAnswer: '0',
            };

            vi.spyOn(
                questionService.Helpers,
                'getByQuestionNumber'
            ).mockResolvedValue(mockQuestion);

            const { req, res } = createMockReqRes({
                params: { questionNumber: '1' } as any,
            });
            await getQuestion(req, res);

            expect(
                questionService.Helpers.getByQuestionNumber
            ).toHaveBeenCalledWith(1);
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(mockQuestion);
        });

        it('should return 404 error response when question is not found', async () => {
            vi.spyOn(
                questionService.Helpers,
                'getByQuestionNumber'
            ).mockResolvedValue(null);

            const { req, res } = createMockReqRes({
                params: { questionNumber: '99' } as any,
            });
            await getQuestion(req, res);

            expect(res.status).toHaveBeenCalledWith(404);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: 'QUESTION_NOT_FOUND',
                    success: false,
                })
            );
        });
    });

    describe('startPoll', () => {
        it('should create and return a new PlayerPoll for MENTOR with educator consent', async () => {
            const mockPoll: playerPollService.Model.IPlayerPoll = {
                _id: 'poll-1',
                playerId: 'mentor-1',
                mentorId: 'mentor-1',
                firstName: 'Anna',
                lastName: 'Kowalska',
                consentMethod: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                consentStatus: ConsentStatusEnum.GRANTED,
                consentLanguage: 'pl',
                consentGrantedAt: '2026-12-11T19:00:00.000Z',
                status: ConstantsCourse.Game.STATUS_ENUM.STARTED,
                answers: [],
                categoryScores: [],
                score: 0,
            };

            const createPollSpy = vi
                .spyOn(playerPollService.Helpers, 'createPlayerPoll')
                .mockResolvedValue(mockPoll);

            const educatorConsent = {
                accepted: true,
                method: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                language: 'pl',
            };

            const { req, res } = createMockReqRes({
                params: {
                    userId: 'mentor-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                } as any,
                body: {
                    firstName: 'Anna',
                    lastName: 'Kowalska',
                    consent: educatorConsent,
                },
            });

            await startPoll(req, res);

            expect(createPollSpy).toHaveBeenCalledWith({
                playerId: 'mentor-1',
                role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                firstName: 'Anna',
                lastName: 'Kowalska',
                consent: educatorConsent,
            });
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(mockPoll);
        });

        it('should create exactly one poll with _id, mentorId, trimmed names, and server consentGrantedAt on single MENTOR startPoll call', async () => {
            const createDbSpy = vi
                .spyOn(playerPollService.DB, 'create')
                .mockImplementation(async (payload) => ({
                    _id: 'poll-mentor-single-1',
                    ...payload,
                }));

            const { req, res } = createMockReqRes({
                params: {
                    userId: 'mentor-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                } as any,
                body: {
                    firstName: '  Anna  ',
                    lastName: '  Kowalska  ',
                    consent: {
                        accepted: true,
                        method: ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT,
                        language: 'PL',
                        paperDocumentReference: ' FORM-77 ',
                    },
                },
            });
            const next = vi.fn() as NextFunction;

            const beforeMs = Date.now();
            validateStartPoll(req, res, next);
            expect(next).toHaveBeenCalledTimes(1);

            await startPoll(req, res);
            const afterMs = Date.now();

            expect(createDbSpy).toHaveBeenCalledTimes(1);
            expect(res.status).toHaveBeenCalledWith(200);

            const responsePayload = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
            expect(responsePayload).toMatchObject({
                _id: 'poll-mentor-single-1',
                playerId: 'mentor-1',
                mentorId: 'mentor-1',
                firstName: 'Anna',
                lastName: 'Kowalska',
                consentStatus: ConsentStatusEnum.GRANTED,
                consentMethod: ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT,
                consentLanguage: 'pl',
                paperDocumentReference: 'FORM-77',
            });
            const grantedAtMs = Date.parse(responsePayload.consentGrantedAt);
            expect(Number.isNaN(grantedAtMs)).toBe(false);
            expect(grantedAtMs).toBeGreaterThanOrEqual(beforeMs);
            expect(grantedAtMs).toBeLessThanOrEqual(afterMs);
        });

        it('should pass consent in DTO for SENIOR startPoll', async () => {
            const mockPoll: playerPollService.Model.IPlayerPoll = {
                _id: 'poll-senior-1',
                playerId: 'senior-1',
                firstName: 'Jan',
                lastName: 'Nowak',
                status: ConstantsCourse.Game.STATUS_ENUM.STARTED,
                answers: [],
                categoryScores: [],
                score: 0,
            };

            const createPollSpy = vi
                .spyOn(playerPollService.Helpers, 'createPlayerPoll')
                .mockResolvedValue(mockPoll);

            const consentPayload = {
                accepted: true,
                method: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
                language: 'pl',
            };

            const { req, res } = createMockReqRes({
                params: {
                    userId: 'senior-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                } as any,
                body: {
                    consent: consentPayload,
                },
            });

            await startPoll(req, res);

            expect(createPollSpy).toHaveBeenCalledWith({
                playerId: 'senior-1',
                role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                firstName: undefined,
                lastName: undefined,
                consent: consentPayload,
            });
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(mockPoll);
        });
    });

    describe('getPlayerPolls', () => {
        it('should query finished polls for a SENIOR user and sort descending by createdAt', async () => {
            const olderPoll = {
                _id: 'poll-1',
                playerId: 'senior-1',
                firstName: 'Jan',
                lastName: 'Nowak',
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                score: 8,
                createdAt: '2026-10-20T10:00:00.000Z',
            };
            const withdrawnPoll = {
                _id: 'poll-withdrawn',
                playerId: 'senior-1',
                firstName: 'Jan',
                lastName: 'Nowak',
                consentStatus: ConsentStatusEnum.WITHDRAWN,
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                score: 5,
                createdAt: '2026-10-21T10:00:00.000Z',
            };
            const newerPoll = {
                _id: 'poll-2',
                playerId: 'senior-1',
                firstName: 'Jan',
                lastName: 'Nowak',
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                score: 10,
                createdAt: '2026-10-21T12:00:00.000Z',
            };

            const findSpy = vi
                .spyOn(playerPollService.DB.Find, 'byQuery')
                .mockResolvedValue([olderPoll, withdrawnPoll, newerPoll] as any[]);

            const { req, res } = createMockReqRes({
                params: {
                    userId: 'senior-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                } as any,
            });

            await getPlayerPolls(req, res);

            expect(findSpy).toHaveBeenCalledWith({
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                playerId: 'senior-1',
            });
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith([newerPoll, olderPoll]);
        });

        it('should query finished polls for a MENTOR user with $or condition on mentorId and playerId', async () => {
            const mentorPolls = [
                {
                    _id: 'poll-3',
                    playerId: 'mentor-1',
                    mentorId: 'mentor-1',
                    firstName: 'Anna',
                    lastName: 'Kowalska',
                    status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                    score: 9,
                    createdAt: '2026-10-22T09:00:00.000Z',
                },
            ] as any[];

            const findSpy = vi
                .spyOn(playerPollService.DB.Find, 'byQuery')
                .mockResolvedValue(mentorPolls);

            const { req, res } = createMockReqRes({
                params: {
                    userId: 'mentor-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                } as any,
            });

            await getPlayerPolls(req, res);

            expect(findSpy).toHaveBeenCalledWith({
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                $or: [{ mentorId: 'mentor-1' }, { playerId: 'mentor-1' }],
            });
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(mentorPolls);
        });
    });

    describe('getPlayerPoll', () => {
        it('should return a PlayerPoll by playerPollId', async () => {
            const mockPoll = {
                _id: 'poll-1',
                playerId: 'senior-1',
                firstName: 'Jan',
                lastName: 'Nowak',
                status: ConstantsCourse.Game.STATUS_ENUM.STARTED,
                score: 2,
            } as any;

            vi.spyOn(playerPollService.DB.Find, 'byId').mockResolvedValue(mockPoll);

            const { req, res } = createMockReqRes({
                params: { playerPollId: 'poll-1', userId: 'senior-1' } as any,
            });

            await getPlayerPoll(req, res);

            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(mockPoll);
        });

        it('should return 404 when PlayerPoll is not found', async () => {
            vi.spyOn(playerPollService.DB.Find, 'byId').mockResolvedValue(null);

            const { req, res } = createMockReqRes({
                params: { playerPollId: 'poll-missing', userId: 'senior-1' } as any,
            });

            await getPlayerPoll(req, res);

            expect(res.status).toHaveBeenCalledWith(404);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: 'PLAYER_POLL_NOT_FOUND',
                    success: false,
                })
            );
        });

        it('should return 404 when SENIOR user tries to access poll belonging to another user (IDOR protection)', async () => {
            const otherUserPoll = {
                _id: 'poll-other',
                playerId: 'senior-victim',
                firstName: 'Adam',
                lastName: 'Kowalski',
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                score: 10,
            } as any;

            vi.spyOn(playerPollService.DB.Find, 'byId').mockResolvedValue(otherUserPoll);

            const { req, res } = createMockReqRes({
                params: {
                    playerPollId: 'poll-other',
                    userId: 'senior-attacker',
                    role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                } as any,
            });

            await getPlayerPoll(req, res);

            expect(res.status).toHaveBeenCalledWith(404);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: 'PLAYER_POLL_NOT_FOUND',
                    success: false,
                })
            );
        });

        it('should return 404 when MENTOR user tries to access poll not belonging to them or their mentees', async () => {
            const otherMentorPoll = {
                _id: 'poll-other-mentor',
                playerId: 'senior-2',
                mentorId: 'mentor-2',
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
            } as any;

            vi.spyOn(playerPollService.DB.Find, 'byId').mockResolvedValue(otherMentorPoll);

            const { req, res } = createMockReqRes({
                params: {
                    playerPollId: 'poll-other-mentor',
                    userId: 'mentor-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                } as any,
            });

            await getPlayerPoll(req, res);

            expect(res.status).toHaveBeenCalledWith(404);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: 'PLAYER_POLL_NOT_FOUND',
                    success: false,
                })
            );
        });

        it('should return 200 when MENTOR user accesses a poll with matching mentorId', async () => {
            const menteePoll = {
                _id: 'poll-mentee',
                playerId: 'senior-under-mentor',
                mentorId: 'mentor-1',
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
            } as any;

            vi.spyOn(playerPollService.DB.Find, 'byId').mockResolvedValue(menteePoll);

            const { req, res } = createMockReqRes({
                params: {
                    playerPollId: 'poll-mentee',
                    userId: 'mentor-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                } as any,
            });

            await getPlayerPoll(req, res);

            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(menteePoll);
        });
    });

    describe('sendAnswer', () => {
        it('should process an answer and return the updated PlayerPoll', async () => {
            const updatedPoll = {
                _id: 'poll-1',
                playerId: 'senior-1',
                firstName: 'Jan',
                lastName: 'Nowak',
                status: ConstantsCourse.Game.STATUS_ENUM.STARTED,
                score: 1,
                answers: [
                    {
                        questionNumber: 1,
                        category: ConstantsCourse.Module.CATEGORY.MENTAL_HEALTH,
                        points: 1,
                        response: '2',
                    },
                ],
                categoryScores: [
                    {
                        category: ConstantsCourse.Module.CATEGORY.MENTAL_HEALTH,
                        points: 1,
                    },
                ],
            } as any;

            const processSpy = vi
                .spyOn(playerPollService.Helpers, 'processAnswer')
                .mockResolvedValue(updatedPoll);

            const { req, res } = createMockReqRes({
                params: {
                    playerPollId: 'poll-1',
                    userId: 'senior-1',
                    requestTime: '2026-10-20T19:00:00.000Z',
                } as any,
                body: {
                    questionNumber: 1,
                    response: '2',
                },
            });

            await sendAnswer(req, res);

            expect(processSpy).toHaveBeenCalledWith({
                playerPollId: 'poll-1',
                playerId: 'senior-1',
                questionNumber: 1,
                response: '2',
                respondAt: '2026-10-20T19:00:00.000Z',
            });
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(updatedPoll);
        });
    });

    describe('poll validators', () => {
        it('validateGetQuestion should call next() for valid questionNumber >= 1', () => {
            const { req, res } = createMockReqRes({
                params: { questionNumber: '5' } as any,
            });
            const next = vi.fn() as NextFunction;

            validateGetQuestion(req, res, next);
            expect(next).toHaveBeenCalled();
        });

        it('validateGetQuestion should throw ApiError for questionNumber < 1', () => {
            const { req, res } = createMockReqRes({
                params: { questionNumber: '0' } as any,
            });
            const next = vi.fn() as NextFunction;

            expect(() => validateGetQuestion(req, res, next)).toThrowError(ApiError);
            expect(next).not.toHaveBeenCalled();
        });

        it('validateStartPoll should require firstName and lastName (VALIDATION_ERROR) for MENTOR role', () => {
            const { req, res } = createMockReqRes({
                params: { role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR } as any,
                body: {
                    firstName: 'Anna',
                    consent: {
                        accepted: true,
                        method: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                        language: 'pl',
                    },
                },
            });
            const next = vi.fn() as NextFunction;

            try {
                validateStartPoll(req, res, next);
                expect.unreachable('Expected VALIDATION_ERROR');
            } catch (error) {
                expect(error).toBeInstanceOf(ApiError);
                expect((error as ApiError).name).toBe('VALIDATION_ERROR');
            }
            expect(next).not.toHaveBeenCalled();
        });

        it('validateStartPoll should reject whitespace-only firstName or lastName with VALIDATION_ERROR for MENTOR role', () => {
            const whitespaceBodies = [
                {
                    firstName: '   ',
                    lastName: 'Kowalska',
                    consent: {
                        accepted: true,
                        method: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                        language: 'pl',
                    },
                },
                {
                    firstName: 'Anna',
                    lastName: '   ',
                    consent: {
                        accepted: true,
                        method: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                        language: 'pl',
                    },
                },
            ];

            for (const body of whitespaceBodies) {
                const { req, res } = createMockReqRes({
                    params: { role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR } as any,
                    body,
                });
                const next = vi.fn() as NextFunction;

                try {
                    validateStartPoll(req, res, next);
                    expect.unreachable('Expected VALIDATION_ERROR');
                } catch (error) {
                    expect(error).toBeInstanceOf(ApiError);
                    expect((error as ApiError).name).toBe('VALIDATION_ERROR');
                }
                expect(next).not.toHaveBeenCalled();
            }
        });

        it('validateStartPoll should pass and sanitize req.body for MENTOR role with EDUCATOR_ORAL_CONFIRMATION', () => {
            const { req, res } = createMockReqRes({
                params: { role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR } as any,
                body: {
                    firstName: ' Anna ',
                    lastName: ' Kowalska ',
                    consent: {
                        accepted: true,
                        method: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                        language: ' pl ',
                    },
                },
            });
            const next = vi.fn() as NextFunction;

            validateStartPoll(req, res, next);
            expect(next).toHaveBeenCalled();
            expect(req.body).toEqual({
                firstName: 'Anna',
                lastName: 'Kowalska',
                consent: {
                    accepted: true,
                    method: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                    language: 'pl',
                },
            });
        });

        it('validateStartPoll should pass and sanitize req.body for MENTOR role with EDUCATOR_PAPER_STATEMENT and paperDocumentReference', () => {
            const { req, res } = createMockReqRes({
                params: { role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR } as any,
                body: {
                    firstName: 'Anna',
                    lastName: 'Kowalska',
                    consent: {
                        accepted: true,
                        method: ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT,
                        language: 'pl',
                        paperDocumentReference: ' FORM-01 ',
                    },
                },
            });
            const next = vi.fn() as NextFunction;

            validateStartPoll(req, res, next);
            expect(next).toHaveBeenCalled();
            expect(req.body.consent.paperDocumentReference).toBe('FORM-01');
        });

        it('validateStartPoll should throw CONSENT_REQUIRED (400) for MENTOR role when consent is missing, accepted is false, or method is invalid (e.g. SENIOR_SELF_CHECKBOX)', () => {
            const invalidBodies = [
                { firstName: 'Anna', lastName: 'Kowalska' },
                {
                    firstName: 'Anna',
                    lastName: 'Kowalska',
                    consent: {
                        accepted: false,
                        method: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                        language: 'pl',
                    },
                },
                {
                    firstName: 'Anna',
                    lastName: 'Kowalska',
                    consent: {
                        accepted: true,
                        method: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
                        language: 'pl',
                    },
                },
                {
                    firstName: 'Anna',
                    lastName: 'Kowalska',
                    consent: {
                        accepted: true,
                        method: 'INVALID_METHOD',
                        language: 'pl',
                    },
                },
                {
                    firstName: 'Anna',
                    lastName: 'Kowalska',
                    consent: {
                        accepted: true,
                        method: ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT,
                        language: 'pl',
                        paperDocumentReference: 'x'.repeat(121),
                    },
                },
            ];

            for (const body of invalidBodies) {
                const { req, res } = createMockReqRes({
                    params: { role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR } as any,
                    body,
                });
                const next = vi.fn() as NextFunction;

                try {
                    validateStartPoll(req, res, next);
                    expect.unreachable('Expected CONSENT_REQUIRED error');
                } catch (error) {
                    expect(error).toBeInstanceOf(ApiError);
                    expect((error as ApiError).name).toBe('CONSENT_REQUIRED');
                    expect((error as ApiError).httpCode).toBe(400);
                }
                expect(next).not.toHaveBeenCalled();
            }
        });

        it('validateStartPoll should pass for SENIOR role with valid explicit consent', () => {
            const { req, res } = createMockReqRes({
                params: { role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR } as any,
                body: {
                    consent: {
                        accepted: true,
                        method: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
                        language: 'pl',
                    },
                },
            });
            const next = vi.fn() as NextFunction;

            validateStartPoll(req, res, next);
            expect(next).toHaveBeenCalled();
        });

        it('validateStartPoll should throw CONSENT_REQUIRED (400) for SENIOR role when consent is missing', () => {
            const { req, res } = createMockReqRes({
                params: { role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR } as any,
                body: {},
            });
            const next = vi.fn() as NextFunction;

            try {
                validateStartPoll(req, res, next);
                expect.unreachable('Expected CONSENT_REQUIRED error');
            } catch (error) {
                expect(error).toBeInstanceOf(ApiError);
                expect((error as ApiError).name).toBe('CONSENT_REQUIRED');
                expect((error as ApiError).httpCode).toBe(400);
            }
            expect(next).not.toHaveBeenCalled();
        });

        it('validateStartPoll should throw CONSENT_REQUIRED (400) for SENIOR role when accepted is false', () => {
            const { req, res } = createMockReqRes({
                params: { role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR } as any,
                body: {
                    consent: {
                        accepted: false,
                        method: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
                        language: 'pl',
                    },
                },
            });
            const next = vi.fn() as NextFunction;

            try {
                validateStartPoll(req, res, next);
                expect.unreachable('Expected CONSENT_REQUIRED error');
            } catch (error) {
                expect(error).toBeInstanceOf(ApiError);
                expect((error as ApiError).name).toBe('CONSENT_REQUIRED');
                expect((error as ApiError).httpCode).toBe(400);
            }
            expect(next).not.toHaveBeenCalled();
        });

        it('validateStartPoll should throw CONSENT_REQUIRED (400) for SENIOR role when method or language is invalid', () => {
            const invalidCases = [
                {
                    accepted: true,
                    method: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                    language: 'pl',
                },
                {
                    accepted: true,
                    method: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
                    language: 'x',
                },
            ];

            for (const consent of invalidCases) {
                const { req, res } = createMockReqRes({
                    params: { role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR } as any,
                    body: { consent },
                });
                const next = vi.fn() as NextFunction;

                try {
                    validateStartPoll(req, res, next);
                    expect.unreachable('Expected CONSENT_REQUIRED error');
                } catch (error) {
                    expect(error).toBeInstanceOf(ApiError);
                    expect((error as ApiError).name).toBe('CONSENT_REQUIRED');
                    expect((error as ApiError).httpCode).toBe(400);
                }
                expect(next).not.toHaveBeenCalled();
            }
        });

        it('validateSendAnswer should validate questionNumber and response', () => {
            const { req, res } = createMockReqRes({
                body: { questionNumber: 1, response: '0' },
            });
            const next = vi.fn() as NextFunction;

            validateSendAnswer(req, res, next);
            expect(next).toHaveBeenCalled();
        });

        it('validateSendAnswer should throw ApiError when questionNumber is missing', () => {
            const { req, res } = createMockReqRes({
                body: { response: '0' },
            });
            const next = vi.fn() as NextFunction;

            expect(() => validateSendAnswer(req, res, next)).toThrowError(ApiError);
            expect(next).not.toHaveBeenCalled();
        });

        it('validateGetMyConsents should normalize req.query.query and allow empty/optional query', () => {
            const next1 = vi.fn() as NextFunction;
            const { req: req1, res: res1 } = createMockReqRes({
                query: { query: '  Kowalska  ' } as any,
            });
            validateGetMyConsents(req1, res1, next1);
            expect(next1).toHaveBeenCalled();
            expect(req1.query.query).toBe('Kowalska');

            const next2 = vi.fn() as NextFunction;
            const { req: req2, res: res2 } = createMockReqRes({
                query: { query: '' } as any,
            });
            validateGetMyConsents(req2, res2, next2);
            expect(next2).toHaveBeenCalled();

            const next3 = vi.fn() as NextFunction;
            const { req: req3, res: res3 } = createMockReqRes({
                query: { query: 'a'.repeat(101) } as any,
            });
            try {
                validateGetMyConsents(req3, res3, next3);
                expect.unreachable('Expected VALIDATION_ERROR');
            } catch (error) {
                expect(error).toBeInstanceOf(ApiError);
                expect((error as ApiError).name).toBe('VALIDATION_ERROR');
            }
            expect(next3).not.toHaveBeenCalled();
        });

        it('validateWithdrawConsent should validate consentId and body and reject status re-toggle attempts', () => {
            const nextValid = vi.fn() as NextFunction;
            const { req: validReq, res: validRes } = createMockReqRes({
                params: {
                    consentId: ' poll-1 ',
                    userId: 'senior-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                } as any,
                body: { confirmWithdrawal: true },
            });
            validateWithdrawConsent(validReq, validRes, nextValid);
            expect(nextValid).toHaveBeenCalled();
            expect(validReq.params.consentId).toBe('poll-1');

            const invalidCases = [
                {
                    params: { consentId: '   ', userId: 'senior-1' },
                    body: { confirmWithdrawal: true },
                },
                {
                    params: { consentId: 'poll-1', userId: 'senior-1' },
                    body: { confirmWithdrawal: false },
                },
                {
                    params: { consentId: 'poll-1', userId: 'senior-1' },
                    body: {},
                },
                {
                    params: { consentId: 'poll-1', userId: 'senior-1' },
                    body: { confirmWithdrawal: true, status: ConsentStatusEnum.GRANTED },
                },
            ];

            for (const testCase of invalidCases) {
                const { req, res } = createMockReqRes({
                    params: testCase.params as any,
                    body: testCase.body,
                });
                const next = vi.fn() as NextFunction;

                try {
                    validateWithdrawConsent(req, res, next);
                    expect.unreachable('Expected VALIDATION_ERROR');
                } catch (error) {
                    expect(error).toBeInstanceOf(ApiError);
                    expect((error as ApiError).name).toBe('VALIDATION_ERROR');
                }
                expect(next).not.toHaveBeenCalled();
            }
        });
    });

    describe('getMyConsents', () => {
        it('should return 200 with consent summaries for authenticated user and trimmed query', async () => {
            const summaries = [
                {
                    id: 'poll-1',
                    pollId: 'poll-1',
                    surveyDate: '2026-12-10T10:00:00.000Z',
                    grantedAt: '2026-12-10T10:00:00.000Z',
                    status: ConsentStatusEnum.GRANTED,
                    method: ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                    language: 'pl',
                    subjectDisplayName: 'Anna Kowalska',
                },
            ];

            const spy = vi
                .spyOn(playerPollService.Helpers, 'getMyConsents')
                .mockResolvedValue(summaries);

            const { req, res } = createMockReqRes({
                params: {
                    userId: 'mentor-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                } as any,
                query: { query: ' Anna ' } as any,
            });

            await getMyConsents(req, res);

            expect(spy).toHaveBeenCalledWith(
                'mentor-1',
                ConstantsGlobal.Account.ROLES_ENUM.MENTOR,
                'Anna'
            );
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(summaries);
        });
    });

    describe('withdrawConsent', () => {
        it('should withdraw consent, wipe health data, and hide poll from subsequent getPlayerPolls and getPlayerPoll', async () => {
            let storedPoll: playerPollService.Model.IPlayerPoll = {
                _id: 'poll-senior-1',
                playerId: 'senior-1',
                firstName: 'Jan',
                lastName: 'Nowak',
                consentStatus: ConsentStatusEnum.GRANTED,
                consentMethod: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
                consentLanguage: 'pl',
                consentGrantedAt: '2026-12-10T10:00:00.000Z',
                createdAt: '2026-12-10T10:00:00.000Z',
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                answers: [{ questionNumber: 1, points: 1, response: '1' }],
                categoryScores: [
                    { category: ConstantsCourse.Module.CATEGORY.MENTAL_HEALTH, points: 1 },
                ],
                score: 1,
            };

            vi.spyOn(playerPollService.DB.Find, 'byId').mockImplementation(
                async (id: string) => (id === 'poll-senior-1' ? storedPoll : null)
            );
            vi.spyOn(playerPollService.DB.Find, 'byQuery').mockImplementation(
                async () => [storedPoll]
            );
            vi.spyOn(playerPollService.DB, 'update').mockImplementation(
                async (_id, payload) => {
                    storedPoll = { ...storedPoll, ...payload };
                    return storedPoll;
                }
            );

            const { req: withdrawReq, res: withdrawRes } = createMockReqRes({
                params: {
                    consentId: 'poll-senior-1',
                    userId: 'senior-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                } as any,
                body: { confirmWithdrawal: true },
            });

            await withdrawConsent(withdrawReq, withdrawRes);

            expect(withdrawRes.status).toHaveBeenCalledWith(200);
            expect(withdrawRes.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    id: 'poll-senior-1',
                    status: ConsentStatusEnum.WITHDRAWN,
                    withdrawalChannel: 'SELF_UI',
                })
            );
            expect(storedPoll.answers).toEqual([]);
            expect(storedPoll.categoryScores).toEqual([]);
            expect(storedPoll.score).toBe(0);

            const { req: listReq, res: listRes } = createMockReqRes({
                params: {
                    userId: 'senior-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                } as any,
            });
            await getPlayerPolls(listReq, listRes);
            expect(listRes.status).toHaveBeenCalledWith(200);
            expect(listRes.json).toHaveBeenCalledWith([]);

            const { req: detailReq, res: detailRes } = createMockReqRes({
                params: {
                    playerPollId: 'poll-senior-1',
                    userId: 'senior-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                } as any,
            });
            await getPlayerPoll(detailReq, detailRes);
            expect(detailRes.status).toHaveBeenCalledWith(404);
            expect(detailRes.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: 'PLAYER_POLL_NOT_FOUND',
                    success: false,
                })
            );
        });

        it('should wipe and hide only the withdrawn poll while leaving a second active poll intact with its results', async () => {
            const poll1: playerPollService.Model.IPlayerPoll = {
                _id: 'poll-senior-1',
                playerId: 'senior-1',
                firstName: 'Jan',
                lastName: 'Nowak',
                consentStatus: ConsentStatusEnum.GRANTED,
                consentMethod: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
                consentLanguage: 'pl',
                consentGrantedAt: '2026-12-10T10:00:00.000Z',
                createdAt: '2026-12-10T10:00:00.000Z',
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                answers: [{ questionNumber: 1, points: 3, response: '1' }],
                categoryScores: [
                    { category: ConstantsCourse.Module.CATEGORY.MENTAL_HEALTH, points: 3 },
                ],
                score: 3,
            };
            const poll2Snapshot: playerPollService.Model.IPlayerPoll = {
                _id: 'poll-senior-2',
                playerId: 'senior-1',
                firstName: 'Jan',
                lastName: 'Nowak',
                consentStatus: ConsentStatusEnum.GRANTED,
                consentMethod: ConsentMethodEnum.SENIOR_SELF_CHECKBOX,
                consentLanguage: 'pl',
                consentGrantedAt: '2026-12-11T10:00:00.000Z',
                createdAt: '2026-12-11T10:00:00.000Z',
                status: ConstantsCourse.Game.STATUS_ENUM.FINISHED,
                answers: [{ questionNumber: 2, points: 2, response: '0' }],
                categoryScores: [
                    { category: ConstantsCourse.Module.CATEGORY.PHYSICAL_HEALTH, points: 2 },
                ],
                score: 2,
            };
            const poll2: playerPollService.Model.IPlayerPoll = {
                ...poll2Snapshot,
                answers: [...(poll2Snapshot.answers ?? [])],
                categoryScores: [...(poll2Snapshot.categoryScores ?? [])],
            };

            const pollsById = new Map<string, playerPollService.Model.IPlayerPoll>([
                ['poll-senior-1', poll1],
                ['poll-senior-2', poll2],
            ]);

            vi.spyOn(playerPollService.DB.Find, 'byId').mockImplementation(
                async (id: string) => pollsById.get(id) ?? null
            );
            vi.spyOn(playerPollService.DB.Find, 'byQuery').mockImplementation(
                async () => Array.from(pollsById.values())
            );
            const updateSpy = vi
                .spyOn(playerPollService.DB, 'update')
                .mockImplementation(async (id, payload) => {
                    const existing = pollsById.get(id);
                    if (!existing) return null;
                    const updated = { ...existing, ...payload };
                    pollsById.set(id, updated);
                    return updated;
                });
            const accountUpdateSpy = vi.spyOn(accountService.DB, 'update');

            const { req: withdrawReq, res: withdrawRes } = createMockReqRes({
                params: {
                    consentId: 'poll-senior-1',
                    userId: 'senior-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                } as any,
                body: { confirmWithdrawal: true },
            });

            await withdrawConsent(withdrawReq, withdrawRes);

            expect(withdrawRes.status).toHaveBeenCalledWith(200);
            expect(withdrawRes.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    id: 'poll-senior-1',
                    status: ConsentStatusEnum.WITHDRAWN,
                    withdrawalChannel: 'SELF_UI',
                })
            );
            expect(updateSpy).toHaveBeenCalledTimes(1);
            expect(updateSpy).toHaveBeenCalledWith('poll-senior-1', expect.any(Object));
            expect(accountUpdateSpy).not.toHaveBeenCalled();

            const withdrawnFirstPoll = pollsById.get('poll-senior-1');
            expect(withdrawnFirstPoll).toMatchObject({
                consentStatus: ConsentStatusEnum.WITHDRAWN,
                withdrawalChannel: 'SELF_UI',
                answers: [],
                categoryScores: [],
                score: 0,
                firstName: '',
                lastName: '',
            });
            expect(withdrawnFirstPoll?.consentWithdrawnAt).toBeTruthy();

            expect(pollsById.get('poll-senior-2')).toEqual(poll2Snapshot);

            const { req: listReq, res: listRes } = createMockReqRes({
                params: {
                    userId: 'senior-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                } as any,
            });
            await getPlayerPolls(listReq, listRes);
            expect(listRes.status).toHaveBeenCalledWith(200);
            expect(listRes.json).toHaveBeenCalledWith([poll2Snapshot]);

            const { req: firstDetailReq, res: firstDetailRes } = createMockReqRes({
                params: {
                    playerPollId: 'poll-senior-1',
                    userId: 'senior-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                } as any,
            });
            await getPlayerPoll(firstDetailReq, firstDetailRes);
            expect(firstDetailRes.status).toHaveBeenCalledWith(404);
            expect(firstDetailRes.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: 'PLAYER_POLL_NOT_FOUND',
                    success: false,
                })
            );

            const { req: secondDetailReq, res: secondDetailRes } = createMockReqRes({
                params: {
                    playerPollId: 'poll-senior-2',
                    userId: 'senior-1',
                    role: ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                } as any,
            });
            await getPlayerPoll(secondDetailReq, secondDetailRes);
            expect(secondDetailRes.status).toHaveBeenCalledWith(200);
            expect(secondDetailRes.json).toHaveBeenCalledWith(poll2Snapshot);
        });
    });

    describe('setupPoll router', () => {
        it('should register GET and POST poll and consent endpoints on router', () => {
            const router = {
                get: vi.fn(),
                post: vi.fn(),
            } as unknown as Router;

            setupPoll(router);

            expect(router.get).toHaveBeenCalledTimes(5);
            expect(router.post).toHaveBeenCalledTimes(3);
        });
    });
});
