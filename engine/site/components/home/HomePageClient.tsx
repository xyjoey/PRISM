import Block from '@/components/blocks/Block';
import Profile from '@/components/home/Profile';
import Markdown from '@/components/ui/Markdown';
import { useLocale } from '@/lib/i18n/useLocale';
import type { PageContent, ProfileData } from '@/types/blocks';

export interface HomeData {
  profile: ProfileData;
  /** Shows all pages below each other, each with an address such as "/#cv" */
  onePage: boolean;
  pages: PageContent[];
}

interface HomePageClientProps {
  dataByLocale: Record<string, HomeData>;
  defaultLocale: string;
}

export default function HomePageClient({ dataByLocale, defaultLocale }: HomePageClientProps) {
  const locale = useLocale();
  const { profile, onePage, pages } = dataByLocale[locale] ?? dataByLocale[defaultLocale];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 bg-background min-h-screen">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
        <div className="lg:col-span-1">
          <Profile {...profile} />
        </div>

        <div className="lg:col-span-2 space-y-8">
          {pages.map(({ id, title, description, blocks }) => (
            <section key={id} id={onePage ? id : undefined} className="scroll-mt-24 space-y-8">
              {(title || description) && (
                <header className="animate-fade-up mb-4">
                  {title && <h2 className="text-2xl font-serif font-bold text-primary mb-4">{title}</h2>}
                  {description && <Markdown content={description} className="markdown-compact leading-relaxed text-neutral-600 dark:text-neutral-500 max-w-2xl" />}
                </header>
              )}
              {blocks.map((block, index) => <Block key={index} block={block} index={index} compact nested={Boolean(title)} />)}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
