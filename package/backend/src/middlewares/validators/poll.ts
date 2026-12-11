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

export const validateStartPoll = (req: Request, res: Response, next: NextFunction) => {
    const isMentor = req.params.role === ConstantsGlobal.Account.ROLES_ENUM.MENTOR;
    const body = req.body ?? {};

    if (isMentor) {
        const schema = Joi.object()
            .keys({
                firstName: Joi.string().trim().min(1).required(),
                lastName: Joi.string().trim().min(1).required(),
            })
            .unknown(true);

        const error: Joi.ValidationError = schema.validate(body).error;
        if (error) {
            throw errorAdapter.Core.createError(errorAdapter.Core.ErrorsEnum.VALIDATION_ERROR, {
                entity: 'Start poll',
                details: error.details,
            });
        }

        return next();
    }

    const seniorProfileSchema = Joi.object()
        .keys({
            firstName: Joi.string().trim().allow('').optional(),
            lastName: Joi.string().trim().allow('').optional(),
        })
        .unknown(true);

    const profileError: Joi.ValidationError = seniorProfileSchema.validate(body).error;
    if (profileError) {
        throw errorAdapter.Core.createError(errorAdapter.Core.ErrorsEnum.VALIDATION_ERROR, {
            entity: 'Start poll',
            details: profileError.details,
        });
    }

    const consentSchema = Joi.object({
        consent: Joi.object({
            accepted: Joi.boolean().valid(true).required(),
            method: Joi.string().valid(ConsentMethodEnum.SENIOR_SELF_CHECKBOX).required(),
            language: Joi.string().trim().min(2).max(10).required(),
        })
            .unknown(true)
            .required(),
    }).unknown(true);

    const consentError: Joi.ValidationError = consentSchema.validate(body).error;
    if (consentError) {
        throw errorAdapter.Poll.createError(errorAdapter.Poll.ErrorsEnum.CONSENT_REQUIRED, {
            details: consentError.details,
        });
    }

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
