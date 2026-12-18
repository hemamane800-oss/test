import { X } from 'lucide-react';
import Logo from '@/components/logo';
import { Button } from '@/components/ui/button';
import { useTranslation } from 'react-i18next';

export type SignupJourney = 'her' | 'him';

export const SIGNUP_CATEGORIES = [
    { id: 'makeup', label: 'Makeup', color: '#FF3B8A' },
    { id: 'skincare', label: 'Skincare', color: '#00C5D9' },
    { id: 'hair-care', label: 'Hair Care', color: '#FF6369' },
    { id: 'fragrance', label: 'Fragrance', color: '#8A7BD9' },
    { id: 'bath-body', label: 'Bath & Body', color: '#E5B87A' },
    { id: 'personal-care', label: 'Personal Care', color: '#FFBF00' },
    { id: 'mother-baby', label: 'Mother & Baby', color: '#FFCF06' },
    { id: 'health-care', label: 'Health Care', color: '#D85054' },
    { id: 'vitamins-nutrition', label: 'Vitamins & Nutrition', color: '#2AD6B2' },
    { id: 'home-lifestyle', label: 'Home & Lifestyle', color: '#FF7B36' },
] as const;

interface SignupPreferencesProps {
    step: 'journey' | 'categories';
    journey: SignupJourney | null;
    selectedCategories: string[];
    onJourneyChange: (journey: SignupJourney) => void;
    onCategoryToggle: (category: string) => void;
    onContinue: () => void;
    onSkip: () => void;
    isSaving?: boolean;
}

function GenderIcon({ journey }: { journey: SignupJourney }) {
    if (journey === 'her') {
        return (
            <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                <path d="M26.25 12.75C26.25 17.3063 22.5563 21 18 21C13.4437 21 9.75 17.3063 9.75 12.75C9.75 8.19365 13.4437 4.5 18 4.5C22.5563 4.5 26.25 8.19365 26.25 12.75Z" strokeWidth="2.7" stroke="#1B1B1B" />
                <path d="M18 21V31.5M13.5 27H22.5" strokeWidth="2.7" strokeLinecap="round" stroke="#1B1B1B" />
            </svg>
        );
    }

    return (
        <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <path d="M23.25 21C23.25 25.5563 19.5563 29.25 15 29.25C10.4437 29.25 6.75 25.5563 6.75 21C6.75 16.4437 10.4437 12.75 15 12.75C19.5563 12.75 23.25 16.4437 23.25 21Z" strokeWidth="2.7" stroke="#1B1B1B" />
            <path d="M21.3 14.7L29.25 6.75M29.25 13.5V6.75H22.5" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" stroke="#1B1B1B" />
        </svg>
    );
}

export function SignupPreferences({
    step,
    journey,
    selectedCategories,
    onJourneyChange,
    onCategoryToggle,
    onContinue,
    onSkip,
    isSaving = false,
}: SignupPreferencesProps) {
    const { t } = useTranslation();
    const isJourneyStep = step === 'journey';
    const canContinue = isJourneyStep ? journey !== null : selectedCategories.length > 0;

    return (
        <section className="relative flex h-full min-h-[500px] flex-col items-center overflow-hidden bg-white px-6 pb-[132px] pt-6 text-center">
            <button type="button" onClick={onSkip} disabled={isSaving} aria-label="Close and continue browsing"
                className="absolute right-5 top-5 z-20 flex size-8 items-center justify-center rounded-full hover:bg-gray-100">
                <X className="size-5" />
            </button>

            <Logo className="mb-3 h-auto w-[110px] justify-center" width={110} height={44} />
            <h2 className="text-lg font-semibold leading-6 text-black">
                {isJourneyStep ? t('customSignup:chooseYourJourney') : t('customSignup:preferredCategories')}
            </h2>
            <p className="mt-2 text-xs leading-4 text-muted-foreground">
                {isJourneyStep ? t('customSignup:personaliseExperience') : t('customSignup:selectCategoriesHint')}
            </p>

            {isJourneyStep ? (
                <div className="mt-5 grid w-full grid-cols-2 gap-3">
                    {(['her', 'him'] as const).map((option) => {
                        const isSelected = journey === option;
                        return (
                            <button
                                key={option}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => onJourneyChange(option)}
                                className={`flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-lg border text-sm font-medium text-black transition-colors ${isSelected
                                    ? 'border-black bg-[#FFF7D9]'
                                    : 'border-gray-200 bg-white hover:bg-gray-50'
                                    }`}
                            >
                                <GenderIcon journey={option} />
                                <span>{option === 'her' ? t('customSignup:her') : t('customSignup:him')}</span>
                            </button>
                        );
                    })}
                </div>
            ) : (
                <div className="mt-4 grid w-full grid-cols-2 gap-x-2 gap-y-1">
                    {SIGNUP_CATEGORIES.map(({ id, color }) => {
                        const isSelected = selectedCategories.includes(id);
                        return (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => onCategoryToggle(id)}
                                className={`flex h-7 min-w-0 items-center gap-2 rounded-md border px-2 text-left text-[10px] leading-3 text-black transition-colors ${isSelected
                                    ? 'border-[#1B1B1B] bg-[#FFF7D9]'
                                    : 'border-gray-200 bg-white hover:bg-gray-50'
                                    }`}
                            >
                                <span
                                    aria-hidden="true"
                                    className="size-4 shrink-0 rounded-full border"
                                    style={{ borderColor: color, backgroundColor: `${color}22` }}
                                />
                                <span className="min-w-0 truncate">
                                    {t(`customSignup:categories.${id}`)}{isSelected ? ' ✓' : ''}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}

            <Button
                type="button"
                disabled={!canContinue || isSaving}
                onClick={onContinue}
                className={`mt-3 h-10 w-full [--ui-radius:var(--radius-md)] disabled:opacity-100 ${canContinue
                    ? '!bg-[#FFCF06] !text-black hover:!bg-[#FFCF06] active:!bg-[#FFCF06]'
                    : '!bg-gray-100 !text-gray-400 hover:!bg-gray-100'
                    }`}
            >
                {isSaving
                    ? 'Saving...'
                    : isJourneyStep
                    ? 'Continue'
                    : `Continue${selectedCategories.length ? ` (${selectedCategories.length} selected)` : ''}`}
            </Button>

            <img
                src="/images/signup-preferences-botanical.svg"
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[113px] w-full object-cover object-bottom"
            />
        </section>
    );
}
