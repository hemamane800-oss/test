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
import {
    type ComponentType,
    type ReactElement,
    type FormEvent,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { Form as RouterForm, useLocation } from 'react-router';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useConfig } from '@salesforce/storefront-next-runtime/config';
import { buildUrl } from '@salesforce/storefront-next-runtime/site-context';
import { useTranslation } from 'react-i18next';
import { useCurrentSiteAndLocaleRef } from '@/hooks/use-current-site-and-locale-ref';
import { Link } from '@/components/link';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { GoogleIcon } from '@/components/icons';
import { getCommonPhoneCountryCodes } from '@/lib/address/country-codes';
import { routes } from '@/route-paths';
import { useMediaQuery } from '@/hooks/use-media-query';
import {
    formatPhoneInput,
    isValidPhone,
    stripNonDigits,
} from '@/lib/address/phone-utils';

export type AuthErrorType = 'not_found' | 'generic' | 'session_expired' | 'email_linked';



const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const YELLOW = '#FFCF06';
const GRAY_BG = '#F3F4F6';
const GRAY_TEXT = '#6B7280';


const sanitizePhone = (value: string) =>
    value
        .replace(/[٠-٩]/g, (digit) => String(AR_DIGITS.indexOf(digit)))
        .replace(/\D/g, '');

const formatPhone = (d: string) => [d.slice(0, 2), d.slice(2, 5), d.slice(5, 9)].filter(Boolean).join(' ');

function Dots({ label }: { label: string }) {
    return (
        <span className="inline-flex items-center gap-1" role="status" aria-label={label}>
            {[0, 1, 2].map((i) => (
                <span
                    key={i}
                    className="size-1.5 animate-bounce rounded-full bg-black"
                    style={{ animationDelay: `${i * 150}ms` }}
                />
            ))}
        </span>
    );
}

/* ------------------------------------------------------------------ */
/* Country list (shared by mobile sheet + desktop dropdown)           */
/* ------------------------------------------------------------------ */

type Country = ReturnType<typeof getCommonPhoneCountryCodes>[number];

function CountryList({
    selected,
    onSelect,
    listClassName,
    size = 'sm',
}: {
    selected: string;
    onSelect: (dialingCode: string) => void;
    listClassName?: string;
    size?: 'sm' | 'lg';
}) {
    const { t } = useTranslation('login');
    const [query, setQuery] = useState('');
    const all = useMemo(() => getCommonPhoneCountryCodes(), []);
    const current = all.find((c) => c.dialingCode === selected);

    const q = query.trim().toLowerCase();
    const filtered = all.filter(
        (c) =>
            !q || c.countryName.toLowerCase().includes(q) || c.dialingCode.replace('+', '').includes(q.replace('+', ''))
    );
    const others = filtered.filter((c) => c !== current);
    const lg = size === 'lg';

    const renderRow = (c: Country, checked: boolean) => (
        <button
            key={c.countryName}
            type="button"
            role="option"
            aria-selected={checked}
            onClick={() => onSelect(c.dialingCode)}
            className={`flex w-full items-center justify-between border-b border-gray-200 text-start ${lg ? 'py-[18px] text-base' : 'py-3 text-sm'
                }`}>
            <span>{c.countryName}</span>
            <span className="flex items-center text-muted-foreground">
                {c.dialingCode}
                {checked && (
                    <Check className={`ms-3 text-foreground ${lg ? 'size-5' : 'size-4'}`} strokeWidth={2.5} />
                )}
            </span>
        </button>
    );

    return (
        <>
            <div className={`relative ${lg ? 'mb-3' : 'mb-2'}`}>
                <Search
                    className={`absolute top-1/2 -translate-y-1/2 text-muted-foreground ${lg ? 'start-4 size-5' : 'start-3 size-4'
                        }`}
                />
                <Input
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('countrySearchPlaceholder', { defaultValue: 'Search country or code' })}
                    className={`rounded-full border-0 bg-[#F5F5F5] !shadow-none focus-visible:ring-0 ${lg ? 'h-[52px] ps-12 text-base' : 'h-10 ps-9 text-sm'
                        }`}
                />
            </div>

            {/* data-vaul-no-drag: lets the list scroll inside the Drawer without dragging it */}
            <div role="listbox" data-vaul-no-drag className={`min-h-0 overflow-y-auto ${listClassName ?? ''}`}>
                {current && !q && renderRow(current, true)}
                {others.length > 0 && (
                    <p
                        className={`uppercase tracking-[0.08em] text-muted-foreground ${lg ? 'pb-1 pt-5 text-xs' : 'pb-1 pt-3 text-[10px]'
                            }`}>
                        {t('allCountries', { defaultValue: 'All countries' })}
                    </p>
                )}
                {others.map((c) => renderRow(c, false))}
                {q && current && filtered.includes(current) && renderRow(current, true)}
                {filtered.length === 0 && (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                        {t('noResults', { defaultValue: 'No results' })}
                    </p>
                )}
            </div>
        </>
    );
}

