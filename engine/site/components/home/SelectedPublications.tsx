import { Publication } from '@/types/publication';
import AuthorNames from '@/components/publications/AuthorNames';
import FormattedBibTeXText from '@/components/publications/FormattedBibTeXText';
import PaperStatus from '@/components/publications/PaperStatus';

export default function SelectedPublications({ publications }: { publications: Publication[] }) {
    return (
        <div className="space-y-4">
            {publications.map((pub, index) => (
                <div
                    key={pub.id}
                    style={{ animationDuration: '0.4s', animationDelay: `${0.1 * index}s` }}
                    className="animate-fade-up bg-neutral-50 dark:bg-neutral-800 p-4 rounded-lg shadow-sm border border-neutral-200 hover:shadow-lg transition-all duration-200 hover:scale-(--lift)"
                >
                    <h3 className="font-semibold text-primary mb-2 leading-tight">
                        <FormattedBibTeXText nodes={pub.titleNodes} fallback={pub.title} />
                    </h3>
                    <p className="text-sm text-neutral-600 dark:text-neutral-500 mb-1">
                        <AuthorNames authors={pub.authors} textColor="text-neutral-600 dark:text-neutral-500" />
                    </p>
                    <p className="text-sm text-neutral-600 dark:text-neutral-500 mb-2">
                        {pub.journal || pub.conference}
                        <PaperStatus status={pub.status} after={pub.journal || pub.conference} />
                    </p>
                    {pub.description && (
                        <p className="text-sm text-neutral-500 dark:text-neutral-500 line-clamp-2">
                            {pub.description}
                        </p>
                    )}
                </div>
            ))}
        </div>
    );
}
