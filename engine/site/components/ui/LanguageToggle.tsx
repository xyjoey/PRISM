import { useEffect, useRef, type MouseEvent } from 'react';
import { motion } from 'framer-motion';
import { LanguageIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import { opensElsewhere } from '@/Link';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/config';
import { cn } from '@/lib/utils';
import { toRelative, usePage } from '@/page-context';

function remember(locale: string) {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Some browsers allow no storage in private windows
  }
}

/** Links to the same page in the other languages. The menu opens without scripts, too. */
export default function LanguageToggle() {
  const { path, root, language, navigate } = usePage();
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const closeOutside = ({ target }: Event) => {
      if (!menu.current?.contains(target as Node)) menu.current?.removeAttribute('open');
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);

  if (!language.switcher) return null;

  const open = (event: MouseEvent<HTMLAnchorElement>, locale: string) => {
    const link = event.currentTarget;
    if (language.persist) remember(locale);
    // A place on the page, a search and filters stay as they are
    link.search = window.location.search;
    link.hash = window.location.hash;
    menu.current?.removeAttribute('open');
    if (!navigate || opensElsewhere(event, link)) return;

    event.preventDefault();
    navigate(new URL(link.href));
  };
  const current = language.all.find(({ locale }) => locale === language.locale)!;

  return (
    <details ref={menu} className="relative">
      <motion.summary
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className={cn(
          'flex list-none items-center justify-center gap-1 px-2 h-10 rounded-control-lg cursor-pointer select-none',
          'border border-neutral-200 bg-background hover:bg-neutral-50',
          'dark:bg-neutral-800 [&::-webkit-details-marker]:hidden',
          'transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50',
          'text-neutral-600 hover:text-primary'
        )}
        title={current.label}
      >
        <LanguageIcon className="h-4 w-4" />
        <span className="text-xs font-medium">{current.label}</span>
        <ChevronDownIcon className="h-3.5 w-3.5" />
      </motion.summary>

      <ul className="absolute right-0 z-50 mt-2 w-36 rounded-lg border border-neutral-200 bg-background py-1 shadow-lg dark:bg-neutral-800">
        {language.all.map(({ locale, label, folder }) => (
          <li key={locale}>
            <a
              href={toRelative(root, `/${folder}${path.slice(1)}`)}
              hrefLang={locale}
              lang={locale}
              aria-current={locale === language.locale ? 'true' : undefined}
              onClick={(event) => open(event, locale)}
              className={cn(
                'flex items-center justify-between px-3 py-2 text-sm transition-colors duration-200 hover:bg-neutral-50',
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
