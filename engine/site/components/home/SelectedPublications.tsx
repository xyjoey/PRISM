import Link from '@/Link';
import AuthorNames from '@/components/publications/AuthorNames';
import FormattedBibTeXText from '@/components/publications/FormattedBibTeXText';
import PaperVenue from '@/components/publications/PaperVenue';
import type { PaperListOptions } from '@/types/page';
import type { Publication } from '@/types/publication';

interface SelectedPublicationsProps {
    publications: Publication[];
    options: PaperListOptions;
}

const titleOf = ({ titleNodes, title }: Publication) => <FormattedBibTeXText nodes={titleNodes} fallback={title} />;

export default function SelectedPublications({ publications, options }: SelectedPublicationsProps) {
    return (
        <div className="space-y-4">
            {publications.map((pub, index) => (
                <div
                    key={pub.id}
                    style={{ animationDuration: '0.4s', animationDelay: `${0.1 * index}s` }}
                    className="animate-fade-up bg-neutral-50 dark:bg-neutral-800 p-4 rounded-lg shadow-sm border border-neutral-200 hover:shadow-lg transition-all duration-200 hover:scale-(--lift)"
                >
                    <h3 className="font-semibold text-primary mb-2 leading-tight">
                        {pub.page ? <Link href={pub.page} className="hover:text-accent transition-colors">{titleOf(pub)}</Link> : titleOf(pub)}
                    </h3>
                    <p className="text-sm text-neutral-600 dark:text-neutral-500 mb-1">
                        <AuthorNames authors={pub.authors} editors={pub.areEditors} more={pub.moreAuthors} max={options.max_authors} />
                    </p>
                    <p className="text-sm text-neutral-600 dark:text-neutral-500 mb-2">
                        <PaperVenue paper={pub} short={options.short_venues} withYear={false} />
                    </p>
                    {pub.description && (
                        <p className="text-sm text-neutral-500 dark:text-neutral-500 line-clamp-2">
                            <FormattedBibTeXText nodes={pub.descriptionNodes} fallback={pub.description} />
                        </p>
                    )}
                </div>
            ))}
        </div>
    );
}
