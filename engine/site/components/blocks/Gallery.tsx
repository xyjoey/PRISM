import Image from '@/Image';
import ContentLink from '@/components/ui/ContentLink';
import { cn } from '@/lib/utils';
import type { ImageFit, ItemData } from '@/types/blocks';
import { ItemSubtitle } from './ItemParts';
import { InlineMarkdown } from './MarkdownText';

interface GalleryProps {
    items: ItemData[];
    columns: number;
    imageFit: ImageFit;
}

const grids = ['', 'grid-cols-2', 'grid-cols-2 sm:grid-cols-3'];

export default function Gallery({ items, columns, imageFit }: GalleryProps) {
    return (
        <div className={cn('grid gap-4', grids[columns - 1])}>
            {items.map(({ image, title, subtitle, date, place, content, link }, index) => {
                // A single picture in a row keeps its own shape
                const box = cn('block relative overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800', columns > 1 && 'aspect-[4/3]');
                const picture = (
                    <Image
                        src={image!}
                        alt={title ?? ''}
                        fill={columns > 1}
                        className={cn(columns === 1 ? 'w-full' : imageFit === 'contain' ? 'object-contain' : 'object-cover', link && 'transition-transform duration-300 hover:scale-105')}
                    />
                );

                return (
                    <figure key={index}>
                        {link ? <ContentLink href={link} className={box}>{picture}</ContentLink> : <div className={box}>{picture}</div>}
                        {(title || subtitle || date || place || content) && (
                            <figcaption className="mt-2 text-sm text-neutral-600 dark:text-neutral-500">
                                {title && <span className="font-medium text-primary">{title}</span>}
                                {date && <span className="text-neutral-500"> {date}</span>}
                                <ItemSubtitle subtitle={subtitle} place={place} />
                                {content && <span className="block"><InlineMarkdown>{content}</InlineMarkdown></span>}
                            </figcaption>
                        )}
                    </figure>
                );
            })}
        </div>
    );
}
