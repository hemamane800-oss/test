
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

import type { Route } from './+types/action.authorize-passwordless-email';
import { data } from 'react-router';
import { authorizePasswordless } from '@/middlewares/auth.server';
import { extractErrorMessage } from '@/lib/auth/error-handler';
import { createActionError } from '@/lib/action-error-helpers.server';
import { ErrorCode, type ActionError } from '@/lib/error-codes';
import { getLogger } from '@/lib/logger.server';
import { getConfig } from '@salesforce/storefront-next-runtime/config';
import { getLoginPreferences } from '@/lib/login-preferences.server';
import { enforceTurnstile } from '@/lib/turnstile/enforce.server';
import { redactEmailForLog } from '@/lib/turnstile/log-redact.server';
import { createCookie, getCookieConfig, getCookieNameWithSiteId } from '@/lib/cookie-utils.server';
import { COOKIE_TURNSTILE_VERIFIED, TURNSTILE_VERIFIED_MAX_AGE } from '@/lib/turnstile/constants';
import {
    serializePasswordlessEmailCookie,
    serializePendingSignupPhoneCookie,
} from '@/lib/auth/remembered-email-cookie.server';
import { ApiError } from '@/scapi';

export type AuthorizePasswordlessEmailResponse = {
    success: boolean;
    error?: ActionError;
    email?: string;
    phone?: string;
    requiresLogin?: boolean;
};

/**
 * Authorize passwordless login or registration through SLAS.
 */
