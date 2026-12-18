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
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { action, loader } from './_empty.signup';
import type { Route } from './+types/_empty.signup';
import { getAuth, requestOtp } from '@/middlewares/auth.server';
import { getConfig } from '@salesforce/storefront-next-runtime/config';
import { enforceTurnstile } from '@/lib/turnstile/enforce.server';
import {
    readPendingSignupPhoneCookie,
    serializePendingSignupPhoneCookie,
} from '@/lib/auth/remembered-email-cookie.server';

vi.mock('@/middlewares/auth.server', () => ({
    getAuth: vi.fn(),
    requestOtp: vi.fn(),
}));
vi.mock('@salesforce/storefront-next-runtime/config', () => ({
    getConfig: vi.fn(),
}));
vi.mock('@salesforce/storefront-next-runtime/i18n', () => ({
    getTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('@/lib/turnstile/enforce.server', () => ({
    enforceTurnstile: vi.fn().mockResolvedValue({ allowed: true, cookieValue: null }),
}));
vi.mock('@/lib/cookie-utils.server', () => ({
    getCookieNameWithSiteId: vi.fn(() => 'cc-tv_test-site'),
    createCookie: vi.fn(),
    getCookieConfig: vi.fn(),
}));
vi.mock('@/lib/auth/error-handler', () => ({
    extractErrorMessage: (error: Error) => error.message,
    getPasswordlessErrorMessageKey: () => 'errors:genericTryAgain',
}));
vi.mock('@/lib/logger.server', () => ({
    getLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));
vi.mock('@/lib/auth/remembered-email-cookie.server', () => ({
    readPendingSignupPhoneCookie: vi.fn(),
    serializePendingSignupPhoneCookie: vi.fn(),
}));

const mockGetAuth = vi.mocked(getAuth);
const mockRequestOtp = vi.mocked(requestOtp);
const mockGetConfig = vi.mocked(getConfig);
const mockEnforceTurnstile = vi.mocked(enforceTurnstile);
const mockReadPendingPhone = vi.mocked(readPendingSignupPhoneCookie);
const mockSerializePhone = vi.mocked(serializePendingSignupPhoneCookie);

const validFields = {
    firstName: 'Test',
    lastName: 'Customer',
    email: 'customer@example.com',
    phone: '+966551234567',
    acceptedTerms: 'true',
};

function createActionArgs(fields: Record<string, string>): Route.ActionArgs {
    const body = new FormData();
    Object.entries(fields).forEach(([key, value]) => body.set(key, value));
    return {
        request: new Request('http://localhost/signup?returnUrl=%2Faccount', { method: 'POST', body }),
        context: {} as Route.ActionArgs['context'],
        pattern: '/signup',
        params: { siteId: 'test-site', localeId: 'en-US' },
    } as Route.ActionArgs;
}

describe('passwordless signup route', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockEnforceTurnstile.mockResolvedValue({ allowed: true, cookieValue: null });
        mockGetAuth.mockReturnValue({ userType: 'guest' } as ReturnType<typeof getAuth>);
        mockGetConfig.mockReturnValue({
            auth: { otpLength: 6 },
            features: { passwordlessLogin: { slasEmailOtpEnabled: true } },
        } as ReturnType<typeof getConfig>);
        mockRequestOtp.mockResolvedValue(undefined);
        mockReadPendingPhone.mockResolvedValue(validFields.phone);
        mockSerializePhone.mockResolvedValue('pending-phone=test');
    });

    it('validates required fields before requesting the registration OTP', async () => {
        const response = await action(createActionArgs({ ...validFields, acceptedTerms: 'false' }));

        expect(response).toMatchObject({ error: 'signup:allFieldsRequired' });
        expect(mockRequestOtp).not.toHaveBeenCalled();
    });

    it('starts custom phone OTP registration even when SLAS email OTP is enabled', async () => {
        const args = createActionArgs({ ...validFields, turnstileToken: 'challenge-token' });
        const response = await action(args);

        expect(mockEnforceTurnstile).toHaveBeenCalledWith(
            expect.objectContaining({ request: args.request, turnstileToken: 'challenge-token', actionName: 'signup' })
        );
        expect(mockRequestOtp).toHaveBeenCalledWith(expect.anything(), {
            channel: 'phone',
            recipient: validFields.phone,
        });
        expect(response).toBeInstanceOf(Response);
        if (response instanceof Response) {
            expect(response.headers.get('Location')).toContain('otp=true');
            expect(response.headers.get('Location')).toContain('returnUrl=%2Faccount');
            expect(response.headers.get('Set-Cookie')).toContain('pending-phone=test');
        }
    });

    it('uses custom phone OTP when the SLAS email OTP flag is disabled', async () => {
        mockGetConfig.mockReturnValue({
            auth: { otpLength: 6 },
            features: { passwordlessLogin: { slasEmailOtpEnabled: false } },
        } as ReturnType<typeof getConfig>);

        const response = await action(createActionArgs(validFields));

        expect(mockRequestOtp).toHaveBeenCalledWith(expect.anything(), {
            channel: 'phone',
            recipient: validFields.phone,
        });
        expect(response).toBeInstanceOf(Response);
        if (response instanceof Response) {
            expect(response.headers.get('Location')).toContain('otp=true');
            expect(response.headers.get('Set-Cookie')).toContain('pending-phone=test');
        }
    });

    it('loads the pending phone from its HttpOnly cookie for OTP resends', async () => {
        const request = new Request('http://localhost/signup?otp=true&email=customer%40example.com');
        const response = await loader({
            request,
            params: { siteId: 'test-site', localeId: 'en-US' },
            context: {} as Route.LoaderArgs['context'],
            pattern: '/signup',
        } as Route.LoaderArgs);

        expect(mockReadPendingPhone).toHaveBeenCalledWith(request, expect.anything());
        expect(response).toMatchObject({ showOTPModal: true, phone: validFields.phone });
    });
});
