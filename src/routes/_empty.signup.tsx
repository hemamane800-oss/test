// /**
//  * Copyright 2026 Salesforce, Inc.
//  *
//  * Licensed under the Apache License, Version 2.0 (the "License");
//  * you may not use this file except in compliance with the License.
//  * You may obtain a copy of the License at
//  *
//  *     http://www.apache.org/licenses/LICENSE-2.0
//  *
//  * Unless required by applicable law or agreed to in writing, software
//  * distributed under the License is distributed on an "AS IS" BASIS,
//  * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
//  * See the License for the specific language governing permissions and
//  * limitations under the License.
//  */
// import { lazy, Suspense, useEffect, useState, type ReactElement } from 'react';
// import { redirect, Form, useActionData, useFetcher } from 'react-router';
// import type { Route } from './+types/_empty.signup';
// import { useNavigate } from '@/hooks/use-navigate';
// import { Link } from '@/components/link';
// import { Card } from '@/components/ui/card';
// import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
// import { resourceRoutes, routes } from '@/route-paths';

// // components
// import { SignupForm } from '@/components/signup-form';
// import { SignupPreferences, type SignupJourney } from '@/components/signup-form/signup-preferences';
// import { UITarget } from '@/targets/ui-target';
// import { SeoMeta } from '@/components/seo-meta';

// import { getSafeReturnUrl } from '@/lib/utils';
// import { getAuth, requestOtp } from '@/middlewares/auth.server';
// import { getTranslation } from '@salesforce/storefront-next-runtime/i18n';
// import { useTranslation } from 'react-i18next';
// import { getLogger } from '@/lib/logger.server';
// import { getConfig, useConfig } from '@salesforce/storefront-next-runtime/config';
// import { getBrowserTurnstileSiteKey, getTurnstileMode, isTurnstileEnabled } from '@/lib/turnstile/utils';
// import { enforceTurnstile } from '@/lib/turnstile/enforce.server';
// import { COOKIE_TURNSTILE_VERIFIED, TURNSTILE_VERIFIED_MAX_AGE } from '@/lib/turnstile/constants';
// import { createCookie, getCookieConfig, getCookieNameWithSiteId } from '@/lib/cookie-utils.server';
// import { redactEmailForLog } from '@/lib/turnstile/log-redact.server';
// import { getPasswordlessErrorMessageKey, extractErrorMessage } from '@/lib/auth/error-handler';
// import {
//     readPendingSignupPhoneCookie,
//     serializePendingSignupPhoneCookie,
// } from '@/lib/auth/remembered-email-cookie.server';
// import type { SignupFormData } from '@/components/signup-form/types';

// const OtpModal = lazy(() => import('@/components/login/otp-modal'));

// type SignupLoaderData = {
//     showOTPModal: boolean;
//     email: string;
//     firstName: string;
//     lastName: string;
//     phone: string;
//     returnUrl: string;
//     otpLength: number;
// };

// type SignupActionResponse = {
//     error: string;
// };

// export async function loader({ request, context }: Route.LoaderArgs): Promise<SignupLoaderData | Response> {
//     const session = getAuth(context);
//     const url = new URL(request.url);
//     const isOtpPending = url.searchParams.get('otp') === 'true';

//     // If the user is already registered and the OTP is not pending, redirect to the home page
//     if (session.userType === 'registered' && !isOtpPending) {
//         return redirect(routes.home);
//     }

//     const config = getConfig(context);
//     const phone = (await readPendingSignupPhoneCookie(request, context)) || '';

//     return {
//         showOTPModal: isOtpPending,
//         email: url.searchParams.get('email') || '',
//         firstName: url.searchParams.get('firstName') || '',
//         lastName: url.searchParams.get('lastName') || '',
//         phone,
//         returnUrl: getSafeReturnUrl(url.searchParams.get('returnUrl')),
//         otpLength: config.auth.otpLength,
//     };
// }

// /**
//  * This server action is required for authentication, because registration must be handled server-side for security reasons,
//  * and proper integration with session management and Salesforce Commerce Cloud's authentication system.
//  */
// export async function action({ request, context }: Route.ActionArgs): Promise<SignupActionResponse | Response> {
//     const logger = getLogger(context);
//     const { t } = getTranslation(context);
//     const formData = await request.formData();
//     const firstName = formData.get('firstName')?.toString()?.trim();
//     const lastName = formData.get('lastName')?.toString()?.trim();
//     const email = formData.get('email')?.toString()?.trim().toLowerCase();
//     const phone = formData.get('phone')?.toString()?.trim();
//     const acceptedTerms = formData.get('acceptedTerms') === 'true';
//     const turnstileToken = formData.get('turnstileToken')?.toString();
//     const url = new URL(request.url);
//     const returnUrl = getSafeReturnUrl(url.searchParams.get('returnUrl'));

