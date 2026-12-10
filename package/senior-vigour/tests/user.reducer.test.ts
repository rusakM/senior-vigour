import { describe, it, expect } from 'vitest';
import userReducer from '../src/redux/user/user.reducer';
import {
    checkEmailStart,
    checkEmailSuccess,
    checkEmailFailure,
    signUpStart,
    editUserStart,
    editUserSuccess,
    editUserFailure,
    disableUserStart,
    disableUserSuccess,
    disableUserFailure,
    setCurrentUser,
    signOut,
} from '../src/redux/user/user.actions';
import type { IUser } from '../src/types/user';
import { UserRoleEnum } from '../src/types/user';

describe('userReducer', () => {
    const initialState = {
        currentUser: null,
        isFetching: false,
        signInEmail: '',
        userError: '',
    };

    it('should return initial state when passed unknown action', () => {
        const result = userReducer(undefined, { type: 'UNKNOWN_ACTION' });
        expect(result).toEqual(initialState);
    });

    it('should handle CHECK_EMAIL_START', () => {
        const action = checkEmailStart('test@example.com');
        const result = userReducer(initialState, action);

        expect(result).toEqual({
            ...initialState,
            isFetching: true,
            signInEmail: 'test@example.com',
            userError: '',
        });
    });

    it('should handle CHECK_EMAIL_SUCCESS', () => {
        const action = checkEmailSuccess('test@example.com');
        const state = { ...initialState, isFetching: true };
        const result = userReducer(state, action);

        expect(result).toEqual({
            ...initialState,
            isFetching: false,
            signInEmail: 'test@example.com',
            userError: '',
        });
    });

    it('should handle CHECK_EMAIL_FAILURE', () => {
        const action = checkEmailFailure('Invalid email');
        const state = { ...initialState, isFetching: true };
        const result = userReducer(state, action);

        expect(result).toEqual({
            ...initialState,
            isFetching: false,
            userError: 'Invalid email',
        });
    });

    it('should handle SET_CURRENT_USER', () => {
        const mockUser: IUser = {
            _id: 'user123',
            email: 'jan@example.com',
            firstName: 'Jan',
            role: UserRoleEnum.SENIOR,
        };
        const action = setCurrentUser(mockUser);
        const result = userReducer(initialState, action);

        expect(result.currentUser).toEqual(mockUser);
        expect(result.isFetching).toBe(false);
    });

    it('should handle SIGN_UP_START', () => {
        const action = signUpStart({
            email: 'new@example.com',
            firstName: 'Jan',
            lastName: 'Kowalski',
            countryCode: 'PL',
            role: UserRoleEnum.SENIOR,
            legalAcceptance: {
                accepted: true,
                documentLocale: 'en',
            },
        });
        const result = userReducer(initialState, action);

        expect(result).toEqual({
            ...initialState,
            isFetching: true,
            userError: '',
        });
    });

    it('should handle EDIT_USER_START', () => {
        const action = editUserStart({
            firstName: 'Anna',
            lastName: 'Nowak',
            countryCode: 'PL',
            role: UserRoleEnum.SENIOR,
            confirmed: true,
        });
        const result = userReducer(initialState, action);

        expect(result).toEqual({
            ...initialState,
            isFetching: true,
            userError: '',
        });
    });

    it('should handle EDIT_USER_SUCCESS', () => {
        const updatedUser: IUser = {
            _id: 'user123',
            email: 'anna@example.com',
            firstName: 'Anna',
            lastName: 'Nowak',
            role: UserRoleEnum.SENIOR,
            confirmed: true,
            countryCode: 'PL',
        };
        const action = editUserSuccess(updatedUser);
        const state = { ...initialState, isFetching: true, userError: 'some error' };
        const result = userReducer(state, action);

        expect(result).toEqual({
            ...initialState,
            currentUser: updatedUser,
            isFetching: false,
            userError: '',
        });
    });

    it('should handle EDIT_USER_FAILURE', () => {
        const action = editUserFailure('Failed to update account');
        const state = { ...initialState, isFetching: true };
        const result = userReducer(state, action);

        expect(result).toEqual({
            ...initialState,
            isFetching: false,
            userError: 'Failed to update account',
        });
    });

    it('should handle DISABLE_USER_START, DISABLE_USER_SUCCESS, and DISABLE_USER_FAILURE', () => {
        const loggedInState = {
            currentUser: { _id: '123', email: 'jan@example.com' } as IUser,
            isFetching: false,
            signInEmail: 'jan@example.com',
            userError: '',
        };
        const startResult = userReducer(loggedInState, disableUserStart());
        expect(startResult.isFetching).toBe(true);
        expect(startResult.userError).toBe('');

        const successResult = userReducer(startResult, disableUserSuccess());
        expect(successResult).toEqual(initialState);

        const failResult = userReducer(
            startResult,
            disableUserFailure('Disable failed')
        );
        expect(failResult.isFetching).toBe(false);
        expect(failResult.userError).toBe('Disable failed');
    });

    it('should handle SIGN_OUT', () => {
        const loggedInState = {
            currentUser: { _id: '123', email: 'jan@example.com' } as IUser,
            isFetching: false,
            signInEmail: 'jan@example.com',
            userError: '',
        };
        const action = signOut();
        const result = userReducer(loggedInState, action);

        expect(result).toEqual(initialState);
    });
});