/* ------------------------------------------------------------------ */
/* StandardLoginForm                                                  */
/* ------------------------------------------------------------------ */

interface StandardLoginFormProps {
    /** Server error from the login action (rendered as the generic error banner). */
    error?: string;
    isPasswordlessEnabled?: boolean;
    returnUrl?: string | null;
    action?: string | null;
    actionParams?: string | null;
    /** Renders the "Continue as guest" link. */
    onCheckoutAsGuest?: () => void;
    initialEmail?: string;
    /**
     * Form component to render. Defaults to react-router's `Form` (route-level navigation
     * submit). Pass `fetcher.Form` from the LoginModal so submit state is observable via
     * the parent's fetcher (used to close the modal on success).
     */
    Form?: ComponentType<React.ComponentProps<typeof RouterForm>>;
    /**
     * When true, submits `skipDocumentRedirect` so the login action uses a client-side
     * `redirect` instead of `redirectDocument`. Required inside the LoginModal (see original docs).
     */
    skipDocumentRedirect?: boolean;
    onModeChange?: (mode: 'password' | 'passwordless') => void;
    onSignUpClick?: () => void;

    /* ---- phone-login additions (from AuthForm) ---- */
    /** If provided, the form does NOT submit natively; this is called with "+966551234567". */
    onSendCode?: (phone: string) => void;
    onPhoneChange?: () => void;
    onGoogle?: () => void;
    onApple?: () => void;
    loading?: boolean;
    errorType?: AuthErrorType;
    /** fires only on mobile (sheet mode) so the parent can hide its logo/close header */
    onCountryPickerChange?: (open: boolean) => void;
}

