import Markdown from '@/components/ui/Markdown';
import ContentLink from '@/components/ui/ContentLink';
import Icon from '@/components/ui/Icon';
import { useLocale, useSigns } from '@/lib/i18n/useLocale';
import { useMessages } from '@/lib/i18n/useMessages';
import { holds, shows } from '@/lib/origin';
import type { FooterData } from '@/types/blocks';

export default function Footer({ text, links, lastUpdated, madeOn, settings, from }: FooterData) {
  const messages = useMessages();
  const locale = useLocale();
  const signs = useSigns();

  return (
    <footer {...holds(settings)} className="border-t border-neutral-200/50 bg-neutral-50/50 dark:bg-neutral-900/50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-3 text-xs text-neutral-500">
        {(text.length > 0 || links.length > 0) && (
          <div className="flex flex-col sm:flex-row justify-between items-center gap-x-6 gap-y-2 text-center sm:text-left">
            {text.length > 0 && <div {...shows({ from }, 'footer', 'text')} className="sm:shrink-4 wrap-anywhere">{text.map((line, index) => <p key={index}><Markdown inline content={line} /></p>)}</div>}
            {links.length > 0 && (
              <ul className="flex flex-wrap justify-center sm:justify-end gap-x-4 gap-y-2">
                {links.map((link, index) => (
                  <li key={index}>
                    <ContentLink {...shows(link)} href={link.url} className="inline-flex items-center hover:text-accent transition-colors">
                      {link.icon && <Icon icon={link.icon} className="h-3.5 w-3.5 mr-1" />}
                      {link.label}
                    </ContentLink>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div className="flex flex-col sm:flex-row justify-between items-center gap-2">
          {(lastUpdated || madeOn) && (
            <p {...shows({ from }, 'site', 'last_updated')}>
              {`${messages.footer.lastUpdated}${signs.colon}`}
              {lastUpdated ?? <time data-made>{madeOn}</time>}
            </p>
          )}
          {/* Every website shows this line, so it is not one of the texts that owners can change */}
          <p className="flex items-center sm:ml-auto">
            <a href="https://github.com/xyjoey/PRISM" target="_blank" rel="noopener noreferrer">
              {locale.startsWith('zh') ? '由 PRISM 构建' : 'Built with PRISM'}
            </a>
            <span className="ml-2">🚀</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
