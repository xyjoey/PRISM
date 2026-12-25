import { useMemo, useState, type ComponentProps } from 'react';
import { comesAs, sectionComesAs } from '@/lib/entrance';
import { useMessages } from '@/lib/i18n/useMessages';
import { holds } from '@/lib/origin';
import { filterPapers, groupPapers, type PaperFilter } from '@/lib/paperList';
import { cn, levelBelow, type HeadingLevel } from '@/lib/utils';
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
    /** Level of the titles, or of the years above them */
    heading: HeadingLevel;
}

/** Keeps the time at which it came in first. Another one would start the movement anew, for example when a search gets shorter. */
function Entry({ style, ...rest }: ComponentProps<'div'>) {
    const [first] = useState(style);
    return <div {...rest} style={first} className="animate-fade-up card" />;
}

export default function PublicationsList({ publications: papers, options, embedded = false, keepsChoice = false, heading: Heading }: PublicationsListProps) {
    const messages = useMessages().publications;
    const { filters = DEFAULT_FILTERS, numbering } = options;
    const [choice, choose] = usePaperChoice(filters, keepsChoice);

    const numbers = useMemo(() => {
        const inGroups = groupPapers(papers, options).flatMap((group) => group.papers);
        return new Map(inGroups.map((paper, index) => [paper.id, numbering === 'down' ? papers.length - index : index + 1]));
    }, [papers, options, numbering]);
    const groups = groupPapers(filterPapers(papers, choice), options);
    const places = new Map(groups.flatMap((group) => group.papers).map((paper, index) => [paper.id, index]));

    const isChosen = Object.values(choice).some(Boolean);
    // What somebody has searched for comes without waiting for the rest of the page
    const entryComesAs = (paper: Publication) => ({ ...comesAs(places.get(paper.id)! + 1), ...(isChosen && sectionComesAs(0)) });

    const groupTitle = (name: string) => {
        if (name === 'undated') return messages.undated;
        return options.group_by === 'type' ? messages.types[name as Publication['type']] : name;
    };

    return (
        <div className="@container">
            <PaperFilters papers={papers} shown={filters} choice={choice} onChange={choose} />

            {/* It is always there, because screen readers only read out what changes in it */}
            <div role="status" className={cn('text-neutral-500', places.size === 0 ? 'py-12 text-center' : isChosen && 'mb-4 text-sm')}>
                {places.size === 0 ? messages.noResults : isChosen && (places.size === 1 ? messages.countOne : messages.count.replace('{count}', String(places.size)))}
            </div>

            <div className="card-list">
                {groups.flatMap(({ name, papers: members }) => [
                    name && (
                        <Heading key={`group ${name}`} style={entryComesAs(members[0])} className={`animate-fade-up ${embedded ? "text-xl" : "text-2xl"} font-serif font-bold text-primary pt-4 first:pt-0`}>
                            {groupTitle(name)}
                        </Heading>
                    ),
                    ...members.map((paper) => (
                        <Entry key={paper.id} {...holds(paper)} style={entryComesAs(paper)}>
                            <PaperCard
                                paper={paper}
                                options={options}
                                number={numbering === 'up' || numbering === 'down' ? numbers.get(paper.id) : undefined}
                                embedded={embedded}
                                heading={name ? levelBelow(Heading) : Heading}
                                onKeyword={filters.includes('keywords') ? (keyword) => choose({ keyword }) : undefined}
                            />
                        </Entry>
                    )),
                ])}
            </div>
        </div>
    );
}
