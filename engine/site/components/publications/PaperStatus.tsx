import { useMessages } from '@/lib/i18n/useMessages';
import { shows } from '@/lib/origin';
import type { Publication } from '@/types/publication';

interface PaperStatusProps {
    paper: Publication;
    /** What stands in front of it on the same line, such as the venue */
    after?: string;
}

/** Says how far an unpublished paper is. Published papers need no such note. */
export default function PaperStatus({ paper, after }: PaperStatusProps) {
    const { status } = paper;
    const labels: Record<string, string> = useMessages().publications.status;
    const label = Object.hasOwn(labels, status) ? labels[status] : status;
    // Some authors write "Under review" in place of the journal
    if (status === 'published' || after?.toLowerCase().startsWith(label.toLowerCase())) return null;

    return (
        <span {...shows(paper, 'status')} className="font-normal text-neutral-500">
            {after && ' · '}
            {label}
        </span>
    );
}
