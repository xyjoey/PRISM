import Badges from '@/components/ui/Badges';
import { venueAndYear, venueOf } from '@/lib/paperList';
import type { Publication } from '@/types/publication';
import PaperStatus from './PaperStatus';

interface PaperVenueProps {
    paper: Publication;
    short?: boolean;
    withYear?: boolean;
}

/** The line with venue, year, status and badges. */
export default function PaperVenue({ paper, short, withYear = true }: PaperVenueProps) {
    const text = withYear ? venueAndYear(paper, short) : venueOf(paper, short);

    return (
        <>
            {text}
            <PaperStatus status={paper.status} after={text} />
            {paper.badges && (text ? '\u00a0 ' : ' ')}
            <Badges badges={paper.badges} />
        </>
    );
}
