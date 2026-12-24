import { memo, useMemo, type ComponentProps, type ReactNode } from 'react';
import PostList from '@/components/blog/PostList';
import PostPage from '@/components/blog/PostPage';
import HomePageClient from '@/components/home/HomePageClient';
import Footer from '@/components/layout/Footer';
import Navigation from '@/components/layout/Navigation';
import DynamicPageClient from '@/components/pages/DynamicPageClient';
import PaperPage from '@/components/publications/PaperPage';
import { LocaleProvider } from '@/components/ui/LocaleProvider';
import { useLocale } from '@/lib/i18n/useLocale';
import { ThemeProvider } from '@/components/ui/ThemeProvider';
import type { LayoutData } from '@/lib/pageData';
import NotFound from './NotFound';
import { PageContext, type PageContextValue } from './page-context';

export type PageView =
  | { view: 'home'; props: ComponentProps<typeof HomePageClient> }
  | { view: 'page'; props: ComponentProps<typeof DynamicPageClient> }
  | { view: 'paper'; props: ComponentProps<typeof PaperPage> }
  | { view: 'post-list'; props: ComponentProps<typeof PostList> }
  | { view: 'post'; props: ComponentProps<typeof PostPage> }
  | { view: 'not-found'; props: null };

/** Everything the browser needs to draw one page. Each page carries its own copy. */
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
      return <NotFound />;
  }
});

/** Menu, page and footer in the language of the visitor */
function Layout({ layout, children }: { layout: LayoutData; children: ReactNode }) {
  const locale = useLocale();
  const { siteTitle, menu, footer } = layout.byLocale[locale] ?? layout.byLocale[layout.i18n.defaultLocale];

  return (
    <>
      <Navigation items={menu} siteTitle={siteTitle} onePage={layout.onePage} i18n={layout.i18n} />
      <main className="min-h-screen pt-16 lg:pt-20">{children}</main>
      <Footer {...footer} />
    </>
  );
}

interface AppProps extends Pick<PageContextValue, 'navigate' | 'prefetch'> {
  page: PageData;
}

export default function App({ page, navigate, prefetch }: AppProps) {
  const { path, root, layout, ...content } = page;
  const messages = useMemo(() => Object.fromEntries(Object.entries(layout.byLocale).map(([locale, own]) => [locale, own.messages])), [layout]);
  const context = useMemo(() => ({ path, root, navigate, prefetch }), [path, root, navigate, prefetch]);

  return (
    <PageContext.Provider value={context}>
      <ThemeProvider {...layout.theme}>
        <LocaleProvider config={layout.i18n} messages={messages}>
          <Layout layout={layout}>
            {/* The key starts each page afresh, entrance animation included */}
            <View key={path} {...content} />
          </Layout>
        </LocaleProvider>
      </ThemeProvider>
    </PageContext.Provider>
  );
}
