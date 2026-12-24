import ContentLink from '@/components/ui/ContentLink';
import Icon from '@/components/ui/Icon';
import { shows } from '@/lib/origin';
import { cn } from '@/lib/utils';
import type { LinkData } from '@/types/blocks';

const sizes = {
    small: 'px-3 py-1 rounded-control text-xs',
    large: 'px-4 py-2 rounded-control-lg text-sm',
};

/** A link with an optional icon in front of its text, drawn as a button. */
export default function LinkButton({ link, size = 'small' }: { link: LinkData; size?: keyof typeof sizes }) {
    return (
        <ContentLink
            {...shows(link)}
            href={link.url}
            className={cn('inline-flex items-center max-w-full [overflow-wrap:anywhere] font-medium bg-(--chip) text-neutral-700 dark:text-neutral-600 hover:bg-accent hover:text-on-accent transition-colors', sizes[size])}
        >
            {link.icon && <Icon icon={link.icon} className={cn('shrink-0', size === 'small' ? 'h-3 w-3 mr-1.5' : 'h-4 w-4 mr-2')} />}
            {link.label}
        </ContentLink>
    );
}
