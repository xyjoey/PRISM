import type { ReactNode } from 'react';
import Link from 'next/link';

interface NewTabLinkProps {
    /** A web address, or a path from the site root */
    href: string;
    className?: string;
    children: ReactNode;
}

export default function NewTabLink({ href, className, children }: NewTabLinkProps) {
    const attributes = { target: '_blank', rel: 'noopener noreferrer', className };

    // Link knows which folder the site is in
    if (href.startsWith('/')) {
        return <Link href={href} prefetch={false} {...attributes}>{children}</Link>;
    }

    return <a href={href} {...attributes}>{children}</a>;
}
