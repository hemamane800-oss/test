import * as React from 'react';

import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { getCommonPhoneCountryCodes } from '@/lib/address/country-codes';

import { Check, ChevronDown, Search } from 'lucide-react';
import { type SignupFormProps } from './types';
import { TurnstileWidget } from '@/components/security/turnstile-widget';
import { AsYouType, parsePhoneNumberFromString } from 'libphonenumber-js';

import * as PopoverPrimitive from '@radix-ui/react-popover';
import { useTranslation } from 'react-i18next';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function FieldError({ children }: { children: React.ReactNode }) {
    return (
        <p role="alert" className="text-[10px] leading-tight text-destructive">
            {children}
        </p>
    );
}



const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const MAX_E164_DIGITS = 15;

const toLatinDigits = (value: string) =>
    value.replace(/[٠-٩]/g, (digit) => String(AR_DIGITS.indexOf(digit))).replace(/\D/g, '');

// E.164 allows 15 digits in total, including the country code.
const sanitizePhone = (value: string, dialingCode: string) =>
    toLatinDigits(value).slice(0, MAX_E164_DIGITS - (dialingCode.length - 1));

const formatPhone = (digits: string, dialingCode: string) => {
    if (!digits) return '';
    const formatted = new AsYouType().input(`${dialingCode}${digits}`);
    return formatted.startsWith(dialingCode) ? formatted.slice(dialingCode.length).trim() : digits;
};

