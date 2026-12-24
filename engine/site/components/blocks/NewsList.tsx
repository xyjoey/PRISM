import Badges from '@/components/ui/Badges';
import type { ItemData } from '@/types/blocks';
import { ItemLinks, ItemSubtitle, ItemTitle } from './ItemParts';
import { InlineMarkdown } from './MarkdownText';

export default function NewsList({ items }: { items: ItemData[] }) {
    return (
        <div className="space-y-3">
            {items.map(({ date, title, subtitle, place, content, link, links, tags, badges }, index) => (
                <div key={index} className="flex items-start space-x-3">
                    {date && <span className="text-xs text-neutral-500 mt-1 w-16 flex-shrink-0">{date}</span>}
                    <div className="text-sm text-neutral-700 min-w-0">
                        {title && <p className="font-medium text-primary"><ItemTitle title={title} link={link} /></p>}
                        {badges.length > 0 && <p><Badges badges={badges} /></p>}
                        <ItemSubtitle subtitle={subtitle} place={place} />
                        {content && <p><InlineMarkdown>{content}</InlineMarkdown></p>}
                        {tags.length > 0 && <p className="text-xs text-neutral-500 mt-1">{tags.join(' · ')}</p>}
                        <ItemLinks links={links} className="mt-2" />
                    </div>
                </div>
            ))}
        </div>
    );
}
