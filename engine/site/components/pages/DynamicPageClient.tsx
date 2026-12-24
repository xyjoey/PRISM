import Blocks from '@/components/blocks/Blocks';
import Markdown from '@/components/ui/Markdown';
import { cn } from '@/lib/utils';
import type { PageContent } from '@/types/blocks';

export default function DynamicPageClient({ title, description, blocks }: PageContent) {
  // Long lines are hard to read
  const isText = blocks.every(({ type }) => type === 'markdown');

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className={cn(isText && 'max-w-3xl mx-auto')}>
        {(title || description) && (
          <header className="animate-fade-up mb-8">
            {title && <h1 className="text-4xl font-serif font-bold text-primary mb-4">{title}</h1>}
            {description && <Markdown content={description} className="markdown-compact leading-relaxed text-lg text-neutral-600 dark:text-neutral-500 max-w-2xl" />}
          </header>
        )}
        <Blocks blocks={blocks} />
      </div>
    </div>
  );
}
