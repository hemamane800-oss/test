// // import { timingSafeEqual } from 'node:crypto';
// // import type { ActionFunctionArgs } from 'react-router';
// // import { getLogger } from '@/lib/logger.server';
// // import { storeSlasOtp  } from '@/middlewares/auth.server'; // adjust to where the auth file lives

// // const E164 = /^\+[1-9]\d{6,14}$/;

// // const pick = (obj: Record<string, unknown>, keys: string[]): string | undefined => {
// //     for (const key of keys) {
// //         const value = obj[key];
// //         if (typeof value === 'string' && value) return value;
// //     }
// //     return undefined;
// // };

// // const secretMatches = (provided: string | null, expected: string | undefined): boolean => {
// //     if (!provided || !expected) return false;
// //     const a = Buffer.from(provided);
// //     const b = Buffer.from(expected);
// //     return a.length === b.length && timingSafeEqual(a, b);
// // };

// // export async function action({ request, context }: ActionFunctionArgs) {
// //     const logger = getLogger(context);
// //     const url = new URL(request.url);

// //     if (!secretMatches(url.searchParams.get('secret'), process.env.OTP_CALLBACK_SECRET)) {
// //         return new Response(null, { status: 401 });
// //     }

// //     const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
// //     if (!payload) return new Response(null, { status: 400 });

// //     // Field names to be confirmed against the real SLAS payload (see the test at the top).
// //     logger.debug('Passwordless callback received', { keys: Object.keys(payload) }); // keys only, never values


// //     const otp = pick(payload, ['token']);
// //     const loginId = pick(payload, ['phone']);

// //     if (!otp || !loginId || !E164.test(loginId) || !/^\d{6,8}$/.test(otp)) {
// //         logger.warn('Passwordless callback payload not usable');
// //         return new Response(null, { status: 400 });
// //     }

// //     try {
// //         await storeSlasOtp(context, { loginId, otp });
// //         return Response.json({ success: true });
// //     } catch (error) {
// //         logger.error('Passwordless callback failed', { error });
// //         return new Response(null, { status: 502 });
// //     }
// // }


// import { timingSafeEqual } from 'node:crypto';
// import type { ActionFunctionArgs } from 'react-router';
// import { getLogger } from '@/lib/logger.server';
// import { storeSlasOtp  } from '@/middlewares/auth.server'; // adjust to where the auth file lives

// const E164 = /^\+[1-9]\d{6,14}$/;

// const pick = (obj: Record<string, unknown>, keys: string[]): string | undefined => {
//     for (const key of keys) {
//         const value = obj[key];
//         if (typeof value === 'string' && value) return value;
//     }
//     return undefined;
// };

// const secretMatches = (provided: string | null, expected: string | undefined): boolean => {
//     if (!provided || !expected) return false;
//     const a = Buffer.from(provided);
//     const b = Buffer.from(expected);
//     return a.length === b.length && timingSafeEqual(a, b);
// };

// export async function action({ request, context }: ActionFunctionArgs) {
//     const logger = getLogger(context);
//     const url = new URL(request.url);

//     if (!secretMatches(url.searchParams.get('secret'), process.env.OTP_CALLBACK_SECRET)) {
//         return new Response(null, { status: 401 });
//     }

//     const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
//     if (!payload) return new Response(null, { status: 400 });

//     // Field names to be confirmed against the real SLAS payload (see the test at the top).
//     logger.debug('Passwordless callback received', { keys: Object.keys(payload) }); // keys only, never values


//     const otp = pick(payload, ['token']);
//     const loginId = pick(payload, ['phone']);

//     if (!otp || !loginId || !E164.test(loginId) || !/^\d{6,8}$/.test(otp)) {
//         logger.warn('Passwordless callback payload not usable');
//         return new Response(null, { status: 400 });
//     }

//     try {
//         await storeSlasOtp(context, { loginId, otp });
//         return Response.json({ success: true });
//     } catch (error) {
//         logger.error('Passwordless callback failed', { error });
//         return new Response(null, { status: 502 });
//     }
// }


import { timingSafeEqual } from 'node:crypto';
import type { ActionFunctionArgs } from 'react-router';
import { getLogger } from '@/lib/logger.server';
import { storeSlasOtp, storeSlasEmailOtp } from '@/middlewares/auth.server';

const E164 = /^\+[1-9]\d{6,14}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const pick = (obj: Record<string, unknown>, keys: string[]): string | undefined => {
    for (const key of keys) {
        const value = obj[key];
        if (typeof value === 'string' && value) return value;
    }
    return undefined;
};

const secretMatches = (provided: string | null, expected: string | undefined): boolean => {
    if (!provided || !expected) return false;
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
};

export async function action({ request, context }: ActionFunctionArgs) {
    const logger = getLogger(context);
    const url = new URL(request.url);

    if (!secretMatches(url.searchParams.get('secret'), process.env.OTP_CALLBACK_SECRET)) {
        return new Response(null, { status: 401 });
    }

    const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!payload) return new Response(null, { status: 400 });

    logger.debug('Passwordless callback received', { keys: Object.keys(payload) });

    const otp = pick(payload, ['token']);
    if (!otp || !/^\d{6,8}$/.test(otp)) {
        logger.warn('Passwordless callback payload not usable');
        return new Response(null, { status: 400 });
    }

    // Decide email vs phone from the login ID first.
    const loginIdField = pick(payload, ['login_id']);
    const phoneField = pick(payload, ['phone']);
    const emailField = pick(payload, ['email_id']);

    let kind: 'email' | 'phone' | null = null;
    let loginId: string | undefined;

    if (loginIdField && EMAIL.test(loginIdField)) {
        kind = 'email';
        loginId = loginIdField;
    } else if (loginIdField && E164.test(loginIdField)) {
        kind = 'phone';
        loginId = loginIdField;
    } else if (phoneField && E164.test(phoneField)) {
        kind = 'phone';
        loginId = phoneField;
    } else if (emailField && EMAIL.test(emailField)) {
        kind = 'email';
        loginId = emailField;
    }

    if (!kind || !loginId) {
        logger.warn('Passwordless callback payload not usable');
        return new Response(null, { status: 400 });
    }

    try {
        if (kind === 'email') {
            await storeSlasEmailOtp(context, { loginId, otp });
        } else {
            await storeSlasOtp(context, { loginId, otp });
        }
        return Response.json({ success: true });
    } catch (error) {
        logger.error('Passwordless callback failed', { kind, error });
        return new Response(null, { status: 502 });
    }
}