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
import type { ActionFunctionArgs } from 'react-router';
import { createActionError } from '@/lib/action-error-helpers.server';
import { ErrorCode } from '@/lib/error-codes';
import { extractErrorMessage } from '@/lib/auth/error-handler';
import { getLogger } from '@/lib/logger.server';

/**
 * Request a one-time code through the custom SCAPI endpoint without creating an auth session.
 * Request a one-time code through the custom SCAPI endpoint without creating an auth session.
 */
export async function action({ request, context }: ActionFunctionArgs) {
    const logger = getLogger(context);

    if (request.method !== 'POST') {
        return Response.json(
            {
                success: false,
                error: createActionError({ code: ErrorCode.METHOD_NOT_ALLOWED, message: 'Method not allowed' }),
            },
            { status: 405 }
        );
    }

    try {
        const formData = await request.formData();
        const email = (formData.get('email')?.toString() || formData.get('recipient')?.toString())?.trim();

        const submittedChannel = formData.get('channel')?.toString();
        const channel = submittedChannel === 'phone' ? 'phone' : 'email';
        const recipient = (formData.get('recipient')?.toString() || email)?.trim();

        if (!recipient) {
            return Response.json(
                {
                    success: false,
                    error: createActionError({ code: ErrorCode.OPERATION_FAILED, message: 'Unsupported OTP channel' }),
                },
                { status: 400 }
            );
        }


        if (!recipient) {
            return Response.json(
                {
                    success: false,
                    error: createActionError({ code: ErrorCode.REQUIRED_FIELD, message: 'Recipient is required' }),
                },
                { status: 400 }
            );
        }

        if (submittedChannel && submittedChannel !== 'email' && submittedChannel !== 'phone') {
            return Response.json(
                {
                    success: false,
                    error: createActionError({ code: ErrorCode.OPERATION_FAILED, message: 'Unsupported OTP channel' }),
                },
                { status: 400 }
            );
        }

        if (submittedChannel && submittedChannel !== 'email' && submittedChannel !== 'phone') {
            return Response.json(
                {
                    success: false,
                    error: createActionError({ code: ErrorCode.OPERATION_FAILED, message: 'Unsupported OTP channel' }),
                },
                { status: 400 }
            );
        }

        return Response.json({ success: true, recipient: email });


    } catch (error) {
        logger.error('OtpRequest: failed', { error });
        const errorMessage = extractErrorMessage(error);

        const status =
            typeof error === 'object' &&
                error !== null &&
                'status' in error &&
                typeof error.status === 'number' &&
                error.status >= 400 &&
                error.status <= 599
                ? error.status
                : 500;
        return Response.json(
            {
                success: false,
                error: createActionError({ code: ErrorCode.OPERATION_FAILED, message: errorMessage }),
            },
            { status }
         
        );
    }
}
