import { useMemo, useState, type ComponentType, type SVGProps } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpenIcon, CalendarIcon, FunnelIcon, HashtagIcon, MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useMessages } from '@/lib/i18n/useMessages';
import { countValues, type PaperChoice, type PaperFilter } from '@/lib/paperList';
import { cn } from '@/lib/utils';
import type { Publication } from '@/types/publication';

/** Rare keywords can still be chosen on the papers that have them. */
const MAX_KEYWORDS = 30;

interface ChoiceProps {
    icon: ComponentType<SVGProps<SVGSVGElement>>;
    label: string;
    options: Array<{ value: string; label: string }>;
    value: string;
    onChange: (value: string) => void;
}

function Choice({ icon: ChoiceIcon, label, options, value, onChange }: ChoiceProps) {
    const all = useMessages().common.all;

    return (
        <div className="space-y-2" role="group" aria-label={label}>
            <div className="text-sm font-medium text-neutral-700 flex items-center">
                <ChoiceIcon className="h-4 w-4 mr-1" /> {label}
            </div>
            <div className="flex flex-wrap gap-2">
                {[{ value: '', label: all }, ...options].map((option) => (
                    <button
                        key={option.value}
                        type="button"
                        aria-pressed={value === option.value}
                        onClick={() => onChange(option.value)}
                        className={cn(
                            "px-3 py-1 text-xs rounded-pill transition-colors",
                            value === option.value
                                ? "bg-accent text-on-accent"
                                : "bg-surface text-neutral-600 hover:bg-neutral-100"
                        )}
                    >
                        {option.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

interface PaperFiltersProps {
    papers: Publication[];
    shown: PaperFilter[];
    choice: PaperChoice;
    onChange: (change: Partial<PaperChoice>) => void;
}

/** The search field, and the choices that a button unfolds. */
export default function PaperFilters({ papers, shown, choice, onChange }: PaperFiltersProps) {
    const messages = useMessages().publications;
    const [isOpened, setIsOpened] = useState<boolean>();
    const { query, year, type, keyword } = choice;
    // An address with a filter opens the panel, so that visitors see why papers are missing
    const isOpen = isOpened ?? Boolean(year || type);

    const { years, types, keywords } = useMemo(() => ({
        years: [...new Set(papers.flatMap((paper) => paper.year ?? []))].sort((a, b) => b - a).map(String),
        types: [...new Set(papers.map((paper) => paper.type))].sort(),
        keywords: countValues(papers.flatMap((paper) => paper.keywords ?? [])).slice(0, MAX_KEYWORDS),
    }), [papers]);
    const hasPanel = shown.some((filter) => filter !== 'search');

    if (shown.length === 0) return null;

    return (
        <div className="mb-8 space-y-4">
            <div className="flex flex-col sm:flex-row gap-4">
                {shown.includes('search') && (
                    <div className="relative flex-grow">
                        <MagnifyingGlassIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-neutral-400" />
                        <input
                            type="text"
                            placeholder={messages.searchPlaceholder}
                            aria-label={messages.searchPlaceholder}
                            value={query}
                            onChange={(event) => onChange({ query: event.target.value })}
                            className="w-full pl-10 pr-4 py-2 rounded-control-lg border border-neutral-200 dark:border-neutral-800 bg-surface focus:ring-2 focus:ring-accent focus:border-transparent transition-all duration-200"
                        />
                    </div>
                )}
                {hasPanel && (
                    <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setIsOpened(!isOpen)}
                        className={cn(
                            "flex items-center justify-center px-4 py-2 rounded-control-lg border transition-all duration-200",
                            isOpen
                                ? "bg-accent text-on-accent border-accent"
                                : "bg-surface border-neutral-200 dark:border-neutral-800 text-neutral-600 hover:border-accent hover:text-accent"
                        )}
                    >
                        <FunnelIcon className="h-5 w-5 mr-2" />
                        {messages.filters}
                    </button>
                )}
            </div>

            {keyword && (
                <button
                    type="button"
                    title={messages.removeFilter}
                    onClick={() => onChange({ keyword: '' })}
                    className="inline-flex items-center px-3 py-1 text-xs rounded-pill bg-accent text-on-accent"
                >
                    #{keyword}
                    <XMarkIcon className="h-3 w-3 ml-1.5" />
                </button>
            )}

            <AnimatePresence>
                {isOpen && hasPanel && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                    >
                        <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 rounded-lg border border-neutral-200 dark:border-neutral-800 flex flex-wrap gap-6">
                            {shown.includes('year') && (
                                <Choice icon={CalendarIcon} label={messages.year} options={years.map((value) => ({ value, label: value }))} value={year} onChange={(value) => onChange({ year: value })} />
                            )}
                            {shown.includes('type') && (
                                <Choice icon={BookOpenIcon} label={messages.type} options={types.map((value) => ({ value, label: messages.types[value] }))} value={type} onChange={(value) => onChange({ type: value })} />
                            )}
                            {shown.includes('keywords') && keywords.length > 0 && (
                                <Choice icon={HashtagIcon} label={messages.keywords} options={keywords.map((value) => ({ value, label: value }))} value={keyword} onChange={(value) => onChange({ keyword: value })} />
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
