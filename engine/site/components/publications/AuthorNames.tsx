import { useState } from 'react';
import NewTabLink from '@/components/ui/NewTabLink';
import { useMessages } from '@/lib/i18n/useMessages';
import { shows, type HasOrigin } from '@/lib/origin';
import type { Author } from '@/types/publication';

interface AuthorNamesProps {
    authors: Author[];
    /** The paper, if its names can be edited in the preview */
    of?: HasOrigin;
    /** Show only so many authors at first, and always the owner of the site */
    max?: number;
    /** There are more authors, but the .bib file does not name them */
    more?: boolean;
    /** The names are those of editors */
    editors?: boolean;
}

export default function AuthorNames({ authors, of, max, more, editors }: AuthorNamesProps) {
    const messages = useMessages().publications;
    const [isOpen, setIsOpen] = useState(false);
    const isFirst = (index: number) => !max || max < 1 || index < max;
    const hideable = authors.filter((author, index) => !isFirst(index) && !author.isHighlighted).length;
    const hidden = isOpen ? 0 : hideable;
    const shown = authors.map((author, index) => ({ author, index })).filter(({ author, index }) => isOpen || isFirst(index) || author.isHighlighted);

    return (
        <>
            {editors && `${messages.editedBy} `}
            {shown.map(({ author, index }, place) => (
                <span key={index} {...shows(of, 'author', index)}>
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
            {more && hidden === 0 && <span> {messages.otherAuthors}</span>}
            {hideable > 0 && (
                <>
                    {isOpen && ' '}
                    <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="whitespace-nowrap underline decoration-dotted underline-offset-4 hover:text-accent">
                        {isOpen ? messages.fewerAuthors : messages.moreAuthors.replace('{count}', String(hidden))}
                    </button>
                </>
            )}
        </>
    );
}
