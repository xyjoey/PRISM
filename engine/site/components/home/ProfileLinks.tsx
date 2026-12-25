import { useCallback, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Pin } from 'lucide-react';
import ContentLink from '@/components/ui/ContentLink';
import Icon from '@/components/ui/Icon';
import { useMessages } from '@/lib/i18n/useMessages';
import { shows } from '@/lib/origin';
import { cn } from '@/lib/utils';
import type { ProfileLink } from '@/types/blocks';

const idle = 'text-neutral-600 dark:text-neutral-500 hover:text-accent';
/** Between a bubble and the edge of the window */
const MARGIN = 8;

/** The icon, or the name of the link if it has none. */
function Sign({ link }: { link: ProfileLink }) {
    return link.icon ? <Icon icon={link.icon} className="h-5 w-5" /> : <span className="block text-center text-sm font-medium [overflow-wrap:anywhere]">{link.label}</span>;
}

/** Browsers only offer the clipboard on pages with https. */
function CopyButton({ text }: { text: string }) {
    const messages = useMessages();
    const [copied, setCopied] = useState(false);

    return (
        <button
            type="button"
            onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})}
            className="bg-(--bubble-button) hover:bg-(--bubble-button-hover) text-(--on-bubble-button) px-3 py-1 rounded-md text-xs font-medium transition-colors duration-200"
        >
            {copied ? messages.common.copied : messages.common.copyToClipboard}
        </button>
    );
}

interface BubbleProps {
    link: ProfileLink;
    pinned: boolean;
}

/** What a link says about itself, such as an address, with a button to open or copy it. */
function Bubble({ link: { label, heading = label, detail = [], url, icon, action }, pinned }: BubbleProps) {
    const messages = useMessages();
    // How far the bubble moves to the side to stay in the window
    const [shift, setShift] = useState(0);
    const measure = useCallback((bubble: HTMLDivElement | null) => {
        if (!bubble) return;
        const icon = bubble.parentElement!.getBoundingClientRect();
        const left = icon.left + (icon.width - bubble.offsetWidth) / 2;
        const right = document.documentElement.clientWidth - left - bubble.offsetWidth;
        setShift(Math.max(MARGIN - left, 0) || Math.min(right - MARGIN, 0));
    }, []);

    return (
        // The invisible strip below it leaves no gap for the mouse on its way from the icon
        <motion.div
            ref={measure}
            style={{ marginLeft: shift }}
            initial={{ opacity: 0, y: 10, scale: 0.8 }}
            animate={{ opacity: 1, y: -10, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.8 }}
            className="absolute top-0 left-1/2 transform -translate-x-1/2 -translate-y-full z-20 bg-(--bubble) text-(--on-bubble) px-4 py-3 rounded-lg text-sm font-medium shadow-lg w-max max-w-[calc(100vw-2rem)] text-center after:absolute after:top-full after:inset-x-0 after:h-3"
        >
            <div className="flex items-center justify-center space-x-2 mb-1">
                <p className="font-semibold">{heading}</p>
                {!pinned && (
                    <div className="flex items-center space-x-0.5 text-xs opacity-50">
                        <Pin className="h-2.5 w-2.5" />
                        <span className="hidden sm:inline">{messages.profile.click}</span>
                    </div>
                )}
            </div>
            {detail.map((line, index) => <p key={index} className="break-words">{line}</p>)}
            <div className="mt-2">
                {url ? (
                    <ContentLink
                        href={url}
                        className="inline-flex items-center justify-center space-x-2 bg-(--bubble-button) hover:bg-(--bubble-button-hover) text-(--on-bubble-button) px-3 py-1 rounded-md text-xs font-medium transition-colors duration-200"
                    >
                        {icon && <Icon icon={icon} className="h-4 w-4" />}
                        <span>{action ?? messages.profile.open}</span>
                    </ContentLink>
                ) : !action && navigator.clipboard && <CopyButton text={detail.join('\n')} />}
            </div>
            <div style={{ marginLeft: -shift }} className="absolute top-full left-1/2 transform -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-(--bubble)" />
        </motion.div>
    );
}

/** The row of icons under the name. Those that have something to say show it on hover, and keep it open after a click. */
export default function ProfileLinks({ links }: { links: ProfileLink[] }) {
    const [hovered, setHovered] = useState<number | null>(null);
    const [pinned, setPinned] = useState<number | null>(null);

    if (links.length === 0) return null;

    return (
        <div
            // As far apart as one row allows
            style={{ columnGap: `clamp(0.125rem, calc((100% - ${links.length} * var(--spacing) * 9) / ${links.length}), 1rem)` }}
            className="flex flex-wrap items-center justify-center gap-y-2 mb-6 relative"
            onKeyDown={(event) => event.key === 'Escape' && setPinned(null)}
        >
            {links.map((link, index) => {
                if (!link.detail && link.url) {
                    return (
                        <ContentLink key={index} {...shows(link)} href={link.url} aria-label={link.label} title={link.label} className={cn('p-2 transition-colors duration-200', idle)}>
                            <Sign link={link} />
                        </ContentLink>
                    );
                }

                const isPinned = pinned === index;
                const isOpen = (hovered ?? pinned) === index;

                return (
                    <div key={index} {...shows(link)} className="relative" onMouseEnter={() => setHovered(index)} onMouseLeave={() => setHovered(null)}>
                        <button
                            {...shows(link)}
                            type="button"
                            onClick={() => {
                                setPinned(isPinned ? null : index);
                                setHovered(null);
                            }}
                            className={cn('block p-2 transition-colors duration-200', isPinned ? 'text-accent' : idle)}
                            aria-label={link.label}
                            aria-expanded={isOpen}
                        >
                            <Sign link={link} />
                        </button>
                        <AnimatePresence>{isOpen && <Bubble link={link} pinned={isPinned} />}</AnimatePresence>
                    </div>
                );
            })}
        </div>
    );
}
