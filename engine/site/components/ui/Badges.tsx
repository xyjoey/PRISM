import { Fragment, type CSSProperties } from 'react';
import type { Badge } from '@/types/badge';

/** The letters take on some of the colour of the text, so that any colour is readable in light and dark. The rest lets the card or page shine through. */
const colors: CSSProperties = {
    color: 'color-mix(in oklab, var(--badge) 40%, var(--foreground))',
    backgroundColor: 'color-mix(in oklab, var(--badge) 14%, transparent)',
    borderColor: 'color-mix(in oklab, var(--badge) 45%, transparent)',
};

export default function Badges({ badges, className }: { badges?: Badge[]; className?: string }) {
    if (!badges?.length) return null;

    return (
        <span className={className}>
            {badges.map(({ label, color = 'var(--accent)' }, index) => (
                <Fragment key={index}>
                    {index > 0 && ' '}
                    <span
                        className="inline-flex items-center align-middle my-0.5 mr-0.5 rounded border px-1.5 py-px text-xs font-medium wrap-anywhere"
                        style={{ ...colors, '--badge': color } as CSSProperties}
                    >
                        {label}
                    </span>
                </Fragment>
            ))}
        </span>
    );
}
