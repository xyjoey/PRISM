'use client';

import { useMessages } from '@/lib/i18n/useMessages';
import type { Publication } from '@/types/publication';

interface PaperStatusProps {
    status: Publication['status'];
    /** What stands in front of it on the same line, such as the venue */
    after?: string;
}

/** Says how far an unpublished paper is. Published papers need no such note. */
export default function PaperStatus({ status, after }: PaperStatusProps) {
    const labels: Record<string, string> = useMessages().publications.status;
    const label = Object.hasOwn(labels, status) ? labels[status] : status;
    // Some authors write "Under review" in place of the journal
    if (status === 'published' || after?.toLowerCase().startsWith(label.toLowerCase())) return null;

    return (
        <span className="font-normal text-neutral-500">
            {after && ' · '}
            {label}
        </span>
    );
}
