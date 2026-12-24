import type { ComponentType, ReactNode, SVGProps } from 'react';
import ContentLink from '@/components/ui/ContentLink';
import Icon from '@/components/ui/Icon';
import { cn } from '@/lib/utils';
import type { PublicationLink } from '@/types/publication';

const shape = 'inline-flex items-center px-3 py-1 rounded-control text-xs font-medium';
const idle = 'bg-(--chip) text-neutral-700 hover:bg-accent hover:text-on-accent';
const iconClass = 'h-3 w-3 mr-1.5';

/** A button that opens something about the paper, such as its PDF. */
export function PaperLink({ link }: { link: PublicationLink }) {
    return (
        <ContentLink href={link.url} className={cn(shape, idle, 'transition-colors')}>
            {link.icon && <Icon icon={link.icon} className={cn(iconClass, 'shrink-0')} />}
            {link.label}
        </ContentLink>
    );
}

interface PaperToggleProps {
    icon: ComponentType<SVGProps<SVGSVGElement>>;
    active: boolean;
    onClick: () => void;
    children: ReactNode;
}

/** A button that shows or hides a part of the paper's card. */
export function PaperToggle({ icon: ToggleIcon, active, onClick, children }: PaperToggleProps) {
    return (
        <button type="button" aria-expanded={active} onClick={onClick} className={cn(shape, 'transition-colors', active ? 'bg-accent text-on-accent' : idle)}>
            <ToggleIcon className={iconClass} />
            {children}
        </button>
    );
}
