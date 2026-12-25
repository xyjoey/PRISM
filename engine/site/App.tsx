import { memo, useMemo, type ComponentProps } from 'react';
import PostList from '@/components/blog/PostList';
import PostPage from '@/components/blog/PostPage';
import HomePageClient from '@/components/home/HomePageClient';
import Footer from '@/components/layout/Footer';
import Navigation from '@/components/layout/Navigation';
import DynamicPageClient from '@/components/pages/DynamicPageClient';
import PaperPage from '@/components/publications/PaperPage';
import { ThemeProvider } from '@/components/ui/ThemeProvider';
import { getMessages } from '@/lib/i18n/messages';
import { MessagesContext } from '@/lib/i18n/useMessages';
import type { LayoutData } from '@/lib/pageData';
import NotFound from './NotFound';
import { PageContext, type PageContextValue } from './page-context';

export type PageView =
  | { view: 'home'; props: ComponentProps<typeof HomePageClient> }
  | { view: 'page'; props: ComponentProps<typeof DynamicPageClient> }
  | { view: 'paper'; props: ComponentProps<typeof PaperPage> }
  | { view: 'post-list'; props: ComponentProps<typeof PostList> }
  | { view: 'post'; props: ComponentProps<typeof PostPage> }
  | { view: 'not-found'; props: ComponentProps<typeof NotFound> };

/** Everything the browser needs to draw one page in one language. Each page carries its own copy. */
export type PageData = PageView & {
  path: string;
  root: string;
  layout: LayoutData;
};

/** Stays as it is while the props are the same, because drawing it again would load its pictures again. */
const View = memo(function View(page: PageView) {
  switch (page.view) {
    case 'home':
      return <HomePageClient {...page.props} />;
    case 'page':
      return <DynamicPageClient {...page.props} />;
    case 'paper':
      return <PaperPage {...page.props} />;
    case 'post-list':
      return <PostList {...page.props} />;
    case 'post':
      return <PostPage {...page.props} />;
    case 'not-found':
      return <NotFound {...page.props} />;
  }
});

export interface AppProps extends Pick<PageContextValue, 'navigate' | 'prefetch'> {
  page: PageData;
  /** Whether visitors come back to the page, or come from another list of the same blog */
  arrival?: 'back' | 'near' | 'near back';
}

export default function App({ page, arrival, navigate, prefetch }: AppProps) {
  const { path, root, layout, ...content } = page;
  const { language, siteTitle, titleOrigin, menu, footer, onePage, messages } = layout;
  const context = useMemo(() => ({ path, root, language, navigate, prefetch }), [path, root, language, navigate, prefetch]);

  const words = messages ?? getMessages(language.locale);

  return (
    <PageContext.Provider value={context}>
      <ThemeProvider {...layout.theme}>
        <MessagesContext.Provider value={words}>
          <a href="#main-content" className="fixed left-4 top-4 z-60 rounded-md bg-background px-4 py-2 font-medium text-accent shadow-lg not-focus:-translate-y-20 print:hidden">{words.navigation.skipToContent}</a>
          <Navigation items={menu} siteTitle={siteTitle} titleOrigin={titleOrigin} onePage={onePage} />
          <main id="main-content" data-arrival={arrival} className="min-h-screen pt-16 lg:pt-20">
            {/* The key starts each page afresh, entrance animation included. The same page in another language only changes its words, and the one for unknown addresses finds out later where it is. */}
            <View key={content.view === 'not-found' ? content.view : path} {...content} />
          </main>
          <Footer {...footer} />
        </MessagesContext.Provider>
      </ThemeProvider>
    </PageContext.Provider>
  );
}
