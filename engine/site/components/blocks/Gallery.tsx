import Image from '@/Image';
import ContentLink from '@/components/ui/ContentLink';
import { widthOf, type ItemWidth } from '@/lib/itemWidth';
import { holds, shows } from '@/lib/origin';
import { cn } from '@/lib/utils';
import type { ImageFit, ItemData } from '@/types/blocks';
import { ItemSubtitle } from './ItemParts';
import Markdown from '@/components/ui/Markdown';

interface GalleryProps {
    items: ItemData[];
    columns: number;
    imageFit: ImageFit;
}

/** A row has six parts, for halves and thirds. */
const spans: Record<ItemWidth, string> = { full: 'col-span-6', half: 'col-span-3', third: 'col-span-3 @xl:col-span-2' };

export default function Gallery({ items, columns, imageFit }: GalleryProps) {
    return (
        <div className="@container">
            <div className="grid grid-cols-6 gap-4">
                {items.map((item, index) => {
                    const { image, title, subtitle, date, place, content, link } = item;
                    const width = widthOf(item, columns);
                    // A picture with a row of its own keeps its shape
                    const isWhole = width === 'full';
                    const box = cn('block relative overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800', !isWhole && 'aspect-[4/3]');
                    const picture = (
                        <Image
                            src={image!}
                            alt={title ?? ''}
                            fill={!isWhole}
                            className={cn(isWhole ? 'w-full' : imageFit === 'contain' ? 'object-contain' : 'object-cover', link && 'transition-transform duration-300 hover:scale-105')}
                        />
                    );

                    return (
                        <figure key={index} {...holds(item)} className={spans[width]}>
                            {link ? <ContentLink href={link} {...shows(item, 'image')} className={box}>{picture}</ContentLink> : <div {...shows(item, 'image')} className={box}>{picture}</div>}
                            {(title || subtitle || date || place || content) && (
                                <figcaption className="mt-2 text-sm text-neutral-600 dark:text-neutral-500">
                                    {title && <span {...shows(item, 'title')} className="font-medium text-primary">{title}</span>}
                                    {date && <span {...shows(item, 'date')} className="text-neutral-500"> {date}</span>}
                                    <ItemSubtitle item={item} />
                                    {content && <span {...shows(item, 'content')} className="block"><Markdown inline content={content} /></span>}
                                </figcaption>
                            )}
                        </figure>
                    );
                })}
            </div>
        </div>
    );
}
