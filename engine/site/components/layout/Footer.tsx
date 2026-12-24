import { InlineMarkdown } from '@/components/blocks/MarkdownText';
import ContentLink from '@/components/ui/ContentLink';
import Icon from '@/components/ui/Icon';
import { useMessages } from '@/lib/i18n/useMessages';
import type { FooterData } from '@/types/blocks';

export default function Footer({ text, links, lastUpdated, showPrism }: FooterData) {
  const messages = useMessages();
  if (!text && links.length === 0 && !lastUpdated && !showPrism) return null;

  return (
    <footer className="border-t border-neutral-200/50 bg-neutral-50/50 dark:bg-neutral-900/50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-3 text-xs text-neutral-500">
        {(text || links.length > 0) && (
          <div className="flex flex-col sm:flex-row justify-between items-center gap-x-6 gap-y-2 text-center sm:text-left">
            {text && <div>{text.trim().split('\n').map((line, index) => <p key={index}><InlineMarkdown>{line}</InlineMarkdown></p>)}</div>}
            {links.length > 0 && (
              <ul className="flex flex-wrap justify-center gap-x-4 gap-y-2">
                {links.map((link, index) => (
                  <li key={index}>
                    <ContentLink href={link.url} className="inline-flex items-center hover:text-accent transition-colors">
                      {link.icon && <Icon icon={link.icon} className="h-3.5 w-3.5 mr-1" />}
                      {link.label}
                    </ContentLink>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {(lastUpdated || showPrism) && (
          <div className="flex flex-col sm:flex-row justify-between items-center gap-2">
            <p>{lastUpdated && `${messages.footer.lastUpdated}: ${lastUpdated}`}</p>
            {showPrism && (
              <p className="flex items-center">
                <a href="https://github.com/xyjoey/PRISM" target="_blank" rel="noopener noreferrer">
                  {messages.footer.builtWithPrism}
                </a>
                <span className="ml-2">🚀</span>
              </p>
            )}
          </div>
        )}
      </div>
    </footer>
  );
}
