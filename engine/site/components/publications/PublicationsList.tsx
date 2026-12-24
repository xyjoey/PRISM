import { useMemo } from 'react';
import { useMessages } from '@/lib/i18n/useMessages';
import { filterPapers, groupPapers, type PaperFilter } from '@/lib/paperList';
import type { PaperListOptions } from '@/types/page';
import type { Publication } from '@/types/publication';
import PaperCard from './PaperCard';
import PaperFilters from './PaperFilters';
import { usePaperChoice } from './usePaperChoice';

const DEFAULT_FILTERS: PaperFilter[] = ['search', 'year', 'type'];

interface PublicationsListProps {
    publications: Publication[];
    options: PaperListOptions;
    embedded?: boolean;
    /** The address of the page keeps search and filters */
    keepsChoice?: boolean;
}

export default function PublicationsList({ publications: papers, options, embedded = false, keepsChoice = false }: PublicationsListProps) {
    const messages = useMessages().publications;
    const { filters = DEFAULT_FILTERS, numbering } = options;
    const [choice, choose] = usePaperChoice(filters, keepsChoice);

    const numbers = useMemo(() => {
        const inGroups = groupPapers(papers, options).flatMap((group) => group.papers);
        return new Map(inGroups.map((paper, index) => [paper.id, numbering === 'down' ? papers.length - index : index + 1]));
    }, [papers, options, numbering]);
    const groups = groupPapers(filterPapers(papers, choice), options);
    const places = new Map(groups.flatMap((group) => group.papers).map((paper, index) => [paper.id, index]));

    const groupTitle = (name: string) => {
        if (name === 'undated') return messages.undated;
        return options.group_by === 'type' ? messages.types[name as Publication['type']] : name;
    };

    return (
        <div
            className="animate-fade-up"
            style={{ animationDelay: '0.4s' }}
        >
            <PaperFilters papers={papers} shown={filters} choice={choice} onChange={choose} />

            <div className="space-y-6">
                {places.size === 0 ? (
                    <div className="text-center py-12 text-neutral-500">
                        {messages.noResults}
                    </div>
                ) : groups.flatMap(({ name, papers: members }) => [
                    name && (
                        <h2 key={`group ${name}`} className={`${embedded ? "text-xl" : "text-2xl"} font-serif font-bold text-primary pt-4 first:pt-0`}>
                            {groupTitle(name)}
                        </h2>
                    ),
                    ...members.map((paper) => (
                        <div
                            key={paper.id}
                            // Later papers are not on the screen yet, so nobody should wait for them
                            style={{ animationDuration: '0.4s', animationDelay: `${0.1 * Math.min(places.get(paper.id)!, 8)}s` }}
                            className="animate-fade-up bg-surface p-6 rounded-xl shadow-sm border border-neutral-200 dark:border-neutral-800 hover:shadow-md transition-all duration-200"
                        >
                            <PaperCard
                                paper={paper}
                                options={options}
                                number={numbering === 'up' || numbering === 'down' ? numbers.get(paper.id) : undefined}
                                embedded={embedded}
                                onKeyword={filters.includes('keywords') ? (keyword) => choose({ keyword }) : undefined}
                            />
                        </div>
                    )),
                ])}
            </div>
        </div>
    );
}
