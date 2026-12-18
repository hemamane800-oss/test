
import {
    parsePhoneNumberFromString,
} from 'libphonenumber-js';

/**
 * Extracts the international calling code.
 * Extracts the international calling code.
 * Extracts the international calling code.
 * Extracts the international calling code.
 */
export const extractCountryCode = (phone: string): string => {
    const parsed = parsePhoneNumberFromString(phone);

    return parsed ? `+${parsed.countryCallingCode}` : '';
  
};

/**
 * Strips the international calling code.
 * Strips the international calling code.
 * Strips the international calling code.
 * Strips the international calling code.
 */
export const stripCountryCode = (phone: string): string => {
    const parsed = parsePhoneNumberFromString(phone);
   
    return parsed?.nationalNumber ?? phone;
};

/**
 * Removes non-digit characters.
 * Removes non-digit characters.
 */
export const stripNonDigits = (value: string): string =>
    value.replace(/\D/g, '');


/**
 * Formats a national number using its selected international dialing code.
 */


export const formatPhoneInput = (
    value: string,
    dialingCode?: string
): string => {
    if (!dialingCode || !value) return value;

    const parsed = parsePhoneNumberFromString(
        `${dialingCode}${stripNonDigits(value)}`
    );

    return parsed?.formatNational() ?? value;
};

/**
 * Validates a national number with its selected dialing code.
 */
export const isValidPhone = (
    nationalNumber: string,
    dialingCode: string
): boolean => {
    const digits = stripNonDigits(nationalNumber);

    if (dialingCode === '+966') {
        return /^[59]\d{8}$/.test(digits);
    }

    const parsed = parsePhoneNumberFromString(`${dialingCode}${digits}`);

    return Boolean(
        parsed &&
        parsed.isPossible() &&
        parsed.countryCallingCode === dialingCode.replace('+', '')
    );
};
/**
 * Formats a phone number for display.
 */
export const formatPhoneDisplay = (phone: string, countryCode = '+1'): string => {
    const cleanPhone = stripCountryCode(phone);

    const digits = cleanPhone.replace(/\D/g, '');
    const local = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits.slice(0, 10);

    if (local.length === 10) {
        return `${countryCode} (${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`;
    }
    return cleanPhone;
};
