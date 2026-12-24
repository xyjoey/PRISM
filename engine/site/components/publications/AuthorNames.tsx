import { useState } from 'react';
import NewTabLink from '@/components/ui/NewTabLink';
import { useMessages } from '@/lib/i18n/useMessages';
import { shows } from '@/lib/origin';
import type { Publication } from '@/types/publication';

interface AuthorNamesProps {
    paper: Publication;
    /** Show only so many authors at first, and always the owner of the site. Large collaborations have thousands. */
    max?: number;
}

/** "ATLAS" becomes "ATLAS Collaboration", but "The LIGO Scientific Collaboration" and "Planck Team" are names already. */
const nameOf = (collaboration: string, message: string) => (/collaborat|consortium|group|team|合作|团队|组$/i.test(collaboration) ? collaboration : message.replace('{name}', collaboration));

export default function AuthorNames({ paper, max = 30 }: AuthorNamesProps) {
    const { authors, moreAuthors, areEditors, collaboration } = paper;
    const messages = useMessages().publications;
    const [isOpen, setIsOpen] = useState(false);
    const isFirst = (index: number) => max < 1 || index < max;
    const hideable = authors.filter((author, index) => !isFirst(index) && !author.isHighlighted).length;
    const hidden = isOpen ? 0 : hideable;
    const shown = authors.map((author, index) => ({ author, index })).filter(({ author, index }) => isOpen || isFirst(index) || author.isHighlighted);

    return (
        <>
            {areEditors && `${messages.editedBy} `}
            {shown.map(({ author, index }, place) => (
                <span key={index} {...shows(paper, 'author', index)}>
                    {index > (shown[place - 1]?.index ?? -1) + 1 && '…, '}
                    <span className={`${author.isHighlighted ? 'font-semibold text-accent' : ''} ${author.isCoAuthor ? `underline underline-offset-4 ${author.isHighlighted ? 'decoration-accent' : 'decoration-neutral-400'}` : ''}`}>
                        {author.homepage ? (
                            <NewTabLink href={author.homepage} className="underline-offset-4 hover:underline hover:decoration-accent focus-visible:underline focus-visible:decoration-accent">
                                {author.name}
                            </NewTabLink>
                        ) : author.name}
                    </span>
                    {author.isCorresponding && (
                        <sup className={author.isHighlighted ? 'text-accent' : undefined}>†</sup>
                    )}
                    {(place < shown.length - 1 || hidden > 0) && ', '}
                </span>
            ))}
            {moreAuthors && hidden === 0 && <span> {messages.otherAuthors}</span>}
            {hideable > 0 && (
                <>
                    {isOpen && ' '}
                    <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="prints whitespace-nowrap underline decoration-dotted underline-offset-4 hover:text-accent print:no-underline">
                        {isOpen ? messages.fewerAuthors : messages.moreAuthors.replace('{count}', String(hidden))}
                    </button>
                </>
            )}
            {collaboration && <span {...shows(paper, 'collaboration')}> ({nameOf(collaboration, messages.collaboration)})</span>}
        </>
    );
}
