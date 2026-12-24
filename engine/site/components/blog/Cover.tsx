import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Image from '@/Image';
import { cn } from '@/lib/utils';

interface CoverProps {
    src: string;
    className: string;
    style?: CSSProperties;
    /** The whole picture, and not a part that fills the frame */
    whole?: boolean;
    priority?: boolean;
}

/** The picture of a post in a frame, which disappears if the picture cannot be loaded. */
export default function Cover({ src, className, style, whole, priority }: CoverProps) {
    const frame = useRef<HTMLSpanElement>(null);
    const [isMissing, setIsMissing] = useState(false);

    useEffect(() => {
        // Pictures can fail before React has started
        const image = frame.current?.querySelector('img');
        if (image?.complete) image.decode().catch(() => setIsMissing(true));
    }, []);

    if (isMissing) return null;
    return (
        <span ref={frame} style={style} className={cn('blog-cover', className)}>
            <Image src={src} alt="" priority={priority} className={whole ? 'object-contain' : 'object-cover'} onErrorCapture={() => setIsMissing(true)} />
        </span>
    );
}
