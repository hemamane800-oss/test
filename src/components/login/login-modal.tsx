/**
 * Copyright 2026 Salesforce, Inc.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
'use client';

import { type ReactElement, useState, useEffect, useRef } from 'react';
import { useFetcher } from 'react-router';
import { X } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useTranslation } from 'react-i18next';
import StandardLoginForm from '@/components/login/standard-login-form';
import PasswordlessLoginForm from '@/components/login/passwordless-login-form';
import OtpModal from '@/components/login/otp-modal';
import type { action as loginAction } from '@/routes/_empty.login';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription } from '@/components/ui/drawer';
import { useMediaQuery } from '@/hooks/use-media-query';
import Logo from '../logo';
import { useConfig } from '@salesforce/storefront-next-runtime/config';
import { getBrowserTurnstileSiteKey, getTurnstileMode, isTurnstileEnabled } from '@/lib/turnstile/utils';
import { buildUrl } from '@salesforce/storefront-next-runtime/site-context';
import { useCurrentSiteAndLocaleRef } from '@/hooks/use-current-site-and-locale-ref';
import SignupForm from '../signup-form';
import SignupSuccess from '../signup-form/signup-success';
import { resourceRoutes } from '@/route-paths';
import type { SignupFormData } from '@/components/signup-form/types';
import { SignupPreferences, type SignupJourney } from '../signup-form/signup-preferences';

// ---- TESTING ONLY: set MOCK_AUTH to false when the real login action is ready ----
const MOCK_AUTH = false;
// ---- TESTING ONLY: phone OTP remains mocked until the phone login action is ready ----

const MOCK_OTP = '123456'; // the only code that verifies in mock mode
// Mock phone endings: ...000 → "No account found", ...111 → "Something went wrong", ...222 → "Session expired"

type LoginErrorType = 'not_found' | 'generic' | 'session_expired';
type ModalView = 'login' | 'signup' | 'signup-success' | 'signup-pending' | 'signup-journey' | 'signup-categories';
type SignupFieldErrors = { phone?: string; email?: string };

export type AuthView = 'login' | 'signup';

interface LoginModalProps {
    /** Controls modal visibility */
    isOpen: boolean;
    /** Callback when modal should close */
    onOpenChange: (open: boolean) => void;
    /** Initial login mode: 'password' or 'passwordless' */
    mode?: 'password' | 'passwordless';
    /** Whether passwordless login is enabled */
    isPasswordlessEnabled?: boolean;
    /** Whether social login is enabled */
    isSocialLoginEnabled?: boolean;
    /** URL to redirect to after successful login */
    returnUrl?: string;
    /** Pending action to preserve after login */
    action?: string;
    /** Action parameters to preserve after login */
    actionParams?: string;
    /** OTP length for passwordless login */
    otpLength?: number;
    /** Callback when login succeeds */
    onSuccess?: () => void;
    /** Callback when user chooses to continue as guest (checkout context only) */
    onCheckoutAsGuest?: () => void;
    initialEmail?: string;
    view?: AuthView;
}

