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

/**
 * Makhazen-Alenayah per-page UI overrides:
 * - Hides the cart recommendation carousels — the cart is a focused
 *   checkout-intent page with no below-the-fold cross-sell — which also skips
 *   the two Einstein recommendation fetches in the cart loader.
 * - Pares the cart line item (default variant) down to a minimal tile: hides the
 *   variation-attributes row, the strikethrough list price, the "Saved $X" promo
 *   badge, and the "Bonus Product" title badge, leaving image, title, current
 *   price, quantity, and the CTAs.
 * - Shows the category-page QuickFilters "Shop by {label}" header — the
 *   subcategory chips lead with a labelled, sparkles-iconed prompt.
 *
 * Also configures the bonus-product carousel tile: `subtitleVariationAttributeId`
 * selects which variation attribute supplies the tile subtitle (the value's
 * display name, e.g. "10 ml, 1 week supply"). Default `size`; merchants can point
 * it at a custom variation attribute (e.g. `volume`) authored in Business Manager.
 */
interface UIConfig {
    checkout: {
        /** When true, allow placing orders with $0 total without payment instruments or billing addresses. @default false */
        allowZeroTotalOrders: boolean;
    };
    pages: {
        cart: {
            showRecommendations: boolean;
            showLineItemVariantAttributes: boolean;
            showLineItemListPrice: boolean;
            showLineItemPromoBadge: boolean;
            showLineItemBonusBadge: boolean;
        };
        swatches: {
            /** Maximum number of distinct swatches that can be selected per order. @default 0 */
            maxDistinctSwatches: number;
            /** Maximum quantity allowed per individual swatch product. @default 1 */
            maxQtyPerSwatch: number;
        };
        category: {
            showCategoryLabel: boolean;
            pagination: {
                mode: 'load-more' | 'traditional';
                batchSize: number;
                mobileBatchSize: number;
                maxProducts: number;
            };
            /** Opt-in: keep the `cgid` refinement in the sidebar as a single-select radio group. @default undefined */
            sidebarCategoryRefinement?: {
                enabled: boolean;
            };
            /** When true, product tiles link to the master product PDP instead of the represented variant. @default false */
            tileLinksToMasterProduct?: boolean;
        };
        product: {
            showRatingAverage: boolean;
            /** Variation-attribute ids rendered as a grouped/tabbed swatch selector. @default undefined */
            groupedSwatchAxes?: string[];
            /** Variation-attribute ids whose image swatches render as larger option cards. @default undefined */
            imageCardAxes?: string[];
            /** When true, wrap each PDP swatch section in a collapsible with a selected-value summary. @default false */
            collapsibleSwatchSections?: boolean;
            /** PDP product-image gallery layout: 'stacked' (hero + thumbnails) or 'mosaic'. @default 'stacked' */
            galleryLayout?: 'stacked' | 'mosaic';
            /** PDP Add-to-Cart quantity UX. @default 'pre-select' */
            addToCartQuantityMode?: 'inline' | 'pre-select';
        };
    };
    bonusTile: {
        /** Variation-attribute id whose selected value name renders as the bonus tile subtitle. */
        subtitleVariationAttributeId: string;
    };
}

export const uiConfig: UIConfig = {
    checkout: {
        allowZeroTotalOrders: false,
    },
    pages: {
        cart: {
            showRecommendations: false,
            showLineItemVariantAttributes: false,
            showLineItemListPrice: false,
            showLineItemPromoBadge: false,
            showLineItemBonusBadge: false,
        },
        swatches: {
            maxDistinctSwatches: 0,
            maxQtyPerSwatch: 1,
        },
        category: {
            showCategoryLabel: true,
            pagination: {
                mode: 'load-more',
                batchSize: 24,
                mobileBatchSize: 12,
                maxProducts: 200,
            },
        },
        product: {
            showRatingAverage: false,
        },
    },
    bonusTile: {
        subtitleVariationAttributeId: 'size',
    },
};
