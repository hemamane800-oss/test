import * as React from 'react';
import { Button } from '@/components/ui/button';
import { useTranslation } from 'react-i18next';

interface SignupSuccessProps {
    email: string;
    onDone: () => void;
    onContinueShopping: () => void;
}

export default function SignupSuccess({
    email,
    onDone,
    onContinueShopping,
}: SignupSuccessProps) {
    const { t } = useTranslation();
    return (
        <div className="flex flex-col items-center text-center">
            <svg
                width="120"
                height="120"
                viewBox="0 0 120 120"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                role="img"
                aria-label={t('customSignup:success')}
                className="mb-4 h-[100px] w-[100px]"
            >
                <path d="M60 116C90.9279 116 116 90.9279 116 60C116 29.0721 90.9279 4 60 4C29.0721 4 4 29.0721 4 60C4 90.9279 29.0721 116 60 116Z" fill="#FFF7D9" />
                <path d="M60 100C82.0914 100 100 82.0914 100 60C100 37.9086 82.0914 20 60 20C37.9086 20 20 37.9086 20 60C20 82.0914 37.9086 100 60 100Z" fill="#FFCF06" />
                <path d="M42 61L54 73L79 47" stroke="black" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>

            <h2 className=" text-2xl font-bold leading-8 tracking-normal text-center text-[#000000]">
                {t('customSignup:accountReady')}
            </h2>

            {/* <p className="mt-3 w-full rounded-sm bg-sky-100 px-2 py-1 text-left text-[10px] text-sky-800">
                Check your email{email ? ` (${email})` : ''} for a confirmation code.
            </p> */}

            <Button
                type="button"
                onClick={onContinueShopping}
                className="mt-4 h-10 w-full [--ui-radius:var(--radius-md)] !bg-[#FFCF06] !text-black hover:!bg-[#FFCF06] active:!bg-[#FFCF06] focus-visible:!bg-[#FFCF06]"
            >
                {t('customSignup:continueShopping')}
            </Button>

            <Button
                type="button"
                variant="outline"
                onClick={onDone}
                className="mt-3 h-10 w-full [--ui-radius:var(--radius-md)] border-foreground bg-white text-foreground hover:bg-white active:bg-white"
            >
                {t('customSignup:completeProfile')}
            </Button>
        </div>
    );
}