//     logger.debug('Signup: starting');

//     if (!firstName || !lastName || !email || !phone || !/^\+[1-9]\d{6,14}$/.test(phone) || !acceptedTerms) {
//         logger.warn('Signup: invalid or missing registration fields');
//         return { error: t('signup:allFieldsRequired') };
//     }

//     const appConfig = getConfig(context);
//     const { allowed, cookieValue } = await enforceTurnstile({
//         request,
//         config: appConfig,
//         turnstileToken,
//         logger,
//         actionName: 'signup',
//         email,
//         turnstileCookieName: getCookieNameWithSiteId(COOKIE_TURNSTILE_VERIFIED, context),
//     });
//     if (!allowed) {
//         logger.warn('Signup: Turnstile verification failed', { email: redactEmailForLog(email) });
//         return { error: t('errors:genericTryAgain') };
//     }

//     try {
//         await requestOtp(context, { channel: 'phone', recipient: phone });
//         logger.info('Signup: custom phone OTP requested');

//         const params = new URLSearchParams({
//             otp: 'true',
//             email,
//             firstName,
//             lastName,
//             returnUrl,
//         });
//         const headers = new Headers();
//         if (cookieValue !== null) {
//             const tvCookie = createCookie<string>(
//                 COOKIE_TURNSTILE_VERIFIED,
//                 getCookieConfig({ httpOnly: true, maxAge: TURNSTILE_VERIFIED_MAX_AGE }, context),
//                 context
//             );
//             headers.append('Set-Cookie', await tvCookie.serialize(cookieValue));
//         }
//         headers.append('Set-Cookie', await serializePendingSignupPhoneCookie(context, phone));
//         return redirect(`${url.pathname}?${params.toString()}`, { headers });
//     } catch (error) {
//         logger.error('Signup: passwordless registration failed', { error });
//         return { error: t(getPasswordlessErrorMessageKey(extractErrorMessage(error))) };
//     }
// }

// export default function Signup({ loaderData }: { loaderData: SignupLoaderData }): ReactElement {
//     const actionData = useActionData<typeof action>();
//     const requestOtpFetcher = useFetcher<{ success: boolean; error?: { message: string } }>();
//     const preferenceFetcher = useFetcher<{ success: boolean; error?: { message: string } }>();
//     const [pendingSignup, setPendingSignup] = useState<SignupFormData | null>(null);
//     const [isOtpOpen, setIsOtpOpen] = useState(loaderData.showOTPModal);
//     const [signupAuthenticated, setSignupAuthenticated] = useState(false);
//     const [showSignupPreferences, setShowSignupPreferences] = useState(false);
//     const [signupPreferenceStep, setSignupPreferenceStep] = useState<'journey' | 'categories'>('journey');
//     const [signupJourney, setSignupJourney] = useState<SignupJourney | null>(null);
//     const [signupCategories, setSignupCategories] = useState<string[]>([]);
//     const [signupPreferenceToken, setSignupPreferenceToken] = useState<string>();
//     const [signupPreferenceError, setSignupPreferenceError] = useState<string>();
//     const [signupError, setSignupError] = useState<string>();
//     const [showSignupSuccess, setShowSignupSuccess] = useState(false);
//     const error = actionData?.error ?? signupError;
//     const { t } = useTranslation('signup');
//     const { email, firstName, lastName, phone } = loaderData;
//     const navigate = useNavigate();
//     const config = useConfig();
//     const turnstileEnabled = isTurnstileEnabled(config);
//     const turnstileSiteKey = getBrowserTurnstileSiteKey(config);
//     const turnstileMode = getTurnstileMode(config);
//     const signupForOtp = pendingSignup ?? { firstName, lastName, email, phone, acceptedTerms: true };

//     useEffect(() => {
//         if (requestOtpFetcher.state !== 'idle' || !requestOtpFetcher.data) return;
//         if (requestOtpFetcher.data.success) {
//             setSignupError(undefined);
//             setIsOtpOpen(true);
//         } else {
//             setSignupError(requestOtpFetcher.data.error?.message || 'Something went wrong. Try again.');
//         }
//     }, [requestOtpFetcher.state, requestOtpFetcher.data, t]);

