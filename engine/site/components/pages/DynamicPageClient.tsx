import Block from '@/components/blocks/Block';
import Markdown from '@/components/ui/Markdown';
import { cn } from '@/lib/utils';
import type { PageContent } from '@/types/blocks';

export default function DynamicPageClient({ title, description, blocks }: PageContent) {
  // Several lists cannot share one address
  const firstList = blocks.findIndex((block) => block.type === 'publications' && block.view === 'full');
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
        <div className="space-y-12">
          {blocks.map((block, index) => <Block key={index} block={block} index={index} keepsChoice={index === firstList} />)}
        </div>
      </div>
    </div>
  );
}