export async function action({
    request,
    context,
}: Route.ActionArgs): Promise<ReturnType<typeof data<AuthorizePasswordlessEmailResponse>>> {
    const logger = getLogger(context);

    if (request.method !== 'POST') {
        return data(
            {
                success: false,
                error: createActionError({
                    code: ErrorCode.METHOD_NOT_ALLOWED,
                    message: 'Method not allowed',
                }),
            },
            { status: 405 }
        );
    }

    const formData = await request.formData();
    const email = formData.get('email')?.toString()?.trim();
    const firstName = formData.get('firstName')?.toString()?.trim();
    const lastName = formData.get('lastName')?.toString()?.trim();
    const phone = formData.get('phone')?.toString()?.trim();
    const isRegistration = formData.get('registerCustomer') === 'true';
    const acceptedTerms = formData.get('acceptedTerms') === 'true';
    const turnstileToken = formData.get('turnstileToken')?.toString();
    const strictVerify = formData.get('strictVerify')?.toString() === 'true';

    if (!email) {
        return data(
            {
                success: false,
                error: createActionError({
                    code: ErrorCode.REQUIRED_FIELD,
                    message: 'Email is required',
                }),
            },
            { status: 400 }
        );
    }

    if (
        isRegistration &&
        (!firstName ||
            !lastName ||
            !phone ||
            !/^\+[1-9]\d{6,14}$/.test(phone) ||
            !acceptedTerms)
    ) {
        return data(
            {
                success: false,
                error: createActionError({
                    code: ErrorCode.REQUIRED_FIELD,
                    message: 'Enter your name, a valid phone number, and accept the terms.',
                }),
            },
            { status: 400 }
        );
    }

    const appConfig = getConfig(context);

    const { emailVerificationEnabled } = await getLoginPreferences(context);

    if (!emailVerificationEnabled && !isRegistration) {
        logger.info('AuthorizePasswordlessEmail: email verification disabled, skipping SLAS', {
            email: redactEmailForLog(email),
        });

        return data({ success: false, requiresLogin: true, email });
    }

    const { allowed, cookieValue } = await enforceTurnstile({
        request,
        config: appConfig,
        turnstileToken,
        logger,
        actionName: 'authorize-passwordless-email',
        email,
        turnstileCookieName: getCookieNameWithSiteId(COOKIE_TURNSTILE_VERIFIED, context),
    });

    if (!allowed) {
        return data(
            {
                success: false,
                error: createActionError({
                    code: ErrorCode.NOT_AUTHORIZED,
                    message: 'Turnstile verification failed',
                }),
            },
            { status: 403 }
        );
    }

    const headers = new Headers();

    if (cookieValue !== null) {
        const tvCookie = createCookie<string>(
            COOKIE_TURNSTILE_VERIFIED,
            getCookieConfig({ httpOnly: true, maxAge: TURNSTILE_VERIFIED_MAX_AGE }, context),
            context
        );

        headers.append('Set-Cookie', await tvCookie.serialize(cookieValue));
    }

    const rememberSignup = async () => {
        headers.append('Set-Cookie', await serializePasswordlessEmailCookie(context, email));

        if (isRegistration && phone) {
            headers.append('Set-Cookie', await serializePendingSignupPhoneCookie(context, phone));
        }
    };

    /**
     * Start SLAS passwordless login or registration.
     * SLAS generates and validates the TOTP.
     */
    const startPasswordless = async (verifyEmail: boolean) => {
        await authorizePasswordless(context, {
            userid: email,
            strictVerify: verifyEmail,
            ...(isRegistration && {
                registerCustomer: true,
                firstName,
                lastName,
                phoneNumber: phone,
            }),
        });
    };

    try {
        await startPasswordless(strictVerify);

        logger.info('AuthorizePasswordlessEmail: SLAS passwordless authorization initiated', {
            email: redactEmailForLog(email),
            isRegistration,
        });

        await rememberSignup();

        return data(
            {
                success: true,
                email,
                ...(isRegistration && phone ? { phone } : {}),
            },
            { headers }
        );
        } catch (error) {
        if (error instanceof ApiError) {
            logger.error('SLAS registration error details', {
                status: error.status,
                message: error.message,
                details: JSON.stringify(error),
                extractedMessage: extractErrorMessage(error),
            });
        } else {
            logger.error('SLAS unexpected error', {
                message: error instanceof Error ? error.message : String(error),
            });
        }

        const status =
            typeof error === 'object' &&
            error !== null &&
            'status' in error &&
            typeof error.status === 'number'
                ? error.status
                : undefined;

        if (status === 429) {
            logger.warn('AuthorizePasswordlessEmail: OTP request rate limited');

            return data(
                {
                    success: false,
                    error: createActionError({
                        code: ErrorCode.RATE_LIMITED,
                        message: 'Too many verification code requests. Please wait before trying again.',
                    }),
                },
                { status: 429, headers }
            );
        }

        if (error instanceof ApiError) {
            if (error.status === 400 && /email not verified/i.test(extractErrorMessage(error))) {
                try {
                    await startPasswordless(false);

                    logger.info('AuthorizePasswordlessEmail: SLAS authorization initiated after email verification recovery');

                    await rememberSignup();

                    return data(
                        {
                            success: true,
                            email,
                            ...(isRegistration && phone ? { phone } : {}),
                        },
                        { headers }
                    );
                } catch (recoveryError) {

                    
                    logger.error('AuthorizePasswordlessEmail: verify-email recovery dispatch failed', {
                        email: redactEmailForLog(email),
                        recoveryStatus: recoveryError instanceof ApiError ? recoveryError.status : undefined,
                        recoveryMessage:
                            recoveryError instanceof Error ? recoveryError.message : 'unknown error',
                    });

                    return data({ success: false, requiresLogin: true, email }, { headers });
                }
            }

            if (error.status === 400 || error.status >= 500) {
                logger.warn('AuthorizePasswordlessEmail: SLAS rejected, falling back to standard login', {
                    email: redactEmailForLog(email),
                    status: error.status,
                });

                return data({ success: false, requiresLogin: true, email }, { headers });
            }

            if (error.status === 403 || error.status === 404) {
                logger.debug('AuthorizePasswordlessEmail: SLAS will not authorize, proceed as guest', {
                    email: redactEmailForLog(email),
                    status: error.status,
                });

                return data({ success: false, email }, { headers });
            }
        }

        logger.error('AuthorizePasswordlessEmail: failed', { error });

        return data(
            {
                success: false,
                error: createActionError({
                    code: ErrorCode.OPERATION_FAILED,
                    message: extractErrorMessage(error),
                }),
            },
            { status: 500, headers }
        );
    }
}