export default function LoginModal({
    isOpen,
    onOpenChange,
    mode = 'password',
    isPasswordlessEnabled = false,
    isSocialLoginEnabled,
    returnUrl,
    action: pendingActionName,
    actionParams,
    otpLength = 6,
    onSuccess,
    onCheckoutAsGuest,
    initialEmail,
    view = 'login',
}: LoginModalProps): ReactElement {
    const { t } = useTranslation('login');
    const config = useConfig();

    const fetcher = useFetcher<typeof loginAction>();
    const wasSubmittingRef = useRef(false);
    const [currentMode, setCurrentMode] = useState<'password' | 'passwordless'>(mode);
    const [showOTPModal, setShowOTPModal] = useState(false);
    const [otpEmail, setOtpEmail] = useState<string>('');
    const [isPhoneLoginOtp, setIsPhoneLoginOtp] = useState(false);
    const [error, setError] = useState<string | undefined>();
    const [pickerOpen, setPickerOpen] = useState(false);

    const isMobile = useMediaQuery('(max-width: 767px)');

    const [currentView, setCurrentView] = useState<ModalView>('login');
    const [signupEmail, setSignupEmail] = useState('');
    const [pendingSignup, setPendingSignup] = useState<SignupFormData | null>(null);
    const [signupError, setSignupError] = useState<string>();

    const [mockSending, setMockSending] = useState(false);
    const [otpError, setOtpError] = useState<string | undefined>();
    const [errorType, setErrorType] = useState<LoginErrorType | undefined>();

    const [signupFieldErrors, setSignupFieldErrors] = useState<SignupFieldErrors>();
    const signupOtpRequestFetcher = useFetcher<{
        success: boolean;
        error?: { message: string };
        fieldErrors?: SignupFieldErrors;
    }>();
    const isSignupPreferencesView = currentView === 'signup-journey' || currentView === 'signup-categories';
    const preferenceFetcher = useFetcher<{ success: boolean; error?: { message: string } }>();
    const [signupPhone, setSignupPhone] = useState('');
    const [signupJourney, setSignupJourney] = useState<SignupJourney | null>(null);
    const [signupCategories, setSignupCategories] = useState<string[]>([]);
    const [signupPreferenceToken, setSignupPreferenceToken] = useState<string>();
    const [signupAuthenticated, setSignupAuthenticated] = useState(false);
    const [signupPreferenceError, setSignupPreferenceError] = useState<string>();

    const handleOpenChange = (open: boolean) => {
        if (!open && isSignupPreferencesView) {
            return;
        }
        onOpenChange(open);
    };

    // Reset state when modal opens
    useEffect(() => {
        if (isOpen) {
            setCurrentMode(mode);
            setCurrentView(view);
            setPendingSignup(null);
            setSignupError(undefined);
            setShowOTPModal(false);
            setOtpEmail('');
            setError(undefined);
            setPickerOpen(false);
            setOtpError(undefined);
            setErrorType(undefined);
            setMockSending(false);
            setIsPhoneLoginOtp(false);
        }
    }, [isOpen, mode, view]);

    useEffect(() => {
        if (signupOtpRequestFetcher.state !== 'idle' || !signupOtpRequestFetcher.data) return;
        const data = signupOtpRequestFetcher.data;
        if (data.success) {
            setOtpError(undefined);
            setShowOTPModal(true);
            return;
        }
        if (data.fieldErrors) {
            setSignupFieldErrors(data.fieldErrors);
            setSignupError(undefined); // field errors replace the generic banner
        } else {
            setSignupError(data.error?.message || 'Could not send the verification code.');
        }
    }, [signupOtpRequestFetcher.state, signupOtpRequestFetcher.data]);

    // The login action returns data only on intermediate outcomes (OTP prompt, error).
    // On successful login the action returns a Response (redirect) and fetcher.data stays undefined.
    useEffect(() => {
        const data = fetcher.data;
        if (!data) return;

        if (data.showOTPForm && (data.email || data.phone)) {
            const isPhone = Boolean(data.phone);

            setIsPhoneLoginOtp(isPhone);
            setOtpEmail(data.email || data.phone || '');
            setOtpError(undefined);
            setShowOTPModal(true);
            setError(undefined);
        } else if (data.errorCode === 'ACCOUNT_NOT_FOUND') {
            setError(undefined);
        } else if (data.error) {
            setError(data.error);
        }
    }, [fetcher.data]);

    useEffect(() => {
        if (fetcher.state !== 'idle') {
            wasSubmittingRef.current = true;
            return;
        }
        if (!wasSubmittingRef.current) return;
        wasSubmittingRef.current = false;
        if (fetcher.data) return;
        if (onSuccess) {
            onSuccess();
        } else {
            onOpenChange(false);
        }
    }, [fetcher.state, fetcher.data, onSuccess, onOpenChange]);

    const handleOtpSuccess = (
        _tokenResponse?: unknown,
        meta?: { signupPreferenceToken?: string; authenticated?: boolean }
    ) => {
        console.log('[OTP] Success callback reached', {
            currentView,
            meta,
        });

        setShowOTPModal(false);

        if (currentView === 'signup') {
            console.log('[OTP] Opening signup success screen');

            setSignupPreferenceToken(meta?.signupPreferenceToken);
            setSignupAuthenticated(meta?.authenticated === true);
            setPendingSignup(null);
            setCurrentView('signup-success');
            return;
        }

        console.log('[OTP] Normal login success');
        console.log('[OTP] Verification response:', fetcher.data);
        if (onSuccess) onSuccess();
        else window.location.href = returnUrl || '/';
    };

    const handleSignupSubmit = (data: SignupFormData) => {
        setPendingSignup(data);
        setSignupEmail(data.email);
        setSignupPhone(data.phone);
        setOtpEmail(data.phone);
        setSignupError(undefined);
        const formData = new FormData();
        formData.set('firstName', data.firstName);
        formData.set('lastName', data.lastName);
        formData.set('email', data.email);
        formData.set('phone', data.phone);
        formData.set('acceptedTerms', String(data.acceptedTerms));
        if (data.turnstileToken) formData.set('turnstileToken', data.turnstileToken);
        signupOtpRequestFetcher.submit(formData, {
            method: 'POST',
            action: resourceRoutes.authorizePhoneSignup,
        });
    };

    const handleSignupResend = async () => {
        if (!pendingSignup) return;
        const formData = new FormData();
        formData.set('registerCustomer', 'true');
        formData.set('firstName', pendingSignup.firstName);
        formData.set('lastName', pendingSignup.lastName);
        formData.set('email', pendingSignup.email);
        formData.set('phone', pendingSignup.phone);
        formData.set('acceptedTerms', String(pendingSignup.acceptedTerms));
        const response = await fetch(resourceRoutes.authorizePasswordlessEmail, {
            method: 'POST',
            body: formData,
        });
        const result = (await response.json()) as { success?: boolean; error?: { message?: string } };
        if (!response.ok || !result.success) {
            throw new Error(result.error?.message || 'Could not resend the verification code.');
        }
    };

    const handleResendCode = async () => {
        if (currentView === 'signup') {
            await handleSignupResend();
            return;
        }

        if (MOCK_AUTH || !otpEmail) return;

        const formData = new FormData();

        if (isPhoneLoginOtp) {
            formData.append('phone', otpEmail);
            formData.append('loginMode', 'phone');
        } else {
            formData.append('email', otpEmail);
            formData.append('loginMode', 'passwordless');
        }

        if (returnUrl) {
            formData.append('redirectPath', returnUrl);
        }

        const response = await fetch(loginActionPath, {
            method: 'POST',
            body: formData,
        });

        if (!response.ok) {
            throw new Error('Could not resend the verification code.');
        }
    };

    const handleSendCode = (phone: string) => {
        setErrorType(undefined);
        setError(undefined);
        setIsPhoneLoginOtp(true);

        const fd = new FormData();
        fd.append('phone', phone);
        fd.append('loginMode', 'phone');
        fd.append('skipDocumentRedirect', 'true');

        if (returnUrl) {
            fd.append('redirectPath', returnUrl);
        }

        setOtpEmail(phone);
        void fetcher.submit(fd, {
            method: 'POST',
            action: loginActionPath,
        });
    };

    const handleMockVerify = (code: string) => {
        setTimeout(() => {
            if (code === MOCK_OTP) {
                setShowOTPModal(false);
                if (currentView === 'signup') {
                    setCurrentView('signup-success');
                    return;
                }
                if (onSuccess) onSuccess();
                else onOpenChange(false);
                return;
            }

            setOtpError(undefined);
            setTimeout(() => setOtpError(t('wrongCode', 'Wrong code. Try again.')), 0);
        }, 800);
    };

    const handleSocialLogin = (provider: 'Google' | 'Apple') => {
        const fd = new FormData();
        fd.append('loginMode', 'social');
        fd.append('provider', provider);
        if (returnUrl) fd.append('redirectPath', returnUrl);
        fd.append('skipDocumentRedirect', 'true');
        void fetcher.submit(fd, { method: 'POST', action: loginActionPath });
    };

    const handleGoogle = () => handleSocialLogin('Google');
    const handleApple = () => handleSocialLogin('Apple');
    const turnstileEnabled = isTurnstileEnabled(config);
    const turnstileSiteKey = getBrowserTurnstileSiteKey(config);
    const turnstileMode = getTurnstileMode(config);

    const { siteRef, localeRef } = useCurrentSiteAndLocaleRef();
    const loginActionPath = buildUrl({
        to: '/login',
        urlConfig: config.url,
        params: { siteId: siteRef, localeId: localeRef },
    });
    const socialLoginEnabled = isSocialLoginEnabled ?? config.features.socialLogin?.enabled ?? false;
    const socialProviders = config.features.socialLogin?.providers ?? [];
    const hasGoogle = socialLoginEnabled && socialProviders.some((p) => p.toLowerCase() === 'google');
    const hasApple = socialLoginEnabled && socialProviders.some((p) => p.toLowerCase() === 'apple');

    const finishSignup = () => {
        onOpenChange(false);
        if (signupAuthenticated) {
            // session cookies were set by the action; reload so the app picks them up
            if (onSuccess) onSuccess();
            else window.location.href = returnUrl || '/';
        }
    };

    const submitSignupPreferences = (skip: boolean) => {
        if (preferenceFetcher.state !== 'idle') return;
        if (!signupPreferenceToken) {
            if (skip) finishSignup();
            else setSignupPreferenceError('Signup preference authorization is missing. Please try again later.');
            return;
        }
        setSignupPreferenceError(undefined);
        const fd = new FormData();
        fd.set('intent', skip ? 'skipSignupPreferences' : 'saveSignupPreferences');
        fd.set('phone', signupPhone);
        fd.set('preferenceToken', signupPreferenceToken);
        if (!skip && signupJourney) {
            fd.set('userPreference', signupJourney);
            fd.set('userPreferenceCategory', JSON.stringify(signupCategories));
        }
        void preferenceFetcher.submit(fd, { method: 'POST', action: resourceRoutes.signupVerify });
    };

    const continueSignupPreferences = () => {
        if (currentView === 'signup-journey') {
            setCurrentView('signup-categories');
            return;
        }
        submitSignupPreferences(false);
    };
    const skipSignupPreferences = () => submitSignupPreferences(true);
    const toggleSignupCategory = (c: string) =>
        setSignupCategories((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));

    useEffect(() => {
        if (preferenceFetcher.state !== 'idle' || !preferenceFetcher.data) return;
        if (preferenceFetcher.data.success) {
            setSignupPreferenceToken(undefined);
            finishSignup();
        } else {
            setSignupPreferenceError(
                preferenceFetcher.data.error?.message || 'Could not save your preferences. Please try again.'
            );
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [preferenceFetcher.state, preferenceFetcher.data]);

    const renderForm = () => {
        if (currentView === 'signup-success') {
            return (
                <SignupSuccess
                    email={signupEmail}
                    onDone={() => {
                        onOpenChange(false);
                    }}
                    onContinueShopping={() => setCurrentView('signup-journey')}
                />
            );
        }

        if (isSignupPreferencesView) {
            return (
                <>
                    <SignupPreferences
                        step={currentView === 'signup-journey' ? 'journey' : 'categories'}
                        journey={signupJourney}
                        selectedCategories={signupCategories}
                        onJourneyChange={setSignupJourney}
                        onCategoryToggle={toggleSignupCategory}
                        onContinue={continueSignupPreferences}
                        onSkip={skipSignupPreferences}
                        isSaving={preferenceFetcher.state !== 'idle'}
                    />
                    {signupPreferenceError && (
                        <p role="alert" className="px-6 pb-4 text-sm text-destructive">
                            {signupPreferenceError}
                        </p>
                    )}
                </>
            );
        }

        if (currentView === 'signup-pending') {
            return (
                <div className="flex flex-col items-center text-center">
                    <p role="status" className="text-sm text-muted-foreground">
                        Phone verified. Account creation is pending until SLAS email OTP is enabled.
                    </p>
                    <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        className="mt-4 h-10 w-full rounded-md bg-[#FFCF06] text-sm font-medium text-foreground hover:bg-[#f2c400]">
                        Continue
                    </button>
                </div>
            );
        }

        if (currentView === 'signup') {
            return (
                <div>
                    <SignupForm
                        Form={fetcher.Form}
                        error={signupError}
                        isSubmitting={signupOtpRequestFetcher.state !== 'idle'}
                        onLoginClick={() => setCurrentView('login')}
                        onSignupSubmit={handleSignupSubmit}
                        turnstileEnabled={turnstileEnabled}
                        turnstileSiteKey={turnstileSiteKey}
                        turnstileMode={turnstileMode}
                        fieldErrors={signupFieldErrors}
                    />
                </div>
            );
        }

        if (currentMode === 'passwordless') {
            return (
                <PasswordlessLoginForm
                    error={error}
                    actionErrorCode={fetcher.data?.errorCode}
                    accountNotFoundEmail={
                        fetcher.state === 'idle' && fetcher.data?.errorCode === 'ACCOUNT_NOT_FOUND'
                            ? fetcher.data.email
                            : undefined
                    }
                    isPasswordlessEnabled={isPasswordlessEnabled}
                    redirectPath={returnUrl}
                    Form={fetcher.Form}
                    skipDocumentRedirect
                    hideSecondaryLinks
                    onCheckoutAsGuest={onCheckoutAsGuest}
                    onSignUpClick={() => setCurrentView('signup')}
                    onGoogle={hasGoogle ? handleGoogle : undefined}
                    onApple={hasApple ? handleApple : undefined}
                />
            );
        }
        return (
            <StandardLoginForm
                error={error}
                errorType={errorType}
                isPasswordlessEnabled={isPasswordlessEnabled}
                returnUrl={returnUrl}
                action={pendingActionName}
                actionParams={actionParams}
                onCheckoutAsGuest={onCheckoutAsGuest}
                initialEmail={initialEmail}
                Form={fetcher.Form}
                skipDocumentRedirect
                onModeChange={setCurrentMode}
                onSignUpClick={() => setCurrentView('signup')}
                onCountryPickerChange={setPickerOpen}
                onSendCode={handleSendCode}
                onPhoneChange={() => setErrorType(undefined)}
                loading={fetcher.state !== 'idle' || mockSending}
                onGoogle={hasGoogle ? handleGoogle : undefined}
                onApple={hasApple ? handleApple : undefined}
            />
        );
    };

    const title =
        currentView === 'signup'
            ? t('customSignup:createAnAccount', 'Create an account')
            : currentView === 'signup-success' || isSignupPreferencesView
              ? ''
              : t('title', 'Log in');

    const body = (
        <div>
            {currentView === 'login' && isPasswordlessEnabled && (
                <div
                    role="group"
                    aria-label={t('loginMethod', 'Login method')}
                    className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1">
                    <button
                        type="button"
                        aria-pressed={currentMode === 'password'}
                        onClick={() => {
                            setCurrentMode('password');
                            setError(undefined);
                            setErrorType(undefined);
                        }}
                        className={`rounded-md px-3 py-2 text-sm font-medium transition ${
                            currentMode === 'password' ? 'bg-white text-foreground shadow-sm' : 'text-muted-foreground'
                        }`}>
                        {t('mobileTab', 'Mobile')}
                    </button>
                    <button
                        type="button"
                        aria-pressed={currentMode === 'passwordless'}
                        onClick={() => {
                            setCurrentMode('passwordless');
                            setError(undefined);
                            setErrorType(undefined);
                        }}
                        className={`rounded-md px-3 py-2 text-sm font-medium transition ${
                            currentMode === 'passwordless'
                                ? 'bg-white text-foreground shadow-sm'
                                : 'text-muted-foreground'
                        }`}>
                        {t('emailTab', 'Email')}
                    </button>
                </div>
            )}
            {renderForm()}
        </div>
    );

    const isSignupOtp = currentView === 'signup';

    const otp = (
        <OtpModal
            isOpen={showOTPModal}
            onClose={() => setShowOTPModal(false)}
            email={isSignupOtp ? (pendingSignup?.phone ?? otpEmail) : otpEmail}
            otpLength={isSignupOtp ? 6 : otpLength}
            isRegistration={isSignupOtp}
            verifyActionUrl={
                isSignupOtp
                    ? resourceRoutes.signupVerify
                    : isPhoneLoginOtp
                      ? loginActionPath
                      : resourceRoutes.verifyPasswordlessOtp
            }
            verificationFields={
                isSignupOtp && pendingSignup
                    ? { phone: pendingSignup.phone }
                    : isPhoneLoginOtp
                      ? {
                            phone: otpEmail,
                            loginMode: 'phoneVerify',
                        }
                      : undefined
            }
            deliveryNotice={undefined}
            initialError={otpError}
            onSuccess={handleOtpSuccess}
            onVerifyCode={MOCK_AUTH ? handleMockVerify : undefined}
            onResendCode={handleResendCode}
            onChangeNumber={() => setShowOTPModal(false)}
        />
    );

    if (isMobile) {
        return (
            <>
                <Drawer open={isOpen} onOpenChange={handleOpenChange}>
                    {/* bg-white overrides the theme's beige drawer background */}
                    <DrawerContent className="!max-h-[92dvh] overflow-hidden rounded-t-xl !bg-white">
                        <DrawerHeader className="sr-only">
                            <DrawerTitle>{title}</DrawerTitle>
                            <DrawerDescription>Authentication</DrawerDescription>
                        </DrawerHeader>

                        {!pickerOpen && !isSignupPreferencesView && (
                            <div className="relative flex shrink-0 items-start justify-center px-5 pt-4">
                                <Logo className="h-auto w-[110px]" width={110} height={44} />
                                <button
                                    type="button"
                                    onClick={() => onOpenChange(false)}
                                    aria-label={t('close', 'Close')}
                                    className="absolute right-5 top-4 flex size-8 items-center justify-center rounded-full hover:bg-gray-100">
                                    <X className="size-5" />
                                </button>
                            </div>
                        )}

                        <div
                            className={
                                isSignupPreferencesView
                                    ? 'min-h-0 overflow-y-auto'
                                    : 'min-h-0 overflow-y-auto px-5 pb-6 pt-4'
                            }>
                            {!pickerOpen && !isSignupPreferencesView && (
                                <h2 className="mb-5 w-full text-center text-2xl font-semibold">{title}</h2>
                            )}
                            {body}
                        </div>
                    </DrawerContent>
                </Drawer>
                {otp}
            </>
        );
    }

    return (
        <>
            <Dialog open={isOpen} onOpenChange={handleOpenChange}>
                <DialogContent
                    showCloseButton={!isSignupPreferencesView}
                    className={
                        isSignupPreferencesView
                            ? '!h-auto !max-h-[calc(100dvh-2rem)] !w-[390px] !max-w-[calc(100vw-2rem)] !flex flex-col gap-0 overflow-y-auto rounded-xl !bg-white p-0'
                            : '!h-auto !max-h-[calc(100dvh-2rem)] !w-[390px] !max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto rounded-xl !bg-white p-6 [&>button]:cursor-pointer'
                    }>
                    {!isSignupPreferencesView && (
                        <DialogHeader className="items-center text-center sm:text-center">
                            <Logo className="mb-4 h-auto w-[110px]" width={110} height={44} />
                            {currentView !== 'signup-success' && (
                                <DialogTitle className="mb-5 text-2xl font-semibold">{title}</DialogTitle>
                            )}
                            <DialogDescription className="sr-only">Authentication</DialogDescription>
                        </DialogHeader>
                    )}
                    {body}
                </DialogContent>
            </Dialog>
            {otp}
        </>
    );
}