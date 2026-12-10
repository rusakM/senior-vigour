import type { FC, FormEvent, MouseEvent } from 'react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslate } from '@tolgee/react';
import { getCodes, getName } from 'country-list';

import Header from '../../components/header/header';
import Footer from '../../components/footer/footer';
import BackgroundShapes from '../../components/background-shapes/background-shapes';
import PrimaryButton from '../../components/primary-button/primary-button';
import TextInput from '../../components/text-input/text-input';
import SelectInput, {
    type ISelectInputOption,
} from '../../components/select-input/select-input';
import Checkbox from '../../components/checkbox/checkbox';
import { constantsUrls } from '../../helpers/constants';
import {
    getLegalDocumentInfo,
    normalizeLegalLocale,
} from '../../helpers/legalDocuments.functions';
import { isValidEmail, mapUserApiError } from '../../helpers/user.helper';
import { useCurrentLanguage } from '../../translations/useCurrentLanguage';
import { useAppDispatch, useAppSelector } from '../../redux/hooks';
import {
    signUpStart,
    clearUserState,
    userErrorClear,
} from '../../redux/user/user.actions';
import {
    selectCurrentUser,
    selectIsLoadingData,
    selectLoginEmail,
    selectUserError,
} from '../../redux/user/user.selectors';
import {
    LegalDocumentTypeEnum,
    type LegalDocumentType,
} from '../../types/rodo.contract';
import { UserRoleEnum } from '../../types/user';

import LogIllustration from '../../assets/sign-in/log.svg';
import styles from './sign-up.module.scss';

const LegalDocumentModal = lazy(
    () => import('../../components/legal-document-modal/legal-document-modal'),
);

export interface SignUpProps {
    initialEmail?: string;
    onSubmitEmail?: (email: string) => void;
}

