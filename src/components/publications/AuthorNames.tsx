import NewTabLink from '@/components/ui/NewTabLink';
import type { Author } from '@/types/publication';

interface AuthorNamesProps {
    authors: Author[];
    /** Colour of the surrounding text, for the dagger of corresponding authors */
    textColor: string;
}

export default function AuthorNames({ authors, textColor }: AuthorNamesProps) {
    return authors.map((author, idx) => (
        <span key={idx}>
            <span className={`${author.isHighlighted ? 'font-semibold text-accent' : ''} ${author.isCoAuthor ? `underline underline-offset-4 ${author.isHighlighted ? 'decoration-accent' : 'decoration-neutral-400'}` : ''}`}>
                {author.homepage ? (
                    <NewTabLink href={author.homepage} className="underline-offset-4 hover:underline hover:decoration-accent focus-visible:underline focus-visible:decoration-accent">
                        {author.name}
                    </NewTabLink>
                ) : author.name}
            </span>
            {author.isCorresponding && (
                <sup className={`ml-0 ${author.isHighlighted ? 'text-accent' : textColor}`}>†</sup>
            )}
            {idx < authors.length - 1 && ', '}
        </span>
    ));
}
