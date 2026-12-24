import Image from 'next/image';
import type { IconData } from '@/types/icon';
import { cn, withBasePath } from '@/lib/utils';

/** Draws an icon that src/lib/icons.ts has found. The class names set its size; Lucide icons take the colour of the text. */
export default function Icon({ icon, className }: { icon: IconData; className?: string }) {
    if (icon.type === 'image') {
        return <Image src={withBasePath(icon.src)} alt="" aria-hidden="true" width={24} height={24} className={cn('object-contain', className)} />;
    }

    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={className}
        >
            {icon.type === 'emoji' ? (
                <text x="12" y="12" fontSize="20" textAnchor="middle" dominantBaseline="central" fill="currentColor" stroke="none">{icon.text}</text>
            ) : (
                icon.shapes.map(([Shape, attributes], index) => <Shape key={index} {...attributes} />)
            )}
        </svg>
    );
}