const SignUp: FC<SignUpProps> = ({ initialEmail, onSubmitEmail }) => {
    const { t } = useTranslate();
    const navigate = useNavigate();
    const dispatch = useAppDispatch();
    const currentLanguage = useCurrentLanguage();
    const normalizedLanguage = normalizeLegalLocale(currentLanguage);

    const currentUser = useAppSelector(selectCurrentUser);
    const loginEmail = useAppSelector(selectLoginEmail);
    const loginError = useAppSelector(selectUserError);
    const isLoadingData = useAppSelector(selectIsLoadingData);

    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [email, setEmail] = useState(
        initialEmail !== undefined ? initialEmail : loginEmail || '',
    );
    const [countryCode, setCountryCode] = useState('');
    const [isEducator, setIsEducator] = useState(false);
    const [termsAccepted, setTermsAccepted] = useState(false);

    const [firstNameError, setFirstNameError] = useState<string | null>(null);
    const [lastNameError, setLastNameError] = useState<string | null>(null);
    const [emailError, setEmailError] = useState<string | null>(null);
    const [countryError, setCountryError] = useState<string | null>(null);
    const [termsError, setTermsError] = useState(false);

    const [signUpStarted, setSignUpStarted] = useState(false);
    const [activeModalDocType, setActiveModalDocType] =
        useState<LegalDocumentType | null>(null);
    const [fallbackLocale, setFallbackLocale] = useState<string | null>(null);

    const countriesList: ISelectInputOption[] = useMemo(() => {
        return getCodes()
            .map((code) => ({
                label: getName(code) || code,
                value: code,
            }))
            .sort((a, b) =>
                (getName(a.value) || a.value).localeCompare(
                    getName(b.value) || b.value,
                ),
            );
    }, []);

    const termsInfo = getLegalDocumentInfo(
        LegalDocumentTypeEnum.TERMS_OF_USE,
        currentLanguage,
    );
    const privacyInfo = getLegalDocumentInfo(
        LegalDocumentTypeEnum.PRIVACY_POLICY,
        currentLanguage,
    );

    const fallbackObserved =
        fallbackLocale === normalizedLanguage && normalizedLanguage !== 'en';

    // If user is already logged in, redirect to landing page
    useEffect(() => {
        if (currentUser) {
            navigate(constantsUrls.LandingPage.main);
        }
    }, [currentUser, navigate]);

    // Handle signUp response: 200 (success) -> navigate to Confirm
    useEffect(() => {
        if (!signUpStarted || isLoadingData) return;

        if (!loginError && loginEmail) {
            navigate(constantsUrls.LandingPage.confirm);
        }
    }, [signUpStarted, isLoadingData, loginError, loginEmail, navigate]);

    const clearApiErrorIfNeeded = () => {
        if (loginError) {
            dispatch(userErrorClear());
        }
    };

    const handleFirstNameChange = (val: string) => {
        setFirstName(val);
        if (firstNameError) setFirstNameError(null);
        clearApiErrorIfNeeded();
    };

    const handleLastNameChange = (val: string) => {
        setLastName(val);
        if (lastNameError) setLastNameError(null);
        clearApiErrorIfNeeded();
    };

    const handleEmailChange = (val: string) => {
        setEmail(val);
        if (emailError) setEmailError(null);
        clearApiErrorIfNeeded();
    };

    const handleCountryChange = (val: string) => {
        setCountryCode(val);
        if (countryError) setCountryError(null);
        clearApiErrorIfNeeded();
    };

    const handleRoleChange = (checked: boolean) => {
        setIsEducator(checked);
        clearApiErrorIfNeeded();
    };

    const handleTermsChange = (checked: boolean) => {
        setTermsAccepted(checked);
        if (checked) {
            setTermsError(false);
        }
        clearApiErrorIfNeeded();
    };

    const handleLegalLinkClick = (
        e: MouseEvent<HTMLAnchorElement>,
        docType: LegalDocumentType,
    ) => {
        e.stopPropagation();
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
            e.preventDefault();
            setActiveModalDocType(docType);
        }
    };

    const handleModalFallbackUsed = (
        _docType: LegalDocumentType,
        used: boolean,
    ) => {
        if (used && normalizedLanguage !== 'en') {
            setFallbackLocale(normalizedLanguage);
        }
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        const trimmedFirstName = firstName.trim();
        const trimmedLastName = lastName.trim();
        const trimmedEmail = email.trim();
        const trimmedCountry = countryCode.trim();

        let nextFirstNameError: string | null = null;
        let nextLastNameError: string | null = null;
        let nextEmailError: string | null = null;
        let nextCountryError: string | null = null;
        const nextTermsError = !termsAccepted;

        if (!trimmedFirstName) {
            nextFirstNameError = t(
                'validation.firstName.required',
                'Please enter your first name.',
            );
        }

        if (!trimmedLastName) {
            nextLastNameError = t(
                'validation.lastName.required',
                'Please enter your last name.',
            );
        }

        if (!trimmedEmail) {
            nextEmailError = t(
                'validation.email.required',
                'Please enter your email address.',
            );
        } else if (!isValidEmail(trimmedEmail)) {
            nextEmailError = t(
                'validation.email.invalid',
                'Please enter a valid email address (e.g. name@domain.com).',
            );
        }

        if (!trimmedCountry) {
            nextCountryError = t(
                'validation.country.required',
                'Please select your country.',
            );
        }

        setFirstNameError(nextFirstNameError);
        setLastNameError(nextLastNameError);
        setEmailError(nextEmailError);
        setCountryError(nextCountryError);
        setTermsError(nextTermsError);

        if (
            nextFirstNameError ||
            nextLastNameError ||
            nextEmailError ||
            nextCountryError ||
            nextTermsError
        ) {
            return;
        }

        if (onSubmitEmail) {
            onSubmitEmail(trimmedEmail);
        }

        setSignUpStarted(true);
        dispatch(
            signUpStart({
                email: trimmedEmail,
                firstName: trimmedFirstName,
                lastName: trimmedLastName,
                countryCode: trimmedCountry,
                role: isEducator ? UserRoleEnum.MENTOR : UserRoleEnum.SENIOR,
                legalAcceptance: {
                    accepted: true,
                    documentLocale: fallbackObserved ? 'en' : normalizedLanguage,
                },
            }),
        );
    };

    const handleBack = () => {
        dispatch(clearUserState());
        navigate(constantsUrls.LandingPage.main);
    };

    const hasFieldError = Boolean(
        firstNameError || lastNameError || emailError || countryError,
    );
    const mappedApiError = signUpStarted
        ? mapUserApiError(loginError, t, 'email')
        : null;
    const errorMessage = termsError
        ? t(
              'signUp.error.termsRequired',
              'Please accept the Terms and Conditions to proceed.',
          )
        : !hasFieldError
          ? mappedApiError
          : null;

    return (
        <div className={styles.pageWrapper}>
            <BackgroundShapes />
            <Header />

            <main className={styles.contentContainer}>
                <form className={styles.signUpCard} onSubmit={handleSubmit} noValidate>
                    <img
                        src={LogIllustration}
                        alt=""
                        className={styles.illustration}
                        role="presentation"
                    />

                    <h1 className={styles.title}>
                        {t('signUp.title', 'Sign Up')}
                    </h1>

                    <div className={styles.namesRow}>
                        <div className={styles.nameInputWrapper}>
                            <TextInput
                                type="text"
                                placeholder={t(
                                    'fillRegisterData.firstNamePlaceholder',
                                    'First Name',
                                )}
                                value={firstName}
                                onChange={(e) => handleFirstNameChange(e.target.value)}
                                error={firstNameError || undefined}
                                autoComplete="given-name"
                                name="firstName"
                                id="firstName"
                            />
                        </div>

                        <div className={styles.nameInputWrapper}>
                            <TextInput
                                type="text"
                                placeholder={t(
                                    'fillRegisterData.lastNamePlaceholder',
                                    'Last Name',
                                )}
                                value={lastName}
                                onChange={(e) => handleLastNameChange(e.target.value)}
                                error={lastNameError || undefined}
                                autoComplete="family-name"
                                name="lastName"
                                id="lastName"
                            />
                        </div>
                    </div>

                    <div className={styles.inputWrapper}>
                        <TextInput
                            type="email"
                            placeholder={t('inputs.email', 'Email')}
                            value={email}
                            onChange={(e) => handleEmailChange(e.target.value)}
                            error={emailError || undefined}
                            autoComplete="email"
                            name="email"
                            id="email"
                        />
                    </div>

                    <div className={styles.selectWrapper}>
                        <SelectInput
                            options={countriesList}
                            value={countryCode}
                            onChange={handleCountryChange}
                            placeholder={t(
                                'fillRegisterData.countryPlaceholder',
                                'Country',
                            )}
                            emptyText={t('common.noResults', 'No results found')}
                            error={Boolean(countryError)}
                            name="countryCode"
                            id="countryCode"
                        />
                        {countryError && (
                            <span className={styles.fieldError} role="alert">
                                {countryError}
                            </span>
                        )}
                    </div>

                    <div className={styles.roleSection}>
                        <Checkbox
                            id="isEducator"
                            name="isEducator"
                            checked={isEducator}
                            onChange={(e) => handleRoleChange(e.target.checked)}
                            label={t(
                                'signUp.role.educatorCheckbox',
                                'I am an educator',
                            )}
                        />
                        <p
                            className={styles.roleNotice}
                            data-testid="signup-role-notice"
                            aria-live="polite"
                        >
                            {isEducator
                                ? t(
                                      'signUp.role.educatorNotice',
                                      'You are creating an Educator account. Educators conduct self-assessments and process personal data of seniors in accordance with privacy protection rules.',
                                  )
                                : t(
                                      'signUp.role.seniorNotice',
                                      'You are creating a Senior account for your own self-assessment and educational materials.',
                                  )}
                        </p>
                    </div>

                    <p className={styles.signInPrompt}>
                        <span>
                            {t('signUp.hasAccount', 'Already have an account?')}{' '}
                        </span>
                        <Link
                            to={constantsUrls.LandingPage.signIn}
                            className={styles.signInLink}
                        >
                            {t('buttons.login', 'Log in')}
                        </Link>
                    </p>

                    <div className={styles.checkboxWrapper}>
                        <Checkbox
                            id="terms"
                            name="terms"
                            checked={termsAccepted}
                            onChange={(e) => handleTermsChange(e.target.checked)}
                            label={
                                <>
                                    <span>
                                        {t('signUp.checkbox.text', 'I accept the')}{' '}
                                    </span>
                                    <a
                                        href={termsInfo.fileUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={styles.termsLink}
                                        data-a11y-link="true"
                                        onClick={(e) =>
                                            handleLegalLinkClick(
                                                e,
                                                LegalDocumentTypeEnum.TERMS_OF_USE,
                                            )
                                        }
                                    >
                                        {t(
                                            'signUp.checkbox.termsLink',
                                            'Terms of Use',
                                        )}
                                    </a>
                                    <span>
                                        {' '}
                                        {t(
                                            'signUp.checkbox.andText',
                                            'and confirm that I have read the',
                                        )}{' '}
                                    </span>
                                    <a
                                        href={privacyInfo.fileUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={styles.termsLink}
                                        data-a11y-link="true"
                                        onClick={(e) =>
                                            handleLegalLinkClick(
                                                e,
                                                LegalDocumentTypeEnum.PRIVACY_POLICY,
                                            )
                                        }
                                    >
                                        {t(
                                            'signUp.checkbox.privacyLink',
                                            'Privacy Policy',
                                        )}
                                    </a>
                                </>
                            }
                        />
                        <p
                            className={styles.legalLanguageNote}
                            data-testid="signup-legal-language-note"
                        >
                            {t(
                                'signUp.legal.languageAndConsentNote',
                                'Documents open in the application language (or in English if a translation is unavailable — please ensure you understand the content before accepting). Acceptance applies only to the Terms of Use and Privacy Policy and does not constitute consent for health data or marketing.',
                            )}
                        </p>
                    </div>

                    {errorMessage && (
                        <p className={styles.errorMessage} role="alert">
                            {errorMessage}
                        </p>
                    )}

                    <div className={styles.buttonRow}>
                        <PrimaryButton
                            htmlType="submit"
                            color="violet"
                            rounded
                            animated
                            disabled={isLoadingData}
                            additionalClasses={styles.signUpButton}
                        >
                            {t('buttons.signUp', 'Sign Up')}
                        </PrimaryButton>

                        <PrimaryButton
                            htmlType="button"
                            color="white"
                            rounded
                            animated
                            additionalClasses={styles.backButton}
                            onClick={handleBack}
                        >
                            {t('buttons.back', 'Back')}
                        </PrimaryButton>
                    </div>
                </form>
            </main>

            {activeModalDocType !== null && (
                <Suspense fallback={null}>
                    <LegalDocumentModal
                        isOpen={true}
                        documentType={activeModalDocType}
                        locale={currentLanguage}
                        onFallbackUsed={handleModalFallbackUsed}
                        onClose={() => setActiveModalDocType(null)}
                    />
                </Suspense>
            )}

            <Footer />
        </div>
    );
};

export default SignUp;
