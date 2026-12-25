import { useState } from 'react';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import Image from '@/Image';
import Link from '@/Link';
import { useMessages } from '@/lib/i18n/useMessages';
import { holds, shows } from '@/lib/origin';
import type { Publication } from '@/types/publication';
import AuthorNames from './AuthorNames';
import FormattedBibTeXText from './FormattedBibTeXText';
import PaperAbstract from './PaperAbstract';
import PaperBibtex from './PaperBibtex';
import { PaperLink } from './PaperButtons';
import PaperVenue from './PaperVenue';

export interface PaperPageData {
    paper: Publication;
    /** The page with the list that the paper belongs to */
    list: { title: string; href: string; hasKeywords: boolean };
}

/** "53(4), 1201–1245", and "Graduate Texts in Mathematics, vol. 252" for books and proceedings */
function details({ journal, series, volume = '', issue, pages }: Publication, volumeText: string): string {
    const place = journal ? [volume + (issue ? `(${issue})` : '')] : [series, volume && volumeText.replace('{number}', volume), issue];
    return [...place, pages].filter(Boolean).join(', ');
}

/** A page about one paper. */
export default function PaperPage({ paper, list }: PaperPageData) {
    const messages = useMessages().publications;
    const [noPicture, setNoPicture] = useState(false);
    const numbers = details(paper, messages.volume);
    const heading = 'text-2xl font-serif font-bold text-primary mb-4';
    const text = 'text-neutral-700 dark:text-neutral-600 leading-relaxed';

    return (
        <article {...holds(paper)} className="animate-fade-up max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 space-y-8">
            <header>
                <Link href={list.href} className="inline-flex items-center text-sm text-neutral-500 hover:text-accent transition-colors mb-6 wrap-anywhere">
                    <ArrowLeftIcon className="h-4 w-4 mr-1.5" /> {list.title}
                </Link>
                <h1 {...shows(paper, 'title')} className="text-3xl md:text-4xl font-serif font-bold text-primary leading-tight mb-4">
                    <FormattedBibTeXText nodes={paper.titleNodes} fallback={paper.title} />
                </h1>
                <p {...shows(paper, 'author')} className="text-lg text-neutral-600 dark:text-neutral-500 mb-2">
                    <AuthorNames paper={paper} />
                </p>
                <p {...shows(paper, 'venue')} className="text-sm font-medium text-neutral-800 dark:text-neutral-600">
                    <PaperVenue paper={paper} />
                    {numbers && <span {...shows(paper, paper.volume || !paper.pages ? 'volume' : 'pages')} className="block mt-1 font-normal text-neutral-500">{numbers}</span>}
                </p>
                {paper.links.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-6">
                        {paper.links.map((link) => <PaperLink key={link.field} link={link} paper={paper} />)}
                    </div>
                )}
            </header>

            {paper.preview && !noPicture && (
                <Image {...shows(paper, 'preview')} src={paper.preview} alt="" priority onErrorCapture={() => setNoPicture(true)} className="max-h-96 max-w-full w-auto rounded-lg border border-neutral-200 dark:border-neutral-800" />
            )}

            {(paper.abstract || paper.description) && (
                <section {...shows(paper, paper.abstract ? 'abstract' : 'description')}>
                    {paper.abstract && <h2 className={heading}>{messages.abstract}</h2>}
                    {paper.abstract
                        ? <PaperAbstract paper={paper} className={text} />
                        : <p className={text}><FormattedBibTeXText nodes={paper.descriptionNodes} fallback={paper.description!} /></p>}
                </section>
            )}

            {paper.keywords && (
                <section {...shows(paper, 'keywords')}>
                    <h2 className={heading}>{messages.keywords}</h2>
                    <div className="flex flex-wrap gap-2">
                        {paper.keywords.map((keyword) => (
                            <span key={keyword} className="px-3 py-1 text-xs rounded-pill bg-neutral-100 dark:bg-neutral-800 text-neutral-600 wrap-anywhere">
                                {list.hasKeywords ? <Link href={`${list.href}?keyword=${encodeURIComponent(keyword)}`} prefetch={false} className="hover:text-accent">{keyword}</Link> : keyword}
                            </span>
                        ))}
                    </div>
                </section>
            )}

            {paper.bibtex && (
                <section {...shows(paper, 'source')}>
                    <h2 className={heading}>{messages.bibtex}</h2>
                    <PaperBibtex bibtex={paper.bibtex} />
                </section>
            )}
        </article>
    );
}
