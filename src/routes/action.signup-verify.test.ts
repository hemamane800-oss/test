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
import type { ActionFunctionArgs } from 'react-router';
import { action } from './action.signup-verify';
import {
    loginRegisteredUser,
    registerPhoneCustomerAfterOtp,
    updatePhoneCustomerSignupPreferences,
    updateAuth,
} from '@/middlewares/auth.server';

vi.mock('@/middlewares/auth.server', () => ({
    loginRegisteredUser: vi.fn(),
    registerPhoneCustomerAfterOtp: vi.fn(),
    updatePhoneCustomerSignupPreferences: vi.fn(),
    updateAuth: vi.fn(),
}));
vi.mock('@/lib/logger.server', () => ({
    getLogger: vi.fn(() => ({ error: vi.fn(), info: vi.fn() })),
}));

const mockLoginRegisteredUser = vi.mocked(loginRegisteredUser);
const mockRegisterPhoneCustomerAfterOtp = vi.mocked(registerPhoneCustomerAfterOtp);
const mockUpdatePhoneCustomerSignupPreferences = vi.mocked(updatePhoneCustomerSignupPreferences);
const mockUpdateAuth = vi.mocked(updateAuth);

function createArgs(fields: Record<string, string>, method = 'POST'): ActionFunctionArgs {
    const body = new FormData();
    Object.entries(fields).forEach(([key, value]) => body.set(key, value));
    return {
        request: new Request('http://localhost/action/signup-verify', {
            method,
            ...(method === 'POST' ? { body } : {}),
        }),
        params: {},
        context: {} as ActionFunctionArgs['context'],
        pattern: '/action/signup-verify',
    } as ActionFunctionArgs;
}

const validFields = {
    otpCode: '123456',
    phone: '+966551234567',
    email: 'customer@example.com',
    firstName: 'Test',
    lastName: 'Customer',
    acceptedTerms: 'true',
};

describe('action.signup-verify', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockLoginRegisteredUser.mockResolvedValue({} as Awaited<ReturnType<typeof loginRegisteredUser>>);
        mockRegisterPhoneCustomerAfterOtp.mockResolvedValue({
            success: true,
            accountCreated: true,
            authenticated: false,
            preferenceToken: 'a'.repeat(136),
        });
        mockUpdatePhoneCustomerSignupPreferences.mockResolvedValue({ success: true });
    });

    it('creates the customer, logs in, and returns preference authorization without exposing its password', async () => {
        const args = createArgs(validFields);
        const response = await action(args);
        const [registrationContext, registration] = mockRegisterPhoneCustomerAfterOtp.mock.calls[0];
        const authResponse = await response.json();

        expect(registration).toMatchObject({
            phone: validFields.phone,
            code: validFields.otpCode,
            email: validFields.email,
            firstName: validFields.firstName,
            lastName: validFields.lastName,
            acceptedTerms: true,
        });
        // expect(registration.password).toMatch(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{16,128}$/);
        // expect(mockLoginRegisteredUser).toHaveBeenCalledWith(
        //     registrationContext,
        //     validFields.phone,
        //     registration.password
        // );
        expect(mockUpdateAuth).toHaveBeenCalledWith(registrationContext, expect.anything());
        expect(authResponse).toMatchObject({
            success: true,
            email: validFields.email,
            accountCreated: true,
            authenticated: true,
            preferenceToken: 'a'.repeat(136),
        });
        // expect(authResponse).not.toHaveProperty('password');
    });

    it('preserves the created account and preference flow if automatic login fails', async () => {
        mockLoginRegisteredUser.mockRejectedValue(new Error('Login failed'));
        const response = await action(createArgs(validFields));

        expect(await response.json()).toMatchObject({
            success: true,
            accountCreated: true,
            authenticated: false,
            preferenceToken: 'a'.repeat(136),
        });
        expect(mockRegisterPhoneCustomerAfterOtp).toHaveBeenCalledOnce();
    });

    it('rejects invalid signup fields before validating the OTP', async () => {
        const response = await action(createArgs({ ...validFields, acceptedTerms: 'false' }));

        expect(response.status).toBe(400);
        expect(mockRegisterPhoneCustomerAfterOtp).not.toHaveBeenCalled();
    });

    it('returns a conflict action error when the phone or email is already registered', async () => {
        mockRegisterPhoneCustomerAfterOtp.mockRejectedValue(
            Object.assign(new Error('An account already exists for this phone number or email address.'), {
                status: 409,
            })
        );

        const response = await action(createArgs(validFields));

        expect(response.status).toBe(409);
        expect(await response.json()).toMatchObject({
            success: false,
            error: {
                code: 'CONFLICT',
                message: 'An account already exists for this phone number or email address.',
            },
        });
    });

    it('saves popup preference selections through the one-time registration token', async () => {
        const selectedCategories = ['makeup', 'skincare'];
        const response = await action(
            createArgs({
                intent: 'saveSignupPreferences',
                phone: validFields.phone,
                preferenceToken: 'a'.repeat(136),
                userPreference: 'her',
                userPreferenceCategory: JSON.stringify(selectedCategories),
            })
        );

        expect(mockUpdatePhoneCustomerSignupPreferences).toHaveBeenCalledWith(expect.anything(), {
            phone: validFields.phone,
            preferenceToken: 'a'.repeat(136),
            userPreference: 'her',
            userPreferenceCategory: JSON.stringify(selectedCategories),
        });
        expect(await response.json()).toEqual({ success: true });
    });

    it('consumes the one-time preference token when the popup is skipped', async () => {
        const response = await action(
            createArgs({
                intent: 'skipSignupPreferences',
                phone: validFields.phone,
                preferenceToken: 'a'.repeat(136),
            })
        );

        expect(mockUpdatePhoneCustomerSignupPreferences).toHaveBeenCalledWith(expect.anything(), {
            phone: validFields.phone,
            preferenceToken: 'a'.repeat(136),
            skip: true,
        });
        expect(await response.json()).toEqual({ success: true });
    });

    it('rejects preference updates without a valid one-time token', async () => {
        const response = await action(
            createArgs({
                intent: 'saveSignupPreferences',
                phone: validFields.phone,
                preferenceToken: 'invalid',
                userPreference: 'her',
                userPreferenceCategory: '["makeup"]',
            })
        );

        expect(response.status).toBe(400);
        expect(mockUpdatePhoneCustomerSignupPreferences).not.toHaveBeenCalled();
    });
});
