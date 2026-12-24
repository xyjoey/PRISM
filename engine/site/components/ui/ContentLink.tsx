import type { AnchorHTMLAttributes, Ref } from 'react';
import Link from '@/Link';
import { isPagePath } from '@/page-context';
import NewTabLink from './NewTabLink';

interface ContentLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
    href: string;
    /** Load pages of this site ahead of time */
    prefetch?: boolean;
    ref?: Ref<HTMLAnchorElement>;
}

/** A link from a content file. Pages of this site open in the same tab, files and other sites in a new one. */
export default function ContentLink({ href, prefetch = false, ...rest }: ContentLinkProps) {
    if (/^(mailto|tel):/i.test(href)) return <a href={href} {...rest} />;
    if (isPagePath(href)) return <Link href={href} prefetch={prefetch} {...rest} />;

    return <NewTabLink href={href} {...rest} />;
}
