export interface paths {
    "/send": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Generate and deliver an OTP to an email address or phone number. */
        post: operations["sendOtp"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/validate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Validate and consume an OTP. */
        post: operations["validateOtp"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/register-phone-customer": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Verify a phone OTP, create a phone-login customer profile, and issue a signed preference token. */
        post: operations["registerPhoneCustomer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/signup-preferences": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Save signup preferences using the time-limited signed token issued after phone registration. */
        post: operations["updateSignupPreferences"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** @enum {string} */
        OtpChannel: "email" | "phone";
        SendOtpRequest: {
            channel: components["schemas"]["OtpChannel"];
            recipient: string;
        };
        SendOtpResponse: {
            success: boolean;
            expiresInSeconds: number;
        };
        ValidateOtpRequest: {
            channel: components["schemas"]["OtpChannel"];
            recipient: string;
            code: string;
        };
        ValidateOtpResponse: {
            success: boolean;
            verified: boolean;
        };
        RegisterPhoneCustomerRequest: {
            phone: string;
            code: string;
            /** Format: email */
            email: string;
            firstName: string;
            lastName: string;
            /** @description Server-generated password used for the normal customer account and immediate storefront login. */
            password: string;
            /** @enum {boolean} */
            acceptedTerms: true;
        };
        RegisterPhoneCustomerResponse: {
            success: boolean;
            accountCreated: boolean;
            authenticated: boolean;
            preferenceToken: string;
        };
        UpdateSignupPreferencesRequest: {
            phone: string;
            preferenceToken: string;
            /** @enum {string} */
            userPreference?: "her" | "him";
            /** @description JSON-encoded array of selected signup category identifiers. */
            userPreferenceCategory?: string;
            /** @description Record an empty category selection when the popup is skipped. */
            skip?: boolean;
        };
        UpdateSignupPreferencesResponse: {
            success: boolean;
        };
    };
    responses: never;
    parameters: {
        siteId: string;
    };
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    sendOtp: {
        parameters: {
            query: {
                siteId: components["parameters"]["siteId"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SendOtpRequest"];
            };
        };
        responses: {
            /** @description OTP generated, stored, and delivered. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SendOtpResponse"];
                };
            };
        };
    };
    validateOtp: {
        parameters: {
            query: {
                siteId: components["parameters"]["siteId"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ValidateOtpRequest"];
            };
        };
        responses: {
            /** @description OTP validation result. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ValidateOtpResponse"];
                };
            };
        };
    };
    registerPhoneCustomer: {
        parameters: {
            query: {
                siteId: components["parameters"]["siteId"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RegisterPhoneCustomerRequest"];
            };
        };
        responses: {
            /** @description The customer profile was created; no storefront session was issued. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RegisterPhoneCustomerResponse"];
                };
            };
        };
    };
    updateSignupPreferences: {
        parameters: {
            query: {
                siteId: components["parameters"]["siteId"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateSignupPreferencesRequest"];
            };
        };
        responses: {
            /** @description Signup preferences were saved or an empty category selection was recorded. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UpdateSignupPreferencesResponse"];
                };
            };
        };
    };
}
