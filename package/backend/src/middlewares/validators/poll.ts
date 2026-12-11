import Joi from 'joi';
import { Request, Response, NextFunction } from 'express';
import * as errorAdapter from '../../core/errorAdapter';
import { ConstantsGlobal } from '../../core/constants';
import { ConsentMethodEnum } from '../../shared/rodo.contract';

export const validateGetQuestion = (req: Request, res: Response, next: NextFunction) => {
    const schema = Joi.object()
        .keys({
            questionNumber: Joi.number().integer().min(1).required(),
        })
        .unknown(true);

    const error: Joi.ValidationError = schema.validate(req.params).error;
    if (error) {
        throw errorAdapter.Core.createError(errorAdapter.Core.ErrorsEnum.VALIDATION_ERROR, {
            entity: 'Get question',
            details: error.details,
        });
    }

    return next();
};

const createConsentSchema = (
    allowedMethods: readonly string[],
    allowPaperReference = false
) =>
    Joi.object({
        consent: Joi.object({
            accepted: Joi.boolean().valid(true).required(),
            method: Joi.string()
                .valid(...allowedMethods)
                .required(),
            language: Joi.string().trim().min(2).max(10).required(),
            ...(allowPaperReference
                ? {
                      paperDocumentReference: Joi.string()
                          .trim()
                          .max(120)
                          .allow('')
                          .optional(),
                  }
                : {}),
        })
            .unknown(true)
            .required(),
    }).unknown(true);

export const validateStartPoll = (req: Request, res: Response, next: NextFunction) => {
    const isMentor = req.params.role === ConstantsGlobal.Account.ROLES_ENUM.MENTOR;
    const body = req.body ?? {};

    const profileSchema = Joi.object(
        isMentor
            ? {
                  firstName: Joi.string().trim().min(1).required(),
                  lastName: Joi.string().trim().min(1).required(),
              }
            : {
                  firstName: Joi.string().trim().allow('').optional(),
                  lastName: Joi.string().trim().allow('').optional(),
              }
    ).unknown(true);

    const profileValidation = profileSchema.validate(body);
    if (profileValidation.error) {
        throw errorAdapter.Core.createError(errorAdapter.Core.ErrorsEnum.VALIDATION_ERROR, {
            entity: 'Start poll',
            details: profileValidation.error.details,
        });
    }

    const consentSchema = isMentor
        ? createConsentSchema(
              [
                  ConsentMethodEnum.EDUCATOR_ORAL_CONFIRMATION,
                  ConsentMethodEnum.EDUCATOR_PAPER_STATEMENT,
              ],
              true
          )
        : createConsentSchema([ConsentMethodEnum.SENIOR_SELF_CHECKBOX]);

    const consentValidation = consentSchema.validate(profileValidation.value);
    if (consentValidation.error) {
        throw errorAdapter.Poll.createError(errorAdapter.Poll.ErrorsEnum.CONSENT_REQUIRED, {
            details: consentValidation.error.details,
        });
    }

    req.body = consentValidation.value;
    return next();
};

export const validateSendAnswer = (req: Request, res: Response, next: NextFunction) => {
    const schema = Joi.object().keys({
        questionNumber: Joi.number().integer().min(1).required(),
        response: Joi.string().allow(null, '').required(),
    });

    const error: Joi.ValidationError = schema.validate(req.body).error;
    if (error) {
        throw errorAdapter.Core.createError(errorAdapter.Core.ErrorsEnum.VALIDATION_ERROR, {
            entity: 'Send answer',
            details: error.details,
        });
    }

    return next();
};

export const validateGetMyConsents = (req: Request, res: Response, next: NextFunction) => {
    const schema = Joi.object({
        query: Joi.string().trim().max(100).allow('').optional(),
    }).unknown(true);

    const { error, value } = schema.validate(req.query ?? {});
    if (error) {
        throw errorAdapter.Core.createError(errorAdapter.Core.ErrorsEnum.VALIDATION_ERROR, {
            entity: 'Get my consents',
            details: error.details,
        });
    }

    if (req.query && value.query !== undefined) {
        req.query.query = value.query;
    }

    return next();
};

export const validateWithdrawConsent = (req: Request, res: Response, next: NextFunction) => {
    const paramsSchema = Joi.object({
        consentId: Joi.string().trim().min(1).required(),
    }).unknown(true);

    const paramsValidation = paramsSchema.validate(req.params ?? {});
    if (paramsValidation.error) {
        throw errorAdapter.Core.createError(errorAdapter.Core.ErrorsEnum.VALIDATION_ERROR, {
            entity: 'Withdraw consent',
            details: paramsValidation.error.details,
        });
    }

    if (req.params && paramsValidation.value?.consentId !== undefined) {
        req.params.consentId = paramsValidation.value.consentId;
    }

    const bodySchema = Joi.object({
        confirmWithdrawal: Joi.boolean().valid(true).required(),
        educatorReceivedRequest: Joi.boolean().optional(),
    }).unknown(false);

    const bodyValidation = bodySchema.validate(req.body ?? {});
    if (bodyValidation.error) {
        throw errorAdapter.Core.createError(errorAdapter.Core.ErrorsEnum.VALIDATION_ERROR, {
            entity: 'Withdraw consent',
            details: bodyValidation.error.details,
        });
    }

    req.body = bodyValidation.value;
    return next();
};
