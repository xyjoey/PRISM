import Blocks from '@/components/blocks/Blocks';
import Markdown from '@/components/ui/Markdown';
import { holds, shows } from '@/lib/origin';
import { cn } from '@/lib/utils';
import type { PageContent } from '@/types/blocks';

export default function DynamicPageClient({ title, description, blocks, from }: PageContent) {
  // Long lines are hard to read
  const isText = blocks.every(({ type }) => type === 'markdown');

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12">
      <div {...holds({ from })} className={cn(isText && 'max-w-3xl mx-auto')}>
        {(title || description) && (
          <header className={cn('animate-fade-up', description ? 'mb-8' : 'mb-5')}>
            {title && <h1 {...shows({ from }, 'title')} className="text-4xl font-serif font-bold text-primary mb-4">{title}</h1>}
            {description && <Markdown {...shows({ from }, 'description')} content={description} className="markdown-compact leading-relaxed text-lg text-neutral-600 dark:text-neutral-500 max-w-2xl" />}
          </header>
        )}
        <Blocks blocks={blocks} />
      </div>
    </div>
  );
}
