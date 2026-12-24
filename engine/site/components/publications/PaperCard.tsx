import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpenIcon, DocumentTextIcon } from '@heroicons/react/24/outline';
import Image from '@/Image';
import Link from '@/Link';
import { useMessages } from '@/lib/i18n/useMessages';
import { shows } from '@/lib/origin';
import { cn, type HeadingLevel } from '@/lib/utils';
import type { PaperListOptions } from '@/types/page';
import type { Publication } from '@/types/publication';
import AuthorNames from './AuthorNames';
import FormattedBibTeXText from './FormattedBibTeXText';
import PaperBibtex from './PaperBibtex';
import { PaperLink, PaperToggle } from './PaperButtons';
import PaperVenue from './PaperVenue';

interface PaperCardProps {
    paper: Publication;
    options: PaperListOptions;
    number?: number;
    embedded: boolean;
    /** Level of the title */
    heading: HeadingLevel;
    /** Shows the keywords, as buttons that call this function */
    onKeyword?: (keyword: string) => void;
}

function Unfolding({ children }: { children: ReactNode }) {
    return (
        <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden mt-4"
        >
            {children}
        </motion.div>
    );
}

export default function PaperCard({ paper, options, number, embedded, heading: Heading, onKeyword }: PaperCardProps) {
    const messages = useMessages().publications;
    const [showsAbstract, setShowsAbstract] = useState(false);
    const [showsBibtex, setShowsBibtex] = useState(false);
    const { previews = 'crop', max_authors: maxAuthors, short_venues: shortVenues } = options;
    const title = <FormattedBibTeXText nodes={paper.titleNodes} fallback={paper.title} />;

    return (
        <div className="flex flex-col @xl:flex-row print:flex-row gap-6">
            {number !== undefined && (
                <div className="hidden @xl:block w-8 flex-shrink-0 text-right text-sm leading-7 text-neutral-500 tabular-nums">{number}.</div>
            )}
            {paper.preview && previews !== 'none' && (
                <div {...shows(paper, 'preview')} className="w-full @xl:w-48 print:w-32 flex-shrink-0 self-start">
                    <div className={cn('relative rounded-lg overflow-hidden bg-neutral-100 dark:bg-neutral-800', previews === 'square' ? 'aspect-square' : 'aspect-video @xl:aspect-[4/3]')}>
                        <Image
                            src={paper.preview}
                            alt={paper.title}
                            fill
                            className={previews === 'whole' ? 'object-contain' : 'object-cover'}
                        />
                    </div>
                </div>
            )}
            <div className="flex-grow min-w-0">
                <Heading {...shows(paper, 'title')} className={`${embedded ? "text-lg" : "text-xl"} font-semibold text-primary mb-2 leading-tight`}>
                    {number !== undefined && <span className="@xl:hidden font-normal text-neutral-500 tabular-nums">{number}. </span>}
                    {paper.page ? <Link href={paper.page} className="hover:text-accent transition-colors">{title}</Link> : title}
                </Heading>
                <p {...shows(paper, 'author')} className={`${embedded ? "text-sm" : "text-base"} text-neutral-600 dark:text-neutral-500 mb-2`}>
                    <AuthorNames of={paper} authors={paper.authors} editors={paper.areEditors} more={paper.moreAuthors} max={maxAuthors} />
                </p>
                <p {...shows(paper, 'venue')} className="text-sm font-medium text-neutral-800 dark:text-neutral-600 mb-3">
                    <PaperVenue paper={paper} short={shortVenues} />
                </p>

                {paper.description && (
                    <p {...shows(paper, 'description')} className="text-sm text-neutral-600 dark:text-neutral-500 mb-4 line-clamp-3">
                        <FormattedBibTeXText nodes={paper.descriptionNodes} fallback={paper.description} />
                    </p>
                )}

                {onKeyword && paper.keywords && (
                    <div className="flex flex-wrap gap-x-3 gap-y-1 mb-4">
                        {paper.keywords.map((keyword) => (
                            <button key={keyword} type="button" onClick={() => onKeyword(keyword)} className="text-left text-xs text-neutral-500 hover:text-accent transition-colors">
                                #{keyword}
                            </button>
                        ))}
                    </div>
                )}

                <div className="flex flex-wrap gap-2 mt-auto">
                    {paper.links.map((link) => <PaperLink key={link.field} link={link} paper={paper} />)}
                    {paper.abstract && (
                        <PaperToggle {...shows(paper, 'abstract')} icon={DocumentTextIcon} active={showsAbstract} onClick={() => setShowsAbstract(!showsAbstract)}>
                            {messages.abstract}
                        </PaperToggle>
                    )}
                    {paper.bibtex && (
                        <PaperToggle {...shows(paper, 'source')} icon={BookOpenIcon} active={showsBibtex} onClick={() => setShowsBibtex(!showsBibtex)}>
                            {messages.bibtex}
                        </PaperToggle>
                    )}
                </div>

                <AnimatePresence>
                    {showsAbstract && paper.abstract && (
                        <Unfolding key="abstract">
                            <div {...shows(paper, 'abstract')} className="bg-neutral-50 dark:bg-neutral-800 rounded-lg p-4 border border-neutral-200">
                                <p className="text-sm text-neutral-600 dark:text-neutral-500 leading-relaxed">
                                    <FormattedBibTeXText nodes={paper.abstractNodes} fallback={paper.abstract} />
                                </p>
                            </div>
                        </Unfolding>
                    )}
                    {showsBibtex && paper.bibtex && (
                        <Unfolding key="bibtex">
                            <div {...shows(paper, 'source')}><PaperBibtex bibtex={paper.bibtex} /></div>
                        </Unfolding>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}