export default function StandardLoginForm({
    error,
    returnUrl,
    action,
    actionParams,
    onCheckoutAsGuest,
    Form = RouterForm,
    skipDocumentRedirect = false,
    onSignUpClick,
    onSendCode,
    onPhoneChange,
    onGoogle,
    onApple,
    loading = false,
    errorType,
    onCountryPickerChange,
}: StandardLoginFormProps): ReactElement {
    /* ---------- ALL HOOKS HERE, above any early return ---------- */
    const formRef = useRef<HTMLFormElement>(null);
    const anchorRef = useRef<HTMLDivElement>(null);
    const location = useLocation();
    const { t } = useTranslation('login');
    const config = useConfig();
    const { siteRef, localeRef } = useCurrentSiteAndLocaleRef();
    const isMobile = useMediaQuery('(max-width: 767px)');

    const [phone, setPhone] = useState('');
    const [code, setCode] = useState('+966');
    const [touched, setTouched] = useState(false);
    const [offline, setOffline] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [portalEl, setPortalEl] = useState<HTMLElement | null>(null);


    const loginActionPath = buildUrl({
        to: '/login',
        urlConfig: config.url,
        params: { siteId: siteRef, localeId: localeRef },
    });


    useEffect(() => {
        setPortalEl(anchorRef.current?.closest<HTMLElement>('[role="dialog"]') ?? null);
    }, [pickerOpen]);


    useEffect(() => {
        const on = () => setOffline(false);
        window.addEventListener('online', on);
        return () => window.removeEventListener('online', on);
    }, []);


    const isComplete = isValidPhone(phone, code);
    const fullPhone = `${code}${phone}`;

    const setPicker = (open: boolean) => {
        setPickerOpen(open);
        onCountryPickerChange?.(open && isMobile);
    };

    const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        if (loading) return;

        setTouched(true);

        if (!isComplete) return;

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setOffline(true);
            return;
        }

        setOffline(false);
        onSendCode?.(fullPhone);
    };



    const showIncomplete = touched && !isComplete && !loading;
    const showNotFound = errorType === 'not_found' && !offline && !loading;
    const showEmailLinked = errorType === 'email_linked' && !offline && !loading;
    const isGeneric = (errorType === 'generic' || Boolean(error)) && !offline && !showEmailLinked;
    const showSessionExpired = errorType === 'session_expired' && !offline;

    const banner = offline
        ? { text: t('noInternet', { defaultValue: 'No internet connection' }), tone: 'error' as const }
        : showEmailLinked
            ? {
                text: t('emailLinkedToAnother', {
                    defaultValue: 'This email is linked to another account. Log in with your mobile number.',
                }),
                tone: 'error' as const,
            }
            : isGeneric
                ? {
                    text: error || t('somethingWentWrong', { defaultValue: 'Something went wrong. Try again.' }),
                    tone: 'error' as const,
                }
                : showSessionExpired
                    ? {
                        text: t('sessionExpired', { defaultValue: 'Session expired. Please log in again.' }),
                        tone: 'info' as const,
                    }
                    : null;

    const buttonLabel =
        offline || isGeneric || showEmailLinked
            ? t('tryAgain', { defaultValue: 'Try again' })
            : t('sendCode', { defaultValue: 'Send code' });

    const hideAlternatives = loading || offline || isGeneric || showEmailLinked;
    const hasFieldError = showIncomplete || showNotFound;


    if (pickerOpen && isMobile) {
        return (
            <div className="flex h-[70dvh] flex-col bg-white">
                <div className="flex items-center justify-between pb-3">
                    <h3 className="text-base font-semibold">
                        {t('chooseCountryCode', { defaultValue: 'Choose country code' })}
                    </h3>
                    <button
                        type="button"
                        onClick={() => setPicker(false)}
                        aria-label={t('close', { defaultValue: 'Close' })}
                        className="flex size-8 items-center justify-center rounded-full hover:bg-gray-100">
                        <X className="size-5" />
                    </button>
                </div>
                <CountryList
                    selected={code}
                    onSelect={(c) => {
                        setCode(c);
                        setPicker(false);
                    }}
                    listClassName="flex-1"
                />
            </div>
        );
    }

    return (
        <div>
            <Form
                method="post"
                action={loginActionPath}
                className="space-y-5"
                ref={formRef}
                onSubmit={handleSubmit}
                noValidate>
                {banner && (
                    <p
                        role="alert"
                        className={`rounded px-3 py-2 text-xs ${banner.tone === 'error' ? 'bg-red-50 text-destructive' : 'bg-blue-50 text-blue-700'
                            }`}>
                        {banner.text}
                    </p>
                )}

                <div className="space-y-2">
                    <Label htmlFor="mobile" className="text-xs font-normal text-muted-foreground">
                        {t('mobileLabel', { defaultValue: 'Enter your mobile number' })}{' '}
                        <span className="text-destructive">*</span>
                    </Label>


                    <PopoverPrimitive.Root
                        open={pickerOpen && !isMobile}
                        onOpenChange={(o) => {
                            if (!o) setPicker(false);
                        }}>
                        <PopoverPrimitive.Anchor asChild>
                            <div
                                ref={anchorRef}
                                dir="ltr"
                                className={`flex items-center border-b focus-within:border-foreground ${hasFieldError ? 'border-destructive' : 'border-input'
                                    }`}>
                                <button
                                    type="button"
                                    aria-label={t('countryCode', { defaultValue: 'Country code' })}
                                    aria-haspopup="listbox"
                                    aria-expanded={pickerOpen}
                                    onClick={() => setPicker(!pickerOpen)}
                                    className="flex h-10 shrink-0 items-center gap-1.5 text-base font-medium">
                                    <span>{code}</span>
                                    <ChevronDown
                                        strokeWidth={2.5}
                                        className={`size-4 transition-transform ${pickerOpen ? 'rotate-180' : ''}`}
                                    />
                                </button>

                                <span aria-hidden className="mx-3 h-5 w-px shrink-0 bg-gray-300" />

                                {/* display input (formatted) – not submitted */}
                                <Input
                                    id="mobile"
                                    type="tel"
                                    inputMode="numeric"
                                    autoComplete="tel-national"
                                    placeholder="5X XXX XXXX"
                                    value={formatPhoneInput(phone, code)}
                                   
                                    onBeforeInput={(e) => {
                                        const data = (e.nativeEvent as InputEvent).data;
                                        if (data && /[^\d٠-٩]/.test(data)) e.preventDefault();
                                    }}
                                    onChange={(e) => {
                                        setPhone(sanitizePhone(e.target.value));
                                        setOffline(false);
                                        onPhoneChange?.();
                                    }}
                                    onBlur={() => phone && setTouched(true)}
                                    className="h-10 min-w-0 flex-1 rounded-none border-0 px-0 text-base font-medium !shadow-none focus-visible:ring-0"
                                />
                            </div>

                        </PopoverPrimitive.Anchor>

                        <PopoverPrimitive.Portal container={portalEl ?? undefined}>
                            <PopoverPrimitive.Content
                                align="start"
                                side="bottom"
                                sideOffset={0}

                                onOpenAutoFocus={(e) => e.preventDefault()}

                                onInteractOutside={(e) => {
                                    if (anchorRef.current?.contains(e.target as Node)) e.preventDefault();
                                }}
                                className="outline-none"
                                style={{
                                    width: 'var(--radix-popover-trigger-width)',
                                    zIndex: 100,
                                    backgroundColor: '#fff',
                                    borderRadius: '0 0 12px 12px',
                                    boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                                    padding: '16px 18px 8px',
                                    pointerEvents: 'auto',
                                    fontFamily: 'inherit',
                                }}>
                                <CountryList
                                    size="lg"
                                    selected={code}
                                    onSelect={(c) => {
                                        setCode(c);
                                        setPicker(false);
                                    }}
                                    listClassName="max-h-[300px]"
                                />
                            </PopoverPrimitive.Content>
                        </PopoverPrimitive.Portal>
                    </PopoverPrimitive.Root>

                    {showIncomplete && (
                        <p role="alert" className="text-xs text-destructive">
                            {t('incompleteNumber', { defaultValue: 'Please enter the complete number.' })}
                        </p>
                    )}

                    {showNotFound && (
                        <p role="alert" className="text-xs text-destructive">
                            {t('noAccountFound', { defaultValue: 'No account found.' })}{' '}
                            <Link
                                to={routes.signup}
                                onClick={(e) => {
                                    if (!onSignUpClick) return;
                                    e.preventDefault();
                                    onSignUpClick();
                                }}
                                className="underline">
                                {t('createAccount', { defaultValue: 'Create an account' })}
                            </Link>
                        </p>
                    )}
                </div>

                {/* what the login action actually receives */}
                <input type="hidden" name="phone" value={fullPhone} />
                <input type="hidden" name="loginMode" value="phone" />
                {skipDocumentRedirect ? <input type="hidden" name="skipDocumentRedirect" value="true" /> : null}
                {returnUrl ? <input type="hidden" name="returnUrl" value={returnUrl} /> : null}
                {action ? <input type="hidden" name="action" value={action} /> : null}
                {actionParams ? <input type="hidden" name="actionParams" value={actionParams} /> : null}

                <button
                    type="submit"
                    aria-disabled={!isComplete || loading}
                    style={{
                        backgroundColor: isComplete ? YELLOW : GRAY_BG,
                        color: isComplete ? '#000' : GRAY_TEXT,
                    }}
                    className={`flex h-11 w-full items-center justify-center rounded-lg text-sm font-medium transition ${isComplete ? 'hover:brightness-95 active:brightness-90' : 'cursor-not-allowed'
                        }`}>
                    {loading ? <Dots label={t('sending', { defaultValue: 'Sending' })} /> : buttonLabel}
                </button>
            </Form>

            <div
                className={`transition-opacity duration-150 ${hideAlternatives ? 'pointer-events-none opacity-0' : 'opacity-100'
                    }`}
                aria-hidden={hideAlternatives}
            >

                {!hideAlternatives && (
                    <div className="transition-opacity duration-150">
                        <p className="mt-6 text-center text-xs text-muted-foreground">
                            {t('continueWith', { defaultValue: 'Continue with' })}
                        </p>

                        <div className="mt-3 flex justify-center gap-3">
                            {onGoogle && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    aria-label={t('continueWithGoogle', { defaultValue: 'Continue with Google' })}
                                    onClick={onGoogle}
                                    className="h-10 w-20 border border-gray-200 bg-white hover:bg-gray-100"
                                    style={{ borderRadius: '5px' }}>
                                    <GoogleIcon className="size-5" />
                                </Button>
                            )}
                            {onApple && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    aria-label={t('continueWithApple', { defaultValue: 'Continue with Apple' })}
                                    onClick={onApple}
                                    className="h-10 w-20 border border-gray-200 bg-white hover:bg-gray-100"
                                    style={{ borderRadius: '5px' }}>
                                    {/* Apple SVG */}
                                    <svg aria-hidden="true" className="size-4 shrink-0" fill="currentColor" height="24" viewBox="0 0 24 24" width="24" xmlns="http://www.w3.org/2000/svg">
                                        <title>Apple</title>
                                        <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
                                    </svg>
                                </Button>
                            )}
                        </div>
                    </div>
                )}

                {onCheckoutAsGuest ? (
                    <button
                        type="button"
                        onClick={onCheckoutAsGuest}
                        className="mx-auto mt-4 block text-xs text-muted-foreground hover:text-foreground">
                        {t('checkoutAsGuest', { defaultValue: 'Continue as guest' })}
                    </button>
                ) : null}

                <p className="mt-6 text-center text-sm">
                    {t('noAccountQuestion', { defaultValue: 'New to Makhazeen Alenayah?' })}{' '}
                    <Link
                        to={routes.signup}
                        onClick={(e) => {
                            if (!onSignUpClick) return;
                            e.preventDefault();
                            onSignUpClick();
                        }}
                        className="font-medium text-pink-600 hover:underline">
                        {t('createAccount', { defaultValue: 'Create an account' })}
                    </Link>
                </p>
            </div>

            <p className="mt-4 w-full min-w-0 break-words text-xs leading-relaxed text-muted-foreground">
                {t('termsPrefix', { defaultValue: 'By continuing, you agree to the' })}{' '}
                <a href="/terms" className="text-blue-700 hover:underline">
                    {t('terms', { defaultValue: 'Terms and Conditions' })}
                </a>{' '}
                {t('termsAnd', { defaultValue: 'and the' })}{' '}
                <a href="/privacy" className="text-blue-700 hover:underline">
                    {t('privacy', { defaultValue: 'Privacy Policy' })}
                </a>
                .
            </p>
        </div>
    );
}