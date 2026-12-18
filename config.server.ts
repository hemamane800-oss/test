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

import { defineConfig } from '@salesforce/storefront-next-runtime/config';
import baseConfig, { protectedConfigPaths } from './config.server.base';

export default defineConfig(
    {
        ...baseConfig,
        app: {
            ...baseConfig?.app,
            auth: {
                ...baseConfig?.app?.auth,
                otpLength: 6,
            },

            features: {
                ...baseConfig?.app?.features,
                otpRequest: {
                    ...baseConfig?.app?.features?.otpRequest,
                    mode: 'email',
                },
            },
            commerce: {
                ...baseConfig?.app?.commerce,
                 api: {
                    ...baseConfig?.app?.commerce?.api,
                    privateKeyEnabled: true,
                },
                sitesFromDal: false,
               
                sites: [
                    {
                        id: 'Makhazen_SA',
                        defaultLocale: 'en-SA',
                        defaultCurrency: 'SAR',
                        supportedLocales: [
                            { id: 'default', preferredCurrency: 'SAR' },
                            { id: 'en-GB', preferredCurrency: 'SAR' },
                            { id: 'ar-SA', preferredCurrency: 'SAR' },
                            { id: 'en-SA', preferredCurrency: 'SAR' },
                        ],
                        supportedCurrencies: ['SAR'],
                    },
                ],
            },
            defaultSiteId: 'Makhazen_SA',

            siteAliasMap: {
                Makhazen_SA: 'global',
            },

            localeAliasMap: {
                'en-SA': 'en-sa',
                'ar-SA': 'ar-sa',
            },

            i18n: {
                ...baseConfig?.app?.i18n,
                supportedLngs: ['en-SA', 'ar-SA'],
                fallbackLng: 'en-SA',
            },
        },
    },
    { protectedPaths: protectedConfigPaths }
);
