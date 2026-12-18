import type { ActionFunctionArgs } from 'react-router';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { createActionError } from '@/lib/action-error-helpers.server';
import { ErrorCode } from '@/lib/error-codes';
import { getLogger } from '@/lib/logger.server';
import { completePhoneSignup, OtpVerificationError, updateAuth } from '@/middlewares/auth.server';

const OTP_PATTERN = /^\d{6}$/; 

const json = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

const failure = (
    code: (typeof ErrorCode)[keyof typeof ErrorCode],
    message: string,
    status: number
) =>
    json({ success: false, error: createActionError({ code, message }) }, status);

const otpFailure = (error: OtpVerificationError) => {
    switch (error.reason) {
        case 'invalid':
            return failure(
                ErrorCode.OPERATION_FAILED,
                error.attemptsLeft !== undefined
                    ? `Wrong code. ${error.attemptsLeft} attempt(s) left.`
                    : 'Wrong code. Try again.',
                400
            );
        case 'locked':
            return failure(ErrorCode.OPERATION_FAILED, 'Too many attempts. Request a new code.', 429);
        default: // expired / not_found
            return failure(ErrorCode.OPERATION_FAILED, 'This code has expired. Request a new one.', 400);
    }
};

export async function action({ request, context }: ActionFunctionArgs) {
    const logger = getLogger(context);
    if (request.method !== 'POST') {
        return failure(ErrorCode.METHOD_NOT_ALLOWED, 'Method not allowed', 405);
    }

    const formData = await request.formData();
    const intent = formData.get('intent')?.toString();

    // Preferences: the old preferenceToken API is gone. Skip is a no-op; save comes back in the next step.
    if (intent === 'skipSignupPreferences') return json({ success: true });
    if (intent === 'saveSignupPreferences') {
        return failure(ErrorCode.OPERATION_FAILED, 'Saving preferences is not available yet.', 501);
    }

    const otpCode = formData.get('otpCode')?.toString().trim() ?? '';
    const phone = parsePhoneNumberFromString(formData.get('phone')?.toString().trim() ?? '')?.number ?? '';

    if (!OTP_PATTERN.test(otpCode) || !phone) {
        return failure(ErrorCode.REQUIRED_FIELD, 'Enter a valid phone and six-digit code.', 400);
    }

    try {
        const tokens = await completePhoneSignup(context, { phone, code: otpCode });
        updateAuth(context, tokens);
        logger.info('SignupVerify: customer registered and logged in via SLAS passwordless', { success: true, accountCreated: true, authenticated: true });
        return json({ success: true, accountCreated: true, authenticated: true });
    } catch (error) {
        if (error instanceof OtpVerificationError) {
            logger.warn('SignupVerify: OTP rejected', { reason: error.reason });
            return otpFailure(error);
        }
        const status =
            typeof error === 'object' &&
            error !== null &&
            'status' in error &&
            typeof error.status === 'number' &&
            error.status >= 400 &&
            error.status <= 599
                ? error.status
                : 500;
        logger.error('SignupVerify: failed', {
            errorName: error instanceof Error ? error.name : 'UnknownError',
            status,
        });
        return json(
            { success: false, error: createActionError({ error, code: ErrorCode.OPERATION_FAILED }) },
            status
        );
    }
}