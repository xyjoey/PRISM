import Badges from '@/components/ui/Badges';
import { holds, shows } from '@/lib/origin';
import { cn } from '@/lib/utils';
import type { ItemData } from '@/types/blocks';
import { ItemLinks, ItemSubtitle, ItemTitle } from './ItemParts';
import Markdown from '@/components/ui/Markdown';

export default function NewsList({ items }: { items: ItemData[] }) {
    return (
        // The longest date decides how much room all of them get
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
            {items.map((item, index) => {
                const { date, title, content, link, links, tags, badges } = item;
                return (
                    <div key={index} {...holds(item)} className="col-span-2 grid grid-cols-subgrid items-start">
                        {date && <span {...shows(item, 'date')} className="text-xs text-neutral-500 mt-1 min-w-16 max-w-36">{date}</span>}
                        <div className={cn('text-sm text-neutral-700 min-w-0', !date && 'col-span-2')}>
                            {title && <p {...shows(item, 'title')} className="font-medium text-primary"><ItemTitle title={title} link={link} /></p>}
                            {badges.length > 0 && <p {...shows(item, 'badges')}><Badges badges={badges} /></p>}
                            <ItemSubtitle item={item} />
                            {content && <Markdown {...shows(item, 'content')} content={content} className="markdown-compact" />}
                            {tags.length > 0 && <p {...shows(item, 'tags')} className="text-xs text-neutral-500 mt-1">{tags.join(' · ')}</p>}
                            <ItemLinks links={links} className="mt-2" />
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