//     useEffect(() => {
//         if (preferenceFetcher.state !== 'idle' || !preferenceFetcher.data) return;
//         if (preferenceFetcher.data.success) {
//             setSignupPreferenceToken(undefined);
//             setSignupPreferenceError(undefined);
//             setShowSignupPreferences(false);
//             setSignupPreferenceStep('journey');
//             void navigate(signupAuthenticated ? routes.accountOverview : routes.login);
//         } else {
//             setSignupPreferenceError(
//                 preferenceFetcher.data.error?.message || 'Could not save your signup preferences. Please try again.'
//             );
//         }
//     }, [preferenceFetcher.state, preferenceFetcher.data, navigate, signupAuthenticated]);

//     const handleSignupSubmit = (data: SignupFormData) => {
//         setPendingSignup(data);
//         setSignupError(undefined);
//         const formData = new FormData();
//         formData.set('registerCustomer', 'true');
//         formData.set('firstName', data.firstName);
//         formData.set('lastName', data.lastName);
//         formData.set('email', data.email);
//         formData.set('phone', data.phone);
//         formData.set('acceptedTerms', String(data.acceptedTerms));
//         if (data.turnstileToken) formData.set('turnstileToken', data.turnstileToken);
//         requestOtpFetcher.submit(formData, {
//             method: 'POST',
//             action: resourceRoutes.authorizePasswordlessEmail,
//         });
//     };

//     const handleResendCode = async (): Promise<void> => {
//         const signup = pendingSignup ?? { firstName, lastName, email, phone, acceptedTerms: true };
//         const formData = new FormData();
//         formData.append('registerCustomer', 'true');
//         formData.append('email', signup.email);
//         formData.append('firstName', signup.firstName);
//         formData.append('lastName', signup.lastName);
//         formData.append('phone', signup.phone);
//         formData.append('acceptedTerms', 'true');
//         const response = await fetch(resourceRoutes.authorizePasswordlessEmail, { method: 'POST', body: formData });
//         const result = (await response.json()) as { success?: boolean; error?: { message?: string } };
//         if (!response.ok || !result.success) {
//             throw new Error(result.error?.message || 'Could not resend the verification code.');
//         }
//     };

//     const continueSignupPreferences = () => {
//         if (signupPreferenceStep === 'journey') {
//             setSignupPreferenceStep('categories');
//             return;
//         }
//         submitSignupPreferences(false);
//     };

//     const submitSignupPreferences = (skip: boolean) => {
//         if (preferenceFetcher.state !== 'idle') return;
//         if (!signupPreferenceToken) {
//             if (skip) {
//                 setShowSignupPreferences(false);
//                 void navigate(routes.login);
//             } else {
//                 setSignupPreferenceError('Signup preference authorization is missing. Please try again later.');
//             }
//             return;
//         }

//         setSignupPreferenceError(undefined);
//         const formData = new FormData();
//         formData.set('intent', skip ? 'skipSignupPreferences' : 'saveSignupPreferences');
//         formData.set('phone', signupForOtp.phone);
//         formData.set('preferenceToken', signupPreferenceToken);
//         if (!skip && signupJourney) {
//             formData.set('userPreference', signupJourney);
//             formData.set('userPreferenceCategory', JSON.stringify(signupCategories));
//         }
//         preferenceFetcher.submit(formData, {
//             method: 'POST',
//             action: resourceRoutes.signupVerify,
//         });
//     };

//     const toggleSignupCategory = (category: string) => {
//         setSignupCategories((selected) =>
//             selected.includes(category) ? selected.filter((item) => item !== category) : [...selected, category]
//         );
//     };
//     const handleContinueShopping = () => {
//         setShowSignupSuccess(false);
//         setSignupPreferenceStep('journey');
//         setShowSignupPreferences(true);
//     };
//     return (
//         <>
//             <div
//                 data-section="auth"
//                 className="min-h-screen flex items-center justify-center bg-background py-12 section-container">
//                 <SeoMeta
//                     title={t('meta.title', { defaultValue: 'Sign Up' })}
//                     description={t('meta.description', {
//                         defaultValue: 'Create an account to save your preferences and track your orders.',
//                     })}
//                     openGraph={{ type: 'website' }}
//                 />
//                 <div className="max-w-md w-full space-y-8">
//                     <div>
//                         <h1 className="mt-6 text-center text-3xl font-bold text-foreground">{t('title')}</h1>
//                         <p className="mt-2 text-center text-sm text-muted-foreground">{t('subtitle')}</p>
//                     </div>

