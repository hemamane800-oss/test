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
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SignupForm } from './form';

vi.mock('@/components/security/turnstile-widget', () => ({
    TurnstileWidget: ({ onSuccess }: { onSuccess: (token: string) => void }) => (
        <button type="button" onClick={() => onSuccess('turnstile-token')}>
            Complete verification
        </button>
    ),
}));

describe('SignupForm', () => {
    it('collects passwordless signup details before requesting an OTP', () => {
        const onSignupSubmit = vi.fn();
        render(<SignupForm onSignupSubmit={onSignupSubmit} />);

        fireEvent.change(screen.getByLabelText(/enter your mobile number/i), { target: { value: '551234567' } });
        fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'Jane' } });
        fireEvent.change(screen.getByLabelText(/last name/i), { target: { value: 'Doe' } });
        fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'jane@example.com' } });
        fireEvent.click(screen.getByLabelText(/i agree to the/i));

        fireEvent.click(screen.getByRole('button', { name: /send code/i }));

        expect(onSignupSubmit).toHaveBeenCalledWith({
            firstName: 'Jane',
            lastName: 'Doe',
            email: 'jane@example.com',
            phone: '+966551234567',
            acceptedTerms: true,
        });
    });

    it('keeps submission disabled until the required details and terms are valid', () => {
        render(<SignupForm />);

        const submit = screen.getByRole('button', { name: /send code/i });
        expect(submit).toBeDisabled();

        fireEvent.change(screen.getByLabelText(/enter your mobile number/i), { target: { value: '551234567' } });
        fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'Jane' } });
        fireEvent.change(screen.getByLabelText(/last name/i), { target: { value: 'Doe' } });
        fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'jane@example.com' } });
        expect(submit).toBeDisabled();
        fireEvent.click(screen.getByLabelText(/i agree to the/i));
        expect(submit).toBeEnabled();
    });

    it('displays server errors and does not submit while sending', () => {
        render(<SignupForm error="OTP service is unavailable" isSubmitting />);

        expect(screen.getByRole('alert')).toHaveTextContent('OTP service is unavailable');
        expect(screen.getByRole('button', { name: /sending code/i })).toBeDisabled();
    });

    it('passes the Turnstile token with signup details when enabled', () => {
        const onSignupSubmit = vi.fn();
        render(<SignupForm onSignupSubmit={onSignupSubmit} turnstileEnabled turnstileSiteKey="test-site-key" />);

        fireEvent.change(screen.getByLabelText(/enter your mobile number/i), { target: { value: '551234567' } });
        fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'Jane' } });
        fireEvent.change(screen.getByLabelText(/last name/i), { target: { value: 'Doe' } });
        fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'jane@example.com' } });
        fireEvent.click(screen.getByLabelText(/i agree to the/i));
        fireEvent.click(screen.getByRole('button', { name: /complete verification/i }));

        const submit = screen.getByRole('button', { name: /send code/i });
        expect(submit).toBeEnabled();
        fireEvent.click(submit);

        expect(onSignupSubmit).toHaveBeenCalledWith(
            expect.objectContaining({ email: 'jane@example.com', turnstileToken: 'turnstile-token' })
        );
    });
});
