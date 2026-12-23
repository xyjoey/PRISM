import type { Metadata } from 'next';
import './globals.css';
import Navigation from '@/components/layout/Navigation';
import Footer from '@/components/layout/Footer';
import { ThemeProvider } from '@/components/ui/ThemeProvider';
import { LocaleProvider } from '@/components/ui/LocaleProvider';
import { buildLocaleBootstrapScript, themeBootstrapScript } from '@/lib/bootstrapScripts';
import { getConfig } from '@/lib/config';
import { getRuntimeI18nConfig } from '@/lib/i18n/config';
import { loadLayoutData } from '@/lib/pageData';
import { withBasePath } from '@/lib/utils';

export async function generateMetadata(): Promise<Metadata> {
  const config = getConfig();
  const runtimeI18n = getRuntimeI18nConfig(config.i18n);
  const openGraphLocale = runtimeI18n.defaultLocale === 'zh' ? 'zh_CN' : 'en_US';

  return {
    title: {
      default: config.site.title,
      template: `%s | ${config.site.title}`,
    },
    description: config.site.description,
    keywords: [config.author.name, 'PhD', 'Research', config.author.institution],
    authors: [{ name: config.author.name }],
    creator: config.author.name,
    publisher: config.author.name,
    icons: {
      icon: withBasePath(config.site.favicon),
    },
    openGraph: {
      type: 'website',
      locale: openGraphLocale,
      title: config.site.title,
      description: config.site.description,
      siteName: `${config.author.name}'s Academic Website`,
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { i18n, favicon, navigation, footer } = loadLayoutData();

  return (
    <html lang={i18n.defaultLocale} className="scroll-smooth" suppressHydrationWarning>
      <head>
        <link rel="icon" href={withBasePath(favicon)} type="image/svg+xml" />
        <script dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} />
        <script dangerouslySetInnerHTML={{ __html: buildLocaleBootstrapScript(i18n) }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>
          <LocaleProvider config={i18n}>
            <Navigation {...navigation} i18n={i18n} />
            <main className="min-h-screen pt-16 lg:pt-20">
              {children}
            </main>
            <Footer {...footer} defaultLocale={i18n.defaultLocale} />
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
