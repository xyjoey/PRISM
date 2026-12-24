import Badges from '@/components/ui/Badges';
import { holds, shows } from '@/lib/origin';
import type { ItemData } from '@/types/blocks';
import { ItemLinks, ItemSubtitle, ItemTitle } from './ItemParts';
import Markdown from '@/components/ui/Markdown';

export default function NewsList({ items }: { items: ItemData[] }) {
    return (
        <div className="space-y-3">
            {items.map((item, index) => {
                const { date, title, content, link, links, tags, badges } = item;
                return (
                    <div key={index} {...holds(item)} className="flex items-start space-x-3">
                        {date && <span {...shows(item, 'date')} className="text-xs text-neutral-500 mt-1 w-16 flex-shrink-0">{date}</span>}
                        <div className="text-sm text-neutral-700 min-w-0">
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
