import Link from '@/Link';
import AuthorNames from '@/components/publications/AuthorNames';
import FormattedBibTeXText from '@/components/publications/FormattedBibTeXText';
import PaperVenue from '@/components/publications/PaperVenue';
import { holds, shows } from '@/lib/origin';
import type { HeadingLevel } from '@/lib/utils';
import type { PaperListOptions } from '@/types/page';
import type { Publication } from '@/types/publication';

interface SelectedPublicationsProps {
    publications: Publication[];
    options: PaperListOptions;
    /** Level of the titles */
    heading: HeadingLevel;
}

const titleOf = ({ titleNodes, title }: Publication) => <FormattedBibTeXText nodes={titleNodes} fallback={title} />;

export default function SelectedPublications({ publications, options, heading: Heading }: SelectedPublicationsProps) {
    return (
        <div className="card-list card-list-small">
            {publications.map((pub, index) => (
                <div
                    key={pub.id}
                    {...holds(pub)}
                    style={{ animationDuration: '0.4s', animationDelay: `${0.1 * index}s` }}
                    className="animate-fade-up card card-small card-lift"
                >
                    <Heading {...shows(pub, 'title')} className="font-semibold text-primary mb-2 leading-tight">
                        {pub.page ? <Link href={pub.page} className="hover:text-accent transition-colors">{titleOf(pub)}</Link> : titleOf(pub)}
                    </Heading>
                    <p {...shows(pub, 'author')} className="text-sm text-neutral-600 dark:text-neutral-500 mb-1">
                        <AuthorNames of={pub} authors={pub.authors} editors={pub.areEditors} more={pub.moreAuthors} max={options.max_authors} />
                    </p>
                    <p {...shows(pub, 'venue')} className="text-sm text-neutral-600 dark:text-neutral-500 mb-2">
                        <PaperVenue paper={pub} short={options.short_venues} withYear={false} />
                    </p>
                    {pub.description && (
                        <p {...shows(pub, 'description')} className="text-sm text-neutral-500 dark:text-neutral-500 line-clamp-2">
                            <FormattedBibTeXText nodes={pub.descriptionNodes} fallback={pub.description} />
                        </p>
                    )}
                </div>
            ))}
        </div>
    );
}
