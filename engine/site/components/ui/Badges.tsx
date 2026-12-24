import { Fragment, type CSSProperties } from 'react';
import type { Badge } from '@/types/badge';

/** The colour is mixed with those of the theme, so that any colour is readable in light and dark. */
const colors: CSSProperties = {
    color: 'color-mix(in oklab, var(--badge) 40%, var(--foreground))',
    backgroundColor: 'color-mix(in oklab, var(--badge) 14%, var(--background))',
    borderColor: 'color-mix(in oklab, var(--badge) 45%, var(--background))',
};

export default function Badges({ badges, className }: { badges?: Badge[]; className?: string }) {
    if (!badges?.length) return null;

    return (
        <span className={className}>
            {badges.map(({ label, color = 'var(--accent)' }, index) => (
                <Fragment key={index}>
                    {index > 0 && ' '}
                    <span
                        className="inline-flex items-center align-middle my-0.5 mr-0.5 rounded border px-1.5 py-px text-xs font-medium"
                        style={{ ...colors, '--badge': color } as CSSProperties}
                    >
                        {label}
                    </span>
                </Fragment>
            ))}
        </span>
    );
}
