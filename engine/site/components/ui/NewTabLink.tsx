import type { AnchorHTMLAttributes } from 'react';
import Link from '@/Link';

interface NewTabLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
    /** A web address, or a path from the site root */
    href: string;
}

export default function NewTabLink({ href, children, ...rest }: NewTabLinkProps) {
    const attributes = { target: '_blank', rel: 'noopener noreferrer', ...rest };

    // Link knows which folder the site is in
    if (href.startsWith('/')) {
        return <Link href={href} prefetch={false} {...attributes}>{children}</Link>;
    }

    return <a href={href} {...attributes}>{children}</a>;
}
