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
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { waitForStorybookReady } from '@storybook/test-utils';
import SignupForm from '../index';

const meta: Meta<typeof SignupForm> = {
    title: 'Authentication/Signup Form',
    component: SignupForm,
    tags: ['autodocs', 'interaction'],
    parameters: {
        layout: 'centered',
        docs: {
            description: {
                component: 'Collects signup details before requesting a passwordless verification code.',
            },
        },
    },
    argTypes: {
        error: {
            control: 'text',
            description: 'Server-side registration error rendered above the form.',
        },
    },
    decorators: [
        (Story) => (
            <div className="p-8 max-w-md">
                <Story />
            </div>
        ),
    ],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    play: async ({ canvasElement }) => {
        await waitForStorybookReady(canvasElement);
        const canvas = within(canvasElement);

        await expect(canvas.getByLabelText(/first name/i)).toBeInTheDocument();
        await expect(canvas.getByLabelText(/last name/i)).toBeInTheDocument();
        await expect(canvas.getByLabelText(/^email/i)).toBeInTheDocument();
        await expect(canvas.getByLabelText(/enter your mobile number/i)).toBeInTheDocument();
        await expect(canvas.queryByLabelText(/^password/i)).not.toBeInTheDocument();
        await expect(canvas.getByRole('button', { name: /send code/i })).toBeInTheDocument();
    },
};

export const WithError: Story = {
    args: {
        error: 'Email address is already registered. Please use a different email or try logging in.',
    },
    play: async ({ canvasElement }) => {
        await waitForStorybookReady(canvasElement);
        const canvas = within(canvasElement);

        await expect(canvas.getByText(/email address is already registered/i)).toBeInTheDocument();
    },
};

export const PasswordlessSignup: Story = {
    play: async ({ canvasElement }) => {
        await waitForStorybookReady(canvasElement);
        const canvas = within(canvasElement);
        const user = userEvent.setup();
        await user.type(canvas.getByLabelText(/first name/i), 'Jane');
        await user.type(canvas.getByLabelText(/last name/i), 'Doe');
        await user.type(canvas.getByLabelText(/^email/i), 'jane@example.com');
        await user.type(canvas.getByLabelText(/enter your mobile number/i), '551234567');
        await user.click(canvas.getByLabelText(/i agree to the/i));
        await expect(canvas.getByRole('button', { name: /send code/i })).toBeEnabled();
    },
};
