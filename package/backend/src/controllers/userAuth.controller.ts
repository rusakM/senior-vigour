import { Request, Response, Router } from 'express';
import { Helper } from '../shared/defs';
import { appResponse, appRoute } from '../shared/route';
import { security } from '../shared/security';
import { authRateLimiter } from '../middlewares/rateLimit';
import * as accountValidation from '../middlewares/validators/userAuth';
import { accountService, mailService } from '../services';
import { ConstantsGlobal } from '../core/constants';
import * as errorsAdapter from '../core/errorAdapter';

export async function register(req: Request, res: Response) {
    const body = req.body as accountService.Model.RegisterAccountInput;
    const { user, isNewUser, verificationCode } = await accountService.helpers.registerAccount(
        body,
        req.headers['user-agent']
    );

    new mailService.Email(user).sendVerificationCode(
        verificationCode,
        user?.userInterfaceLanguage,
        isNewUser
    );

    const responseBody: accountService.Model.VerificationRequiredResponse = {
        message: 'Verification required',
        ...(Helper.shouldExposeTestOtp() && { verificationCode }),
    };
    return appResponse.prepareJsonResponse(res, responseBody);
}

export async function login(req: Request, res: Response) {
    const body = req.body as accountService.Model.LoginAccountInput;
    const [emailToLowerCase] = body.email.toLowerCase().split(ConstantsGlobal.App.TEST_MAIL_DOMAIN);
    const user = await accountService.DB.findByEmail(emailToLowerCase);
    if (!user || user.isEnabled === false) {
        return appResponse.prepareJsonResponse(res, { message: 'Verification required' });
    }

    const { verificationCode } = await accountService.helpers.issueVerificationCode(user);
    new mailService.Email(user).sendVerificationCode(verificationCode, user.userInterfaceLanguage, false);

    const response: accountService.Model.VerificationRequiredResponse = {
        message: 'Verification required',
        ...(Helper.shouldExposeTestOtp() && { verificationCode }),
    };
    return appResponse.prepareJsonResponse(res, response);
}

export async function confirm(req: Request, res: Response) {
    const body = req.body as accountService.Model.ConfirmAccountInput;
    const emailToLowerCase = body.email.toLowerCase().split(ConstantsGlobal.App.TEST_MAIL_DOMAIN)[0];
    let user = await accountService.DB.findByEmail(emailToLowerCase);
    if (!user || user.isEnabled === false) {
        throw errorsAdapter.Global.createError(errorsAdapter.Global.ErrorsEnum.INCORRECT_VERIFICATION_CODE);
    }

    await accountService.helpers.validateVerificationCode(user, body.verificationCode, req.headers['user-agent']);
    if (!user.confirmed) user = await accountService.DB.update(user._id, { confirmed: true });

    const token = security.generateSpecificToken({ id: user._id, role: user.role }, '7d');
    return appResponse.prepareJsonResponse(res, { token, user: accountService.helpers.secureOutput(user) });
}

export async function refreshToken(req: Request, res: Response) {
    const userId = req.params.userId?.toString();
    if (!userId) {
        throw errorsAdapter.Global.createError(errorsAdapter.Global.ErrorsEnum.INCORRECT_TOKEN_PAYLOAD);
    }

    const user = await accountService.DB.Find.byId(userId);
    if (!user || user.isEnabled === false || !user.confirmed) {
        throw errorsAdapter.Global.createError(errorsAdapter.Global.ErrorsEnum.INSUFFICIENT_PERMISSIONS);
    }

    const token = security.generateSpecificToken({ id: user._id, role: user.role }, '7d');
    return appResponse.prepareJsonResponse(res, { token });
}

export async function getCurrentUser(req: Request, res: Response) {
    if (!req.params.userId) throw errorsAdapter.Global.createError(errorsAdapter.Global.ErrorsEnum.INCORRECT_TOKEN_PAYLOAD);

    const user = await accountService.DB.Find.byId(req.params.userId?.toString());
    if (!user) throw errorsAdapter.Global.createError(errorsAdapter.Global.ErrorsEnum.USER_NOT_FOUND);

    return appResponse.prepareJsonResponse(res, accountService.helpers.secureOutput(user));
}

export async function updateAccount(req: Request, res: Response) {
    const body = req.body as accountService.Model.UpdateAccountInput;
    const user = await accountService.DB.Find.byId(req.params.userId?.toString());
    if (!user) throw errorsAdapter.Global.createError(errorsAdapter.Global.ErrorsEnum.USER_NOT_FOUND);

    const updatedUser = await accountService.helpers.updateUserProfile(user, body);
    return appResponse.prepareJsonResponse(res, accountService.helpers.secureOutput(updatedUser));
}

export async function exportUserData(req: Request, res: Response) {
    const userId = req.params.userId?.toString();
    if (!userId) throw errorsAdapter.Global.createError(errorsAdapter.Global.ErrorsEnum.INCORRECT_TOKEN_PAYLOAD);

    const exportPayload = await accountService.helpers.exportUserData(userId);
    return appResponse.prepareJsonResponse(res, exportPayload);
}

export default function setup(router: Router) {
    router.post(appRoute.getMap().user.auth.login, authRateLimiter, accountValidation.validateLogin, login);
    router.post(appRoute.getMap().user.auth.register, authRateLimiter, accountValidation.validateRegister, register);
    router.post(appRoute.getMap().user.auth.confirm, authRateLimiter, accountValidation.validateConfirmation, confirm);
    router.post(appRoute.getMap().user.auth.refresh, authRateLimiter, security.validateRefreshRequest, refreshToken);
    router.patch(appRoute.getMap().user.auth.edit, security.validateAuthenticatedRequest, accountValidation.editAccount, updateAccount);
    router.get(appRoute.getMap().user.auth.me, security.validateAuthenticatedRequest, getCurrentUser);
    router.get(appRoute.getMap().user.auth.privacyExport, security.validateAuthenticatedRequest, exportUserData);
}
