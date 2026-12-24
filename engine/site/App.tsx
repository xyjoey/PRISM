import { memo, useMemo, type ComponentProps } from 'react';
import HomePageClient from '@/components/home/HomePageClient';
import Footer from '@/components/layout/Footer';
import Navigation from '@/components/layout/Navigation';
import DynamicPageClient from '@/components/pages/DynamicPageClient';
import { LocaleProvider } from '@/components/ui/LocaleProvider';
import { ThemeProvider } from '@/components/ui/ThemeProvider';
import type { LayoutData } from '@/lib/pageData';
import NotFound from './NotFound';
import { PageContext, type PageContextValue } from './page-context';

export type PageView =
  | { view: 'home'; props: ComponentProps<typeof HomePageClient> }
  | { view: 'page'; props: ComponentProps<typeof DynamicPageClient> }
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
    case 'not-found':
      return <NotFound />;
  }
});

interface AppProps extends Pick<PageContextValue, 'navigate' | 'prefetch'> {
  page: PageData;
}

export default function App({ page, navigate, prefetch }: AppProps) {
  const { path, root, layout, ...content } = page;
  const context = useMemo(() => ({ path, root, navigate, prefetch }), [path, root, navigate, prefetch]);

  return (
    <PageContext.Provider value={context}>
      <ThemeProvider {...layout.theme}>
        <LocaleProvider config={layout.i18n}>
          <Navigation {...layout.navigation} i18n={layout.i18n} />
          <main className="min-h-screen pt-16 lg:pt-20">
            {/* The key starts each page afresh, entrance animation included */}
            <View key={path} {...content} />
          </main>
          <Footer {...layout.footer} defaultLocale={layout.i18n.defaultLocale} />
        </LocaleProvider>
      </ThemeProvider>
    </PageContext.Provider>
  );
}
