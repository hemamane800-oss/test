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
import { useState, useEffect, useRef, type FormEvent, type ReactElement } from 'react';
import { useFetcher } from 'react-router';
import { X } from 'lucide-react';
import type { ShopperLogin } from '@/scapi';
import { getPasswordlessErrorMessageKey } from '@/lib/auth/error-handler';
import type { VerifyPasswordlessOtpResponse } from '@/routes/action.verify-passwordless-otp';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslation } from 'react-i18next';
import { useOtpVerification } from '@/hooks/use-otp-verification';
import { useMediaQuery } from '@/hooks/use-media-query';
import { resourceRoutes } from '@/route-paths';
import { ErrorCode } from '@/lib/error-codes';
import Logo from '../logo';

/** OTP issues plus signup conflicts that should be explained separately from an invalid code. */
export type OtpIssueType = 'wrong' | 'expired' | 'locked' | 'account-exists';
export interface OtpIssue {
    type: OtpIssueType;
    /** Optional custom text for the issue. */
    message?: string;
    /** Lock countdown for type "locked" (default 600s = 10:00) */
    lockSeconds?: number;
}

interface OtpModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Where the code was sent (email or full phone number, e.g. "+966551234567") */
    email: string;
    onSuccess: (
        tokenResponse?: ShopperLogin.schemas['TokenResponse'],
        meta?: { wishlistMerge?: 'success' | 'partial'; signupPreferenceToken?: string; authenticated?: boolean }
    ) => void;
    onCheckoutAsGuest?: () => void;
    onResendCode?: () => Promise<void>;
    /** "Change number" link under the description: go back to the phone step */
    onChangeNumber?: () => void;
    otpLength?: number;
    /** Back-compat: plain string, shown as a "wrong code" style error */
    initialError?: string;
    /** Typed error from the parent. Pass a NEW object each time so repeated errors re-trigger. */
    externalIssue?: OtpIssue | null;
    verifyActionUrl?: string; // Custom action endpoint (defaults to resourceRoutes.verifyPasswordlessOtp)
    verificationFields?: Record<string, string>;
    deliveryNotice?: string;
    onVerifyCode?: (code: string) => void; // Callback to handle OTP verification externally
    isRegistration?: boolean;
    /** Email confirmation presentation; defaults preserve existing login/account behavior. */
    purpose?: 'authentication' | 'email-confirmation';
    /** Optional email-change handler; enables the in-modal Change email view. */
    onChangeEmail?: (email: string) => void;
}

type OtpFetcherResponse = VerifyPasswordlessOtpResponse & { preferenceToken?: string; authenticated?: boolean };

// SLAS issues OTPs in the 6-to-8-digit range (pwd_action_token: ^[0-9]{6,8}$).
const MIN_OTP_LENGTH = 6;
const MAX_OTP_LENGTH = 8;
const RESEND_SECONDS = 30;
const DEFAULT_LOCK_SECONDS = 600;

const YELLOW = '#FFCF06';
const GRAY_BG = '#F3F4F6';
const GRAY_TEXT = '#6B7280';
const ERROR = '#DC2626'; // Figma error colour
const SUCCESS = '#16A34A'; // "New code sent" (adjust if Figma uses another green)

// "+966551234567" -> "+966 55 123 4567" (other values are shown as-is)
const formatDestination = (v: string) => {
    const m = /^(\+966)(\d{2})(\d{3})(\d{4})$/.exec(v);
    return m ? `${m[1]} ${m[2]} ${m[3]} ${m[4]}` : v;
};

// 30 -> "0:30", 582 -> "9:42"
const formatTimer = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Map a server error message to a Figma state (adjust the patterns to your real messages)
const classifyIssue = (raw: string | undefined): OtpIssueType => {
    if (raw && /expire/i.test(raw)) return 'expired';
    if (raw && /too many|attempt|locked|rate/i.test(raw)) return 'locked';
    return 'wrong';
};

function Dots({ label }: { label: string }) {
    return (
        <span className="inline-flex items-center gap-1" role="status" aria-label={label}>
            {[0, 1, 2].map((i) => (
                <span
                    key={i}
                    className="size-1.5 animate-bounce rounded-full bg-black"
                    style={{ animationDelay: `${i * 150}ms` }}
                />
            ))}
        </span>
    );
}

