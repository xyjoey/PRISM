import Image from '@/Image';
import Badges from '@/components/ui/Badges';
import Icon from '@/components/ui/Icon';
import { cn } from '@/lib/utils';
import type { ItemData } from '@/types/blocks';
import { ItemLinks, ItemSubtitle, ItemTitle } from './ItemParts';
import Markdown from '@/components/ui/Markdown';

function Marker({ image, icon }: Pick<ItemData, 'image' | 'icon'>) {
    if (!image && !icon) return <span className="absolute left-0 top-2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-accent ring-4 ring-background" />;

    return (
        <span className={cn('absolute left-0 top-0 h-10 w-10 -translate-x-1/2 flex items-center justify-center overflow-hidden rounded-full border border-neutral-200 dark:border-neutral-800 text-accent', image ? 'bg-white' : 'bg-background')}>
            {image ? <Image src={image} alt="" width={40} height={40} className="h-full w-full object-contain p-1" /> : <Icon icon={icon!} className="h-5 w-5" />}
        </span>
    );
}

/** Steps with a period, such as education and positions, along a line. */
export default function Timeline({ items }: { items: ItemData[] }) {
    const hasPictures = items.some(({ image, icon }) => image || icon);

    return (
        <ol className={cn('relative space-y-8', hasPictures ? 'ml-5' : 'ml-1.5')}>
            {items.map(({ title, subtitle, date, place, content, image, icon, link, links, tags, badges }, index) => (
                <li
                    key={index}
                    className={cn(
                        'relative',
                        hasPictures ? 'pl-9' : 'pl-6',
                        // The line runs from one step to the next and ends at the last one
                        index < items.length - 1 && 'before:absolute before:left-0 before:top-2 before:-bottom-10 before:w-px before:-translate-x-1/2 before:bg-neutral-200 dark:before:bg-neutral-800',
                    )}
                >
                    <Marker image={image} icon={icon} />
                    <div className="flex flex-col-reverse sm:flex-row sm:items-baseline sm:justify-between gap-x-4">
                        {(title || badges.length > 0) && <h3 className="text-lg font-semibold text-primary"><ItemTitle title={title} link={link} /> <Badges badges={badges} className="ml-1" /></h3>}
                        {date && <span className="text-sm text-neutral-500 font-medium sm:shrink-0">{date}</span>}
                    </div>
                    <ItemSubtitle subtitle={subtitle} place={place} className="text-sm" />
                    {content && <Markdown content={content} className="markdown-compact leading-relaxed text-sm text-neutral-600 dark:text-neutral-500 mt-2" />}
                    {tags.length > 0 && <p className="text-xs text-neutral-500 mt-2">{tags.join(' · ')}</p>}
                    <ItemLinks links={links} className="mt-3" />
                </li>
            ))}
        </ol>
    );
}
