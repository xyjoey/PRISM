import Blocks from '@/components/blocks/Blocks';
import Profile from '@/components/home/Profile';
import Markdown from '@/components/ui/Markdown';
import { holds, shows } from '@/lib/origin';
import type { PageContent, ProfileData } from '@/types/blocks';

export interface HomeData {
  profile: ProfileData;
  /** Shows all pages below each other, each with an address such as "/#cv" */
  onePage: boolean;
  pages: PageContent[];
}

export default function HomePageClient({ profile, onePage, pages }: HomeData) {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 min-h-screen">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
        <div className="lg:col-span-1">
          <Profile {...profile} />
        </div>

        <div className="lg:col-span-2 space-y-8">
          {pages.map(({ id, title, description, blocks, from }) => (
            <section key={id} {...holds({ from })} id={onePage ? id : undefined} className="scroll-mt-24 space-y-8">
              {(title || description) && (
                <header className="animate-fade-up mb-4">
                  {title && <h2 {...shows({ from }, 'title')} className="text-2xl font-serif font-bold text-primary mb-4">{title}</h2>}
                  {description && <Markdown {...shows({ from }, 'description')} content={description} className="markdown-compact leading-relaxed text-neutral-600 dark:text-neutral-500 max-w-2xl" />}
                </header>
              )}
              <Blocks blocks={blocks} compact nested={Boolean(title)} />
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