export default function OtpModal({
    isOpen,
    onClose,
    email,
    onSuccess,
    onResendCode,
    onChangeNumber,
    otpLength = 6,
    initialError,
    externalIssue,
    verifyActionUrl = resourceRoutes.verifyPasswordlessOtp,
    verificationFields,
    deliveryNotice,
    onVerifyCode,
    isRegistration = false,
    purpose = 'authentication',
    onChangeEmail,
}: OtpModalProps): ReactElement {
    const hasCalledOnSuccessRef = useRef(false);
    const lastSubmittedRef = useRef<string | null>(null);
    const { t } = useTranslation('login');
    const isMobile = useMediaQuery('(max-width: 767px)');
    const fetcherKey =
        verifyActionUrl === resourceRoutes.signupVerify
            ? 'signup-otp-verification'
            : verifyActionUrl === resourceRoutes.otpVerify
                ? 'otp-email-verification'
                : 'otp-verification';
                
    const fetcher = useFetcher<OtpFetcherResponse>({ key: fetcherKey });
    useEffect(() => {
    console.log('[OTP DEBUG] OtpModal mounted');

    return () => {
        console.log('[OTP DEBUG] OtpModal unmounted');
    };
}, []);

   useEffect(() => {
    console.log('[OTP DEBUG] Fetcher state changed:', {
        state: fetcher.state,
        data: fetcher.data,
        formAction: fetcher.formAction,
        formMethod: fetcher.formMethod,
    });
}, [fetcher.state, fetcher.data, fetcher.formAction]);

    const [issue, setIssue] = useState<OtpIssue | null>(null);
    const [isVerifying, setIsVerifying] = useState(false);
    const [resendTimer, setResendTimer] = useState(RESEND_SECONDS);
    const [justResent, setJustResent] = useState(false); // green "New code sent. Resend in 0:30"
    const [lockTimer, setLockTimer] = useState(0);
    const [isChangingEmail, setIsChangingEmail] = useState(false);
    const [newEmail, setNewEmail] = useState('');
    const [emailChangeError, setEmailChangeError] = useState<string>();

    const isLoading = fetcher.state === 'submitting' || fetcher.state === 'loading';
    const isLocked = issue?.type === 'locked' && lockTimer > 0;

    const { otpInputs, otpInputsRef, refCallbacks } = useOtpVerification({
        slotCount: MAX_OTP_LENGTH,
    });

    const focusFirst = () =>
        requestAnimationFrame(() => {
            otpInputsRef.current.inputRefs.current[0]?.focus();
        });

    // Apply an issue: "wrong" keeps the digits (shown red); "expired"/"locked" clear them
    const applyIssue = (next: OtpIssue) => {
        setIssue(next);
        setIsVerifying(false);
        if (next.type === 'expired') {
            setResendTimer(0); // Figma: "Resend code" link available immediately
            setJustResent(false);
            otpInputsRef.current.clear();
        } else if (next.type === 'locked') {
            setLockTimer(next.lockSeconds ?? DEFAULT_LOCK_SECONDS);
            otpInputsRef.current.clear();
        }
    };

    const handleVerify = (code: string) => {
        lastSubmittedRef.current = code;
        setIssue(null);
        setIsVerifying(true);

        // If onVerifyCode callback is provided, use it (parent handles verification)
        if (onVerifyCode) {
            onVerifyCode(code);
            return;
        }

        const formData = new FormData();
        formData.append('otpCode', code);
        formData.append('email', email);

        if (isRegistration) {
            formData.append('isRegistration', 'true');
        }

        Object.entries(verificationFields ?? {}).forEach(([key, value]) => {
            formData.set(key, value);
        });
        void fetcher.submit(formData, {
            method: 'POST',
            action: verifyActionUrl,
        });
        console.log('[OTP DEBUG] Success condition:', {
    state: fetcher.state,
    success: fetcher.data?.success,
    alreadyCalled: hasCalledOnSuccessRef.current,
});
        console.log('[OTP DEBUG] Fetcher lifecycle:', {
            state: fetcher.state,
            data: fetcher.data,
            formAction: fetcher.formAction,
            fetcherKey,
            isOpen,
            isRegistration,
        });
    };

    // Resend countdown
    useEffect(() => {
        if (resendTimer > 0) {
            const timer = setTimeout(() => setResendTimer((prev) => prev - 1), 1000);
            return () => clearTimeout(timer);
        }
    }, [resendTimer]);

    // Lock countdown ("Too many tries. Try again in 9:42"); unlocks at 0
    useEffect(() => {
        if (lockTimer > 0) {
            const timer = setTimeout(() => setLockTimer((prev) => prev - 1), 1000);
            return () => clearTimeout(timer);
        }
        if (issue?.type === 'locked') {
            setIssue(null);
            focusFirst();
        }
        // oxlint-disable-next-line react-hooks/exhaustive-deps
    }, [lockTimer]);

    // Reset form and OTP inputs when modal opens
    useEffect(() => {
        if (isOpen) {
            otpInputsRef.current.clear();
            lastSubmittedRef.current = null;
            setIssue(initialError ? { type: 'wrong', message: initialError } : null);
            setIsVerifying(false);
            setResendTimer(RESEND_SECONDS);
            setJustResent(false);
            setLockTimer(0);
            setIsChangingEmail(false);
            setNewEmail('');
            setEmailChangeError(undefined);

            requestAnimationFrame(() => {
                const alreadyFocused = otpInputsRef.current.inputRefs.current.some(
                    (ref) => ref && ref === document.activeElement
                );
                if (!alreadyFocused) {
                    otpInputsRef.current.inputRefs.current[0]?.focus();
                }
            });
        }
        // oxlint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    // Typed error pushed by the parent (each new object re-triggers)
    useEffect(() => {
        if (externalIssue) applyIssue(externalIssue);
        // oxlint-disable-next-line react-hooks/exhaustive-deps
    }, [externalIssue]);

    // Back-compat plain-string error
    useEffect(() => {
        if (initialError) applyIssue({ type: 'wrong', message: initialError });
        // oxlint-disable-next-line react-hooks/exhaustive-deps
    }, [initialError]);

    // Reset success guard when closing or submitting
    useEffect(() => {
        if (!isOpen || fetcher.state === 'submitting') {
            hasCalledOnSuccessRef.current = false;
        }
    }, [isOpen, fetcher.state]);



    useEffect(() => {
        if (onVerifyCode) return;

        console.log('[OTP DEBUG] Fetcher lifecycle:', {
            state: fetcher.state,
            data: fetcher.data,
            formAction: fetcher.formAction,
            fetcherKey,
            isOpen,
            isRegistration,
        });

        if (fetcher.state !== 'idle' || !fetcher.data) {
            return;
        }

        if (fetcher.data.success === true && !hasCalledOnSuccessRef.current) {
            hasCalledOnSuccessRef.current = true;

            console.log('[OTP DEBUG] Calling onSuccess:', {
                isRegistration,
                data: fetcher.data,
            });

            setIssue(null);
            setIsVerifying(false);
            otpInputsRef.current.clear();

            const meta = {
                ...(fetcher.data.wishlistMerge && {
                    wishlistMerge: fetcher.data.wishlistMerge,
                }),
                ...(fetcher.data.preferenceToken && {
                    signupPreferenceToken: fetcher.data.preferenceToken,
                }),
                ...(typeof fetcher.data.authenticated === 'boolean' && {
                    authenticated: fetcher.data.authenticated,
                }),
            };

            onSuccess(
                fetcher.data.tokenResponse,
                Object.keys(meta).length ? meta : undefined
            );
        } else if (fetcher.data.success === false && fetcher.data.error) {
            const rawMessage = fetcher.data.error.message;

            if (fetcher.data.error.code === ErrorCode.CONFLICT) {
                applyIssue({
                    type: 'account-exists',
                    message: String(
                        t('signup:accountAlreadyExists', {
                            defaultValue:
                                'An account with this phone number or email already exists. Sign in or use different details.',
                        })
                    ),
                });
                return;
            }
            const type = classifyIssue(rawMessage);
            const friendly = String(
                t(getPasswordlessErrorMessageKey(rawMessage) as never)
            );

            applyIssue({
                type,
                message: type === 'wrong' ? friendly : undefined,
            });
        }
        // oxlint-disable-next-line react-hooks/exhaustive-deps
    }, [fetcher.state, fetcher.data, onSuccess, onVerifyCode]);

    const handleResend = async () => {
        if (!onResendCode || resendTimer > 0) return;

        setResendTimer(RESEND_SECONDS);
        try {
            await onResendCode();
            // Figma "New code sent": clear boxes + errors, focus first box, green status line
            otpInputsRef.current.clear();
            lastSubmittedRef.current = null;
            setIssue(null);
            setJustResent(true);
            focusFirst();
        } catch {
            setIssue({ type: 'wrong', message: t('resendCodeError', 'Could not resend the code. Try again.') });
            setResendTimer(0);
        }
    };

    const handleInputChange = (index: number, value: string) => {
        otpInputs.setValue(index, value);
        lastSubmittedRef.current = null;
        setJustResent(false);
        setIssue((prev) => (prev?.type === 'locked' || prev?.type === 'account-exists' ? prev : null));
    };

    const enteredOtp = otpInputs.values.join('');
    const visibleCount = Math.min(Math.max(otpLength, enteredOtp.length), MAX_OTP_LENGTH);
    // A gap (empty slot before a filled one) would make join('') collapse to a wrong code.
    const hasGap = otpInputs.values.some((value, index) => value === '' && index < enteredOtp.length);
    const isComplete = enteredOtp.length === visibleCount && enteredOtp.length >= MIN_OTP_LENGTH && !hasGap;
    const busy = isVerifying || isLoading;
    const canResend = Boolean(onResendCode) && resendTimer === 0 && !busy;

    // Auto-submit once every visible slot is filled, but never re-send a code that was just rejected.
    useEffect(() => {
        if (isComplete && !busy && !isLocked && lastSubmittedRef.current !== enteredOtp) {
            handleVerify(enteredOtp);
        }
        // oxlint-disable-next-line react-hooks/exhaustive-deps
    }, [enteredOtp, visibleCount, hasGap, isVerifying, isLoading, isLocked]);

    const title = isChangingEmail
        ? t('changeEmailTitle', 'Change email')
        : purpose === 'email-confirmation'
            ? t('confirmEmailTitle', 'Confirm your email')
            : t('otpModalTitle', 'Enter the code');

    const wrongStyle = issue?.type === 'wrong';
    const issueText =
        issue?.type === 'wrong'
            ? (issue.message ?? t('wrongCode', 'Wrong code. Try again.'))
            : issue?.type === 'expired'
                ? t('codeExpired', 'Code expired.')
                : issue?.type === 'locked'
                    ? t('tooManyTries', {
                        defaultValue: 'Too many tries. Try again in {{time}}',
                        time: formatTimer(lockTimer),
                    })
                    : issue?.type === 'account-exists'
                        ? issue.message
                        : null;

    const handleSaveEmail = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const normalizedEmail = newEmail.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            setEmailChangeError(t('invalidEmail', 'Please enter a valid email address.'));
            return;
        }
        onChangeEmail?.(normalizedEmail);
        setIsChangingEmail(false);
        setNewEmail('');
        setEmailChangeError(undefined);
        setIssue(null);
        setResendTimer(RESEND_SECONDS);
        setJustResent(false);
        lastSubmittedRef.current = null;
        otpInputsRef.current.clear();
    };

    const content = isChangingEmail ? (
        <div className="flex h-full flex-col">
            <div className="relative flex items-start justify-center">
                <Logo className="h-auto w-[110px]" width={110} height={44} />
                {isMobile && (
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t('close', 'Close')}
                        className="absolute right-0 top-0 flex size-8 items-center justify-center rounded-full hover:bg-gray-100">
                        <X className="size-5" />
                    </button>
                )}
            </div>
            <h2 className="mt-4 text-center text-2xl font-semibold">{t('changeEmailTitle', 'Change email')}</h2>
            <form onSubmit={handleSaveEmail} className="mt-5 space-y-3">
                <div className="space-y-1">
                    <Label htmlFor="otp-current-email" className="text-xs font-normal text-muted-foreground">
                        {t('currentEmail', 'Current email')} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                        id="otp-current-email"
                        type="email"
                        value={email}
                        readOnly
                        className="h-9 rounded-none border-0 border-b border-destructive bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
                    />
                    <p className="text-xs text-[#DC2626]">{t('emailUndeliverable', 'We could not deliver to this email.')}</p>
                </div>
                <div className="space-y-1">
                    <Label htmlFor="otp-new-email" className="text-xs font-normal text-muted-foreground">
                        {t('newEmail', 'New email')} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                        id="otp-new-email"
                        type="email"
                        autoComplete="email"
                        value={newEmail}
                        onChange={(event) => {
                            setNewEmail(event.target.value);
                            setEmailChangeError(undefined);
                        }}
                        aria-invalid={Boolean(emailChangeError)}
                        className="h-9 rounded-none border-0 border-b border-input bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
                        placeholder={t('emailExample', 'name@example.com')}
                    />
                    {emailChangeError && (
                        <p role="alert" className="text-xs text-[#DC2626]">
                            {emailChangeError}
                        </p>
                    )}
                </div>
                <button
                    type="submit"
                    className="mt-2 flex h-11 w-full items-center justify-center rounded-lg bg-[#FFCF06] text-sm font-medium text-black hover:brightness-95">
                    {t('saveAndSendCode', 'Save and send code')}
                </button>
            </form>
        </div>
    ) : (
        <div className="flex h-full flex-col">
            <div className="relative flex items-start justify-center">
                <Logo className="h-auto w-[110px]" width={110} height={44} />
                {/* Mobile has no built-in close button (Drawer); desktop uses the Dialog's own X */}
                {isMobile && (
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t('close', 'Close')}
                        className="absolute right-0 top-0 flex size-8 items-center justify-center rounded-full hover:bg-gray-100">
                        <X className="size-5" />
                    </button>
                )}
            </div>

            <h2 className="mt-4 text-center text-2xl font-semibold">{title}</h2>

            <p className="mt-2 text-xs text-muted-foreground">
                {deliveryNotice ??
                    (purpose === 'email-confirmation'
                        ? `We have sent a ${visibleCount}-digit code to ${formatDestination(email)}.`
                        : t('otpSentTo', {
                            defaultValue: 'We sent a {{length}}-digit code to {{destination}}.',
                            length: visibleCount,
                            destination: formatDestination(email),
                        }))}
            </p>

            {purpose === 'email-confirmation' && onChangeEmail ? (
                <button
                    type="button"
                    onClick={() => {
                        setIsChangingEmail(true);
                        setEmailChangeError(undefined);
                    }}
                    className="mt-1 self-start text-xs font-medium text-[#F21C78] hover:underline">
                    {t('changeEmailTitle', 'Change email')}
                </button>
            ) : onChangeNumber ? (
                <button
                    type="button"
                    onClick={onChangeNumber}
                    className="mt-1 self-start text-xs font-medium text-pink-600 hover:underline">
                    {t('changeNumber', 'Change number')}
                </button>
            ) : null}

            {/* Figma "Code expired": red banner above the boxes */}
            {(issue?.type === 'expired' || issue?.type === 'account-exists') && (
                <p
                    role="alert"
                    className="mt-4 rounded px-3 py-2 text-xs"
                    style={{ backgroundColor: '#FEF2F2', color: ERROR }}>
                    {issueText}
                </p>
            )}

            <div
                className="mt-6 grid justify-center gap-2"
                style={{ gridTemplateColumns: `repeat(${visibleCount}, minmax(0, 3rem))` }}
                dir="ltr">
                {Array.from({ length: visibleCount }, (_, index) => `otp-input-${index}`).map((inputId, index) => (
                    <Input
                        key={inputId}
                        ref={refCallbacks[index]}
                        type="text"
                        inputMode="numeric"
                        autoComplete={index === 0 ? 'one-time-code' : 'off'}
                        maxLength={1}
                        value={otpInputs.values[index] || ''}
                        onChange={(e) => handleInputChange(index, e.target.value)}
                        onKeyDown={(e) => otpInputs.handleKeyDown(index, e)}
                        onPaste={otpInputs.handlePaste}
                        disabled={busy || isLocked}
                        // oxlint-disable-next-line jsx-a11y/no-autofocus -- focus first digit on modal open
                        autoFocus={index === 0}
                        style={wrongStyle ? { borderColor: ERROR, color: ERROR } : undefined}
                        className="aspect-square h-auto w-full min-w-0 rounded-lg border border-gray-300 bg-white p-0 text-center text-base font-semibold !shadow-none focus-visible:border-foreground focus-visible:ring-0 disabled:opacity-100 disabled:border-gray-200"
                        aria-label={`${t('otpCodeLabel')} ${index + 1} of ${visibleCount}`}
                        aria-invalid={wrongStyle || undefined}
                    />
                ))}
            </div>

            {/* Figma "Wrong code": red text under the boxes, left aligned */}
            {wrongStyle && (
                <p
                    role="alert"
                    className={`mt-3 text-xs ${purpose === 'email-confirmation' ? 'rounded px-3 py-2' : ''}`}
                    style={
                        purpose === 'email-confirmation'
                            ? { backgroundColor: '#FFEEEE', color: ERROR }
                            : { color: ERROR }
                    }>
                    {issueText}
                </p>
            )}

            <button
                type="button"
                disabled={!isComplete || busy || isLocked}
                onClick={() => handleVerify(enteredOtp)}
                style={{
                    backgroundColor: isComplete && !isLocked ? YELLOW : GRAY_BG,
                    color: isComplete && !isLocked ? '#000' : GRAY_TEXT,
                }}
                className={`${wrongStyle ? 'mt-4' : 'mt-5'} flex h-11 w-full items-center justify-center rounded-lg text-sm font-medium transition ${isComplete && !busy && !isLocked ? 'hover:brightness-95 active:brightness-90' : 'cursor-not-allowed'
                    }`}>
                {busy ? <Dots label={t('verifying', 'Verifying')} /> : t('verify', 'Verify')}
            </button>

            {/* Figma "Too many tries": red centered text under the button, no resend line */}
            {issue?.type === 'locked' ? (
                <p role="alert" className="mt-5 text-center text-xs" style={{ color: ERROR }}>
                    {issueText}
                </p>
            ) : (
                onResendCode && (
                    <div className="mt-5 text-center text-xs">
                        {resendTimer > 0 ? (
                            justResent ? (
                                <span style={{ color: SUCCESS }}>
                                    {t('newCodeSent', {
                                        defaultValue: 'New code sent. Resend in {{time}}',
                                        time: formatTimer(resendTimer),
                                    })}
                                </span>
                            ) : (
                                <span className="text-muted-foreground">
                                    {t('resendCodeIn', {
                                        defaultValue: 'Resend code in {{time}}',
                                        time: formatTimer(resendTimer),
                                    })}
                                </span>
                            )
                        ) : (
                            <button
                                type="button"
                                onClick={() => {
                                    void handleResend();
                                }}
                                disabled={!canResend}
                                className={`font-medium hover:underline disabled:opacity-50 ${purpose === 'email-confirmation' ? 'text-[#F21C78]' : 'text-pink-600'
                                    }`}>
                                {t('resendCode', 'Resend code')}
                            </button>
                        )}
                    </div>
                )
            )}
        </div>
    );

    if (isMobile) {
        return (
            <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
                <DrawerContent data-testid="otp-modal" className="max-h-[92dvh] overflow-hidden rounded-t-xl !bg-white">
                    <DrawerHeader className="sr-only">
                        <DrawerTitle>{title}</DrawerTitle>
                        <DrawerDescription>
                            {deliveryNotice ??
                                (purpose === 'email-confirmation'
                                    ? `Email confirmation code sent to ${email}`
                                    : t('otpModalDescription', { email, otpLength }))}
                        </DrawerDescription>
                    </DrawerHeader>
                    <div className="min-h-0 overflow-y-auto px-5 pb-6 pt-4">{content}</div>
                </DrawerContent>
            </Drawer>
        );
    }

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                data-testid="otp-modal"
                className="!h-[552px] !w-[390px] !max-w-[calc(100vw-2rem)] gap-0 overflow-visible rounded-xl !bg-white p-6 [&>button]:cursor-pointer">
                <DialogHeader className="sr-only">
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>
                        {deliveryNotice ??
                            (purpose === 'email-confirmation'
                                ? `Email confirmation code sent to ${email}`
                                : t('otpModalDescription', { email, otpLength }))}
                    </DialogDescription>
                </DialogHeader>
                {content}
            </DialogContent>
        </Dialog>
    );
}
