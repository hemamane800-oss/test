import type { ActionFunctionArgs } from 'react-router';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { ApiError } from '@/scapi';
import { getLogger } from '@/lib/logger.server';
import { authorizePasswordless, buildSignupCallbackUri, checkCustomerExists } from '@/middlewares/auth.server'; // adjust path
import { ErrorCode } from '@/lib/error-codes';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const fail = (message: string, status = 400) =>
    Response.json({ success: false, error: { message } }, { status });
const conflict = (message: string) =>
    Response.json({ success: false, error: { code: ErrorCode.CONFLICT, message } }, { status: 409 });
export async function action({ request, context }: ActionFunctionArgs) {
    const logger = getLogger(context);
    const form = await request.formData();

    // TODO: copy the Turnstile enforcement block from the existing authorize-passwordless-email action here.

    const firstName = String(form.get('firstName') ?? '').trim().slice(0, 30);
    const lastName = String(form.get('lastName') ?? '').trim().slice(0, 30);
    const email = String(form.get('email') ?? '').trim().toLowerCase();
    const parsed = parsePhoneNumberFromString(String(form.get('phone') ?? '').trim());

    if (!firstName || !lastName || !EMAIL_PATTERN.test(email)) return fail('Please check your details.');
    if (!parsed?.isPossible()) return fail('Enter a valid mobile number.');
    if (String(form.get('acceptedTerms')) !== 'true') return fail('Accept the terms to continue.');

    const phone = parsed.number; // E.164, identical value is used at verify time
    const { phoneExists, emailExists } = await checkCustomerExists(context, { phone, email });

    if (phoneExists || emailExists) {
        return Response.json(
            {
                success: false,
                error: { code: ErrorCode.CONFLICT, message: 'Account already exists.' },
                fieldErrors: {
                    ...(phoneExists && { phone: 'This mobile number is already registered. Please log in.' }),
                    ...(emailExists && { email: 'This email is already registered. Please log in or use a different email.' }),
                },
            },
            { status: 409 }
        );
    }
    try {
        await authorizePasswordless(context, {
            userid: phone,
            mode: 'callback',
            callbackUri: buildSignupCallbackUri(context),
            registerCustomer: true,
            firstName,
            lastName,
            email,
            phoneNumber: phone,
        });

        console.log('Phone signup authorize successful for', phone);
        return Response.json({ success: true });
    } catch (error) {
        logger.error('Phone signup authorize failed', {
            error: error instanceof Error
                ? {
                    name: error.name,
                    message: error.message,
                    stack: error.stack,
                }
                : String(error),
            status: error instanceof ApiError ? error.status : undefined,
            details: error instanceof ApiError ? error : undefined,
        });

        return fail('Could not send the verification code. Please try again.', 502);
    }
}