export function SignupForm({
    Form,
    error,
    onLoginClick,
    onSignupSubmit,
    isSubmitting = false,
    turnstileEnabled = false,
    turnstileSiteKey,
    turnstileMode, fieldErrors
}: SignupFormProps) {
    const [code, setCode] = React.useState('+966');
    const [phone, setPhone] = React.useState('');
    const [firstName, setFirstName] = React.useState('');
    const [lastName, setLastName] = React.useState('');
    const [email, setEmail] = React.useState('');
    const [acceptedTerms, setAcceptedTerms] = React.useState(false);
    const [turnstileToken, setTurnstileToken] = React.useState<string | null>(null);
    const turnstileResetRef = React.useRef<(() => void) | null>(null);

    const [touched, setTouched] = React.useState<Record<string, boolean>>({});

    const [pickerOpen, setPickerOpen] = React.useState(false);
    const [countrySearch, setCountrySearch] = React.useState('');
    const { t } = useTranslation();

    const countries = React.useMemo(() => getCommonPhoneCountryCodes(), []);

    const filteredCountries = countries.filter((country) => {
        const query = countrySearch.trim().toLowerCase();

        return !query || country.countryName.toLowerCase().includes(query) || country.dialingCode.includes(query);
    });
    const digits = sanitizePhone(phone, code);
    const nationalNumber = digits.replace(/^0+/, ''); // 0512345678 -> 512345678
    const parsedPhone = nationalNumber ? parsePhoneNumberFromString(`${code}${nationalNumber}`) : undefined;
    const isPhoneValid =
        (code === '+966' && /^\d{9}$/.test(nationalNumber)) ||
        (code === '+91' && /^\d{10}$/.test(nationalNumber)) ||
        (code !== '+966' &&
            code !== '+91' &&
            Boolean(parsedPhone?.isValid()));
    const fullPhone = parsedPhone?.number ?? `${code}${nationalNumber}`; // canonical E.164, the same value goes to SLAS and the custom object


    const anchorRef = React.useRef<HTMLDivElement>(null);
    const [portalEl, setPortalEl] = React.useState<HTMLElement | null>(null);

    React.useEffect(() => {
        setPortalEl(anchorRef.current?.closest<HTMLElement>('[role="dialog"]') ?? null);
    }, [pickerOpen]);

    const isEmailValid = emailPattern.test(email.trim());

    const isFormValid =
        isPhoneValid && firstName.trim().length > 0 && lastName.trim().length > 0 && isEmailValid && acceptedTerms;
    const phoneError =
        !isPhoneValid && (touched.phone || touched.submit) ? 'Please enter the complete number.' : undefined;

    const firstNameError = !firstName.trim() && touched.firstName ? 'Enter your first name.' : undefined;

    const lastNameError = !lastName.trim() && touched.lastName ? 'Enter your last name.' : undefined;

    const emailError =
        fieldErrors?.email ||
        (!isEmailValid && touched.email ? 'Enter a valid email address.' : undefined);

    const termsError = touched.terms && !acceptedTerms;

    const setFieldTouched = (field: string) => {
        setTouched((current) => ({
            ...current,
            [field]: true,
        }));
    };

    const fieldClass = (invalid: boolean) =>
        `h-8 rounded-none border-0 border-b bg-transparent px-0 text-xs shadow-none placeholder:text-muted-foreground/60 focus-visible:ring-0 ${invalid ? 'border-destructive focus-visible:border-destructive' : 'border-input'
        }`;

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        setTouched({
            phone: true,
            firstName: true,
            lastName: true,
            email: true,
            terms: true,
            submit: true,
        });

        if (!isFormValid) return;
        if (isSubmitting) return;

        onSignupSubmit?.({
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            email: email.trim().toLowerCase(),
            phone: fullPhone,
            acceptedTerms,
            ...(turnstileToken ? { turnstileToken } : {}),
        });
        if (turnstileToken) {
            setTurnstileToken(null);
            turnstileResetRef.current?.();
        }
    };

    const FormComponent = Form ?? 'form';

    return (
        <div className="w-full max-w-full">
            <FormComponent method="post" noValidate onSubmit={handleSubmit} className="space-y-4">
                {/* Mobile number */}

                <div className="space-y-1">
                    <Label htmlFor="signup-mobile" className="text-[10px] font-normal text-muted-foreground">
                        Enter your mobile number <span className="text-destructive">*</span>
                    </Label>

                    <PopoverPrimitive.Root open={pickerOpen} onOpenChange={setPickerOpen}>
                        <PopoverPrimitive.Anchor >
                            <div
                                ref={anchorRef}
                                dir="ltr"
                                className={`flex items-center border-b focus-within:border-foreground ${phoneError ? 'border-destructive' : 'border-input'
                                    }`}>
                                <button
                                    type="button"
                                    aria-label={t('customSignup:countryCode')}
                                    aria-haspopup="listbox"
                                    aria-expanded={pickerOpen}
                                    onClick={() => setPickerOpen((current) => !current)}
                                    className="flex h-10 shrink-0 items-center gap-1.5 text-base font-medium">
                                    <span>{code}</span>

                                    <ChevronDown
                                        strokeWidth={2.5}
                                        className={`size-4 transition-transform ${pickerOpen ? 'rotate-180' : ''}`}
                                    />
                                </button>

                                <span aria-hidden className="mx-3 h-5 w-px shrink-0 bg-gray-300" />

                                <Input
                                    id="signup-mobile"
                                    type="tel"
                                    inputMode="numeric"
                                    autoComplete="tel-national"
                                    placeholder={code === '+966' ? '5X XXX XXXX' : ''}
                                    value={formatPhone(digits, code)}
                                    onBeforeInput={(event) => {
                                        const data = (event.nativeEvent as InputEvent).data;

                                        if (data && /[^\d٠-٩]/.test(data)) {
                                            event.preventDefault();
                                        }
                                    }}
                                    onChange={(event) => {
                                        setPhone(sanitizePhone(event.target.value, code));
                                    }}
                                    onBlur={() => setFieldTouched('phone')}
                                    aria-invalid={Boolean(phoneError)}
                                    className="h-10 min-w-0 flex-1 rounded-none border-0 px-0 text-base font-medium !shadow-none focus-visible:ring-0"
                                />
                            </div>
                            {fieldErrors?.phone && (
                                <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                                    {fieldErrors.phone}
                                </p>
                            )}
                        </PopoverPrimitive.Anchor>

                        <PopoverPrimitive.Portal container={portalEl ?? undefined}>
                            <PopoverPrimitive.Content
                                align="start"
                                side="bottom"
                                sideOffset={0}
                                onOpenAutoFocus={(event) => event.preventDefault()}
                                onInteractOutside={(event) => {
                                    if (anchorRef.current?.contains(event.target as Node)) {
                                        event.preventDefault();
                                    }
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
                                <div className="relative mb-3">
                                    <Search className="absolute start-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />

                                    <Input
                                        autoFocus
                                        value={countrySearch}
                                        onChange={(event) => setCountrySearch(event.target.value)}
                                        placeholder="Search country or code"
                                        className="h-[52px] rounded-full border-0 bg-[#F5F5F5] ps-12 text-base !shadow-none focus-visible:ring-0"
                                    />
                                </div>

                                <div role="listbox" className="max-h-[300px] min-h-0 overflow-y-auto">
                                    {filteredCountries.map((country) => (
                                        <button
                                            key={country.countryName}
                                            type="button"
                                            role="option"
                                            aria-selected={code === country.dialingCode}
                                            onClick={() => {
                                                setCode(country.dialingCode);
                                                setPhone((current) => sanitizePhone(current, country.dialingCode));
                                                setPickerOpen(false);
                                                setCountrySearch('');
                                            }}
                                            className="flex w-full items-center justify-between border-b border-gray-200 py-[18px] text-start text-base">
                                            <span>{country.countryName}</span>

                                            <span className="flex items-center text-muted-foreground">
                                                {country.dialingCode}

                                                {code === country.dialingCode && (
                                                    <Check className="ms-3 size-5 text-foreground" />
                                                )}
                                            </span>
                                        </button>
                                    ))}

                                    {filteredCountries.length === 0 && (
                                        <p className="py-6 text-center text-sm text-muted-foreground">No results</p>
                                    )}
                                </div>
                            </PopoverPrimitive.Content>
                        </PopoverPrimitive.Portal>
                    </PopoverPrimitive.Root>

                    <input type="hidden" name="phone" value={fullPhone} />

                    {phoneError && <FieldError>{phoneError}</FieldError>}

                    {error && <FieldError>{error}</FieldError>}
                </div>

                {/* First and last name */}
                <div className="grid grid-cols-2 gap-4">
                    <div className="min-w-0 space-y-1">
                        <Label htmlFor="signup-firstName" className="text-[10px] font-normal text-muted-foreground">
                            First Name <span className="text-destructive">*</span>
                        </Label>

                        <Input
                            id="signup-firstName"
                            name="firstName"
                            autoComplete="given-name"
                            placeholder={t('customSignup:firstName')}
                            value={firstName}
                            onBlur={() => setFieldTouched('firstName')}
                            onChange={(event) => setFirstName(event.target.value)}
                            aria-invalid={Boolean(firstNameError)}
                            className={fieldClass(Boolean(firstNameError))}
                        />

                        {firstNameError && <FieldError>{firstNameError}</FieldError>}
                    </div>

                    <div className="min-w-0 space-y-1">
                        <Label htmlFor="signup-lastName" className="text-[10px] font-normal text-muted-foreground">
                            Last Name <span className="text-destructive">*</span>
                        </Label>

                        <Input
                            id="signup-lastName"
                            name="lastName"
                            autoComplete="family-name"
                            placeholder={t('customSignup:lastName')}
                            value={lastName}
                            onBlur={() => setFieldTouched('lastName')}
                            onChange={(event) => setLastName(event.target.value)}
                            aria-invalid={Boolean(lastNameError)}
                            className={fieldClass(Boolean(lastNameError))}
                        />

                        {lastNameError && <FieldError>{lastNameError}</FieldError>}
                    </div>
                </div>

                {/* Email */}
                <div className="space-y-1">
                    <Label htmlFor="signup-email" className="text-[10px] font-normal text-muted-foreground">
                        Email Address <span className="text-destructive">*</span>
                    </Label>

                    <Input
                        id="signup-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        placeholder={t('customSignup:emailPlaceholder')}
                        value={email}
                        onBlur={() => setFieldTouched('email')}
                        onChange={(event) => setEmail(event.target.value)}
                        aria-invalid={Boolean(emailError)}
                        className={fieldClass(Boolean(emailError))}
                    />

                    {emailError && <FieldError>{emailError}</FieldError>}
                </div>

                {/* Terms and conditions */}
                <div className="space-y-1 pt-1">
                    <div className="flex items-start gap-2">
                        <input
                            id="signup-acceptTerms"
                            name="acceptedTerms"
                            type="checkbox"
                            value="true"
                            checked={acceptedTerms}
                            onBlur={() => setFieldTouched('terms')}
                            onChange={(event) => setAcceptedTerms(event.target.checked)}
                            aria-invalid={termsError}
                            className="mt-[2px] size-3 shrink-0 cursor-pointer accent-black"
                        />

                        <Label
                            htmlFor="signup-acceptTerms"
                            className="cursor-pointer text-[9px] font-normal leading-relaxed text-muted-foreground">
                            I agree to the{' '}
                            <a href="/terms" className="text-blue-700 hover:underline">
                                Terms and Conditions
                            </a>{' '}
                            and the{' '}
                            <a href="/privacy" className="text-blue-700 hover:underline">
                                Privacy Policy
                            </a>
                            {t('customSignup:period')}
                        </Label>
                    </div>

                    {termsError && <FieldError>Accept the terms to continue.</FieldError>}
                </div>

                {turnstileEnabled && turnstileSiteKey && (
                    <TurnstileWidget
                        siteKey={turnstileSiteKey}
                        onSuccess={setTurnstileToken}
                        onExpire={() => setTurnstileToken(null)}
                        onError={() => setTurnstileToken(null)}
                        onBypass={() => setTurnstileToken(null)}
                        enabled={turnstileEnabled}
                        mode={turnstileMode}
                        resetRef={turnstileResetRef}
                    />
                )}
                {turnstileToken && <input type="hidden" name="turnstileToken" value={turnstileToken} />}

                <Button
                    type="submit"
                    disabled={
                        !isFormValid ||
                        isSubmitting ||
                        (turnstileEnabled && Boolean(turnstileSiteKey) && !turnstileToken)
                    }
                    aria-busy={isSubmitting}
                    className={`h-11 w-full [--ui-radius:var(--radius-md)] text-black disabled:opacity-100 ${isFormValid
                        ? '!bg-[#FFCF06] !text-black hover:!bg-[#FFCF06] active:!bg-[#FFCF06] focus-visible:!bg-[#FFCF06] disabled:!bg-[#FFCF06]'
                        : '!bg-gray-200 hover:!bg-gray-200 active:!bg-gray-200 disabled:!bg-gray-200 disabled:!text-muted-foreground'
                        }`}>
                    {isSubmitting ? (
                        <span className="inline-flex items-center gap-1" role="status" aria-label={t('customSignup:sendingCode')}>
                            {[0, 1, 2].map((dot) => (
                                <span
                                    key={dot}
                                    className="size-1.5 animate-bounce rounded-full bg-black"
                                    style={{ animationDelay: `${dot * 150}ms` }}
                                />
                            ))}
                        </span>
                    ) : (
                        t('customSignup:sendCode')
                    )}
                </Button>
            </FormComponent>

            <p className="mt-3 text-center text-xs">
                Already have an account?{' '}
                <button type="button" onClick={onLoginClick} className="font-medium text-pink-600 hover:underline">
                    Log in
                </button>
            </p>
        </div>
    );
}
