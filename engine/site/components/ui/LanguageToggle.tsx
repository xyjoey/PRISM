import type { MouseEvent } from 'react';
import { LanguageIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import { opensElsewhere } from '@/Link';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/config';
import { remember } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { toRelative, usePage } from '@/page-context';
import { useMenu } from './useMenu';

/** Links to the same page in the other languages. The menu opens without scripts, too. */
export default function LanguageToggle() {
  const { path, root, language, navigate } = usePage();
  const menu = useMenu();

  if (!language.switcher) return null;

  const open = (event: MouseEvent<HTMLAnchorElement>, locale: string) => {
    const link = event.currentTarget;
    if (language.persist) remember(LOCALE_STORAGE_KEY, locale);
    // A place on the page, a search and filters stay as they are
    link.search = window.location.search;
    link.hash = window.location.hash;
    if (!navigate || opensElsewhere(event, link)) return;

    event.preventDefault();
    navigate(new URL(link.href));
  };
  const current = language.all.find(({ locale }) => locale === language.locale)!;

  return (
    <details ref={menu} className="menu relative shrink-0">
      <summary
        className={cn(
          'flex list-none items-center justify-center gap-1 min-w-10 sm:px-2 h-10 rounded-control-lg cursor-pointer select-none',
          'border border-neutral-200 bg-background hover:bg-neutral-50',
          'dark:bg-neutral-800 [&::-webkit-details-marker]:hidden',
          'transition duration-200 hover:scale-105 active:scale-95',
          'text-neutral-600 hover:text-primary'
        )}
        title={current.label}
      >
        <LanguageIcon className="h-4 w-4" />
        {/* On phones, the name of the website needs the room */}
        <span className="sr-only text-xs font-medium sm:not-sr-only">{current.label}</span>
        <ChevronDownIcon className="hidden h-3.5 w-3.5 sm:block" />
      </summary>

      <ul className="absolute right-0 z-50 mt-2 w-max min-w-36 max-h-[calc(100dvh-var(--spacing)*24)] overflow-y-auto overscroll-contain rounded-lg border border-neutral-200 bg-background py-1 shadow-lg dark:bg-neutral-800">
        {language.all.map(({ locale, label, folder }) => (
          <li key={locale}>
            <a
              href={toRelative(root, `/${folder}${path.slice(1)}`)}
              hrefLang={locale}
              lang={locale}
              aria-current={locale === language.locale ? 'true' : undefined}
              onClick={(event) => open(event, locale)}
              className={cn(
                'flex items-center justify-between gap-4 px-3 py-2 text-sm transition-colors duration-200 hover:bg-neutral-50',
                locale === language.locale ? 'text-accent bg-accent/10' : 'text-neutral-700'
              )}
            >
              <span>{label}</span>
              <span className="text-xs">{locale.toUpperCase()}</span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
