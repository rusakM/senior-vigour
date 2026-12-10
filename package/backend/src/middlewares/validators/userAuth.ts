import Joi from 'joi';
import { Request, Response, NextFunction } from 'express';

import { ConstantsCountries, ConstantsGlobal } from '../../core/constants';
import * as errorAdapter from '../../core/errorAdapter';
import { accountValidators } from '../../models/Account';

export const validateLogin = (req: Request, res: Response, next: NextFunction) => {
    const schema = Joi.object().keys({
        email: accountValidators.email,
        userInterfaceLanguage: Joi.string().allow('', null).optional(),
    });

    const error: Joi.ValidationError = schema.validate(req.body).error;
    if (error) throw errorAdapter.Core.createError(errorAdapter.Core.ErrorsEnum.VALIDATION_ERROR, { entity: 'Login credentials', details: error.details });

    return next();
};

export const validateRegister = (req: Request, res: Response, next: NextFunction) => {
    const schema = Joi.object().keys({
        email: Joi.string().trim().email().required(),
        firstName: Joi.string().trim().min(1).required(),
        lastName: Joi.string().trim().min(1).required(),
        countryCode: Joi.string()
            .trim()
            .valid(...Object.values(ConstantsCountries._Enum))
            .required(),
        role: Joi.string()
            .valid(
                ConstantsGlobal.Account.ROLES_ENUM.SENIOR,
                ConstantsGlobal.Account.ROLES_ENUM.MENTOR
            )
            .default(ConstantsGlobal.Account.ROLES_ENUM.SENIOR),
        legalAcceptance: Joi.object({
            accepted: Joi.boolean().valid(true).required(),
            documentLocale: Joi.string().trim().min(2).max(10).required(),
        }).required(),
        userInterfaceLanguage: Joi.string().allow('', null).optional(),
    });

    const { error, value } = schema.validate(req.body);
    if (error) throw errorAdapter.Core.createError(errorAdapter.Core.ErrorsEnum.VALIDATION_ERROR, { entity: 'Register credentials', details: error.details });

    req.body = value;
    return next();
};

export const validateConfirmation = (req: Request, res: Response, next: NextFunction) => {
    const schema = Joi.object().keys({
        email: accountValidators.email.required(),
        verificationCode: Joi.string().required(),
    });

    const error: Joi.ValidationError = schema.validate(req.body).error;
    if (error) throw errorAdapter.Core.createError(errorAdapter.Core.ErrorsEnum.VALIDATION_ERROR, { entity: 'Confirmation data', details: error.details });

    return next();
};

export const editAccount = (req: Request, res: Response, next: NextFunction) => {
    const schema = Joi.object().keys({
        firstName: accountValidators.firstName,
        lastName: accountValidators.lastName,
        countryCode: Joi.string()
            .equal(...Object.values(ConstantsCountries._Enum))
            .allow('')
            .optional(),
        userInterfaceLanguage: accountValidators.userInterfaceLanguage,
        email: accountValidators.email,
        isEnabled: Joi.boolean().valid(false).optional(),
    });

    const { error, value } = schema.validate(req.body);
    if (error) throw errorAdapter.Core.createError(errorAdapter.Core.ErrorsEnum.VALIDATION_ERROR, { entity: 'Account edit data', details: error.details });

    req.body = value;
    return next();
};