//                     <Card className="p-8">
//                         <SignupForm
//                             Form={Form}
//                             error={error}
//                             isSubmitting={requestOtpFetcher.state !== 'idle'}
//                             onSignupSubmit={handleSignupSubmit}
//                             onLoginClick={() => navigate(routes.login)}
//                             turnstileEnabled={turnstileEnabled}
//                             turnstileSiteKey={turnstileSiteKey}
//                             turnstileMode={turnstileMode}
//                         />
//                         <div className="text-center mt-6">
//                             <p className="text-sm text-muted-foreground">
//                                 {t('haveAccountQuestion')}
//                                 <Link to={routes.login} className="font-medium text-primary hover:underline">
//                                     {t('signIn')}
//                                 </Link>
//                             </p>
//                         </div>
//                     </Card>
//                     <UITarget targetId="sfcc.userRegistration.address.validation" />
//                 </div>
//             </div>
//             {isOtpOpen && (
//                 <Suspense fallback={null}>
//                     <OtpModal
//                         isOpen={isOtpOpen}
//                         email={signupForOtp.phone}
//                         otpLength={6}
//                         isRegistration={true}
//                         verifyActionUrl={resourceRoutes.signupVerify}
//                         verificationFields={{
//                             acceptedTerms: String(signupForOtp.acceptedTerms),
//                             phone: signupForOtp.phone,
//                             email: signupForOtp.email,
//                             firstName: signupForOtp.firstName,
//                             lastName: signupForOtp.lastName,
//                         }}
//                         deliveryNotice="No email is sent in test mode. Check LoginOTPVerification in Business Manager for the code."
//                         onClose={() => {
//                             setIsOtpOpen(false);
//                             setPendingSignup(null);
//                             void navigate('/signup');
//                         }}
//                         onSuccess={(_tokenResponse, meta) => {
//                             setSignupPreferenceToken(meta?.signupPreferenceToken);
//                             setSignupAuthenticated(meta?.authenticated === true);
//                             setSignupPreferenceError(undefined);

//                             setIsOtpOpen(false);

//                             // Show success modal first
//                             setShowSignupSuccess(true);

//                             // Keep preferences closed until Continue Shopping is clicked
//                             setShowSignupPreferences(false);
//                             setSignupPreferenceStep('journey');
//                         }}
//                         onResendCode={handleResendCode}
//                     />
//                 </Suspense>
//             )}

//             <Dialog
//                 open={showSignupSuccess}
//                 onOpenChange={setShowSignupSuccess}
//             >
//                 <DialogContent
//                     showCloseButton={false}
//                     className="!w-[390px] !max-w-[calc(100vw-2rem)] rounded-xl bg-white p-8 text-center"
//                 >
//                     <DialogTitle className="text-2xl font-bold text-foreground">
//                         Signup Successful!
//                     </DialogTitle>

//                     <p className="mt-3 text-sm text-muted-foreground">
//                         Your account has been created successfully.
//                         Welcome aboard!
//                     </p>

//                     <button
//                         type="button"
//                         onClick={handleContinueShopping}
//                         className="mt-6 w-full rounded-md bg-primary px-6 py-3 font-semibold text-primary-foreground hover:opacity-90"
//                     >
//                         Continue Shopping
//                     </button>
//                 </DialogContent>
//             </Dialog>
//             <Dialog
//                 open={showSignupPreferences}
//                 onOpenChange={(open) => {
//                     setShowSignupPreferences(open);

//                     if (!open) {
//                         setSignupPreferenceStep('journey');
//                     }
//                 }}>
//                 <DialogContent
//                     showCloseButton={false}
//                     className="!h-auto !max-h-[calc(100dvh-2rem)] !w-[390px] !max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto rounded-xl !bg-white p-0">
//                     <DialogTitle className="sr-only">Choose your signup preferences</DialogTitle>
//                     <SignupPreferences
//                         step={signupPreferenceStep}
//                         journey={signupJourney}
//                         selectedCategories={signupCategories}
//                         onJourneyChange={setSignupJourney}
//                         onCategoryToggle={toggleSignupCategory}
//                         onContinue={continueSignupPreferences}
//                         onSkip={() => submitSignupPreferences(true)}
//                         isSaving={preferenceFetcher.state !== 'idle'}
//                     />
//                     {signupPreferenceError && (
//                         <p role="alert" className="px-6 pb-4 text-sm text-destructive">
//                             {signupPreferenceError}
//                         </p>
//                     )}
//                 </DialogContent>
//             </Dialog>
//         </>
//     );
// }
