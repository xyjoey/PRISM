import { useState, useEffect, useRef, useCallback, type RefObject } from 'react';
import Link from '@/Link';
import { isPagePath, usePage } from '@/page-context';
import { motion } from 'framer-motion';
import { Bars3Icon, XMarkIcon } from '@heroicons/react/24/outline';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import LanguageToggle from '@/components/ui/LanguageToggle';
import ContentLink from '@/components/ui/ContentLink';
import Icon from '@/components/ui/Icon';
import { useMenu } from '@/components/ui/useMenu';
import { useMessages } from '@/lib/i18n/useMessages';
import { shows, type HasOrigin } from '@/lib/origin';
import type { MenuItem } from '@/types/blocks';

interface NavigationProps {
  items: MenuItem[];
  siteTitle: string;
  titleOrigin?: HasOrigin;
  /** The menu leads to places on the home page */
  onePage: boolean;
}

interface MenuProps {
  items: MenuItem[];
  isActive: (item: MenuItem) => boolean;
  onChoose: (item: MenuItem) => void;
}

/** Whether a menu entry leads to the page that is shown, or to one below it, such as "/blog/first-post/". */
function leadsTo(href: string, pathname: string): boolean {
  const path = href.replace(/[?#].*$/, '').replace(/\/$/, '');
  return isPagePath(href) && !href.includes('#') && (path === '' ? pathname === '/' : `${pathname}/`.startsWith(`${path}/`));
}

function MenuText({ item }: { item: MenuItem }) {
  return (
    <>
      {item.icon && <Icon icon={item.icon} className="inline-block h-4 w-4 mr-1.5 -mt-0.5" />}
      {item.title}
    </>
  );
}

/** On phones, a name of more letters than this is smaller and may take three lines. */
const LONG_TITLE = 20;

/** Folds the menu up where the title, the entries and the buttons have no room next to each other. Small windows always have it folded. */
function foldMenu(nav: HTMLElement) {
  const title = nav.querySelector('a')!;
  const last = nav.querySelector<HTMLElement>('[data-nav-href]:last-child');
  nav.removeAttribute('data-folded');
  const isCut = title.scrollHeight > title.clientHeight * 1.25;
  const isWrapped = last !== null && last.offsetTop >= last.offsetHeight;
  nav.toggleAttribute('data-folded', isCut || isWrapped);
}

/** The entries next to each other, with a mark that moves to the one under the mouse. */
function WideMenu({ items, isActive, onChoose, nav }: MenuProps & { nav: RefObject<HTMLElement | null> }) {
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<{ left: number; width: number; top: number; height: number } | null>(null);
  const activeHref = items.find(isActive)?.href ?? null;
  const markedHref = hoveredHref ?? activeHref;

  const measureMark = useCallback(() => {
    const entry = markedHref && container.current?.querySelector<HTMLElement>(`[data-nav-href="${CSS.escape(markedHref)}"]`);
    // Without a width, the menu is folded
    setMark(entry && entry.offsetWidth ? { left: entry.offsetLeft, width: entry.offsetWidth, top: entry.offsetTop, height: entry.offsetHeight } : null);
  }, [markedHref]);

  // The language, the font and the window change how wide everything is
  useEffect(() => {
    let frame = 0;
    // In the next frame, because measuring here can change sizes again
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        foldMenu(nav.current!);
        measureMark();
      });
    });
    for (const element of [nav.current!, nav.current!.querySelector('a')!, container.current!]) observer.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [nav, items, measureMark]);

  return (
    <div
      ref={container}
      className="relative hidden lg:flex group-data-folded/nav:hidden flex-wrap items-baseline gap-x-1 ml-7"
      onMouseLeave={() => setHoveredHref(null)}
    >
      {mark && (
        <motion.div
          className={cn('absolute menu-mark pointer-events-none', hoveredHref && hoveredHref !== activeHref && 'opacity-70')}
          initial={false}
          animate={mark}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
        />
      )}
      {items.map((item, index) => (
        <ContentLink
          key={index}
          href={item.href}
          data-nav-href={item.href}
          prefetch
          aria-current={isActive(item) ? 'page' : undefined}
          onClick={() => onChoose(item)}
          onMouseEnter={() => setHoveredHref(item.href)}
          className={cn(
            'relative px-3 py-2 text-sm font-medium whitespace-nowrap rounded-control-lg transition-colors duration-150',
            isActive(item) || hoveredHref === item.href ? 'text-primary' : 'text-neutral-600'
          )}
        >
          <MenuText item={item} />
        </ContentLink>
      ))}
    </div>
  );
}

/** The entries below each other, behind a button. They cover the width of a small window, and are a box below the button in a large one. */
function FoldedMenu({ items, isActive, onChoose }: MenuProps) {
  const messages = useMessages().navigation;

  return (
    <details ref={useMenu()} className="menu group lg:relative lg:hidden group-data-folded/nav:block">
      <summary
        aria-label={messages.openMainMenu}
        className="flex list-none cursor-pointer p-2 rounded-md text-neutral-600 hover:text-primary hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors duration-200 [&::-webkit-details-marker]:hidden"
      >
        <Bars3Icon className="h-6 w-6 group-open:hidden" aria-hidden="true" />
        <XMarkIcon className="hidden h-6 w-6 group-open:block" aria-hidden="true" />
      </summary>
      <div
        className={cn(
          'absolute inset-x-0 top-full max-h-[calc(100dvh-100%)] overflow-y-auto overscroll-contain px-2 pt-2 pb-3 sm:px-3 space-y-1 bg-background border-b border-neutral-200/50 shadow-lg',
          'lg:left-auto lg:w-72 lg:mt-2 lg:max-h-[calc(100dvh-var(--spacing)*24)] lg:p-2 lg:rounded-lg lg:border lg:border-neutral-200'
        )}
      >
        {items.map((item, index) => (
          <ContentLink
            key={index}
            href={item.href}
            prefetch
            aria-current={isActive(item) ? 'page' : undefined}
            onClick={() => onChoose(item)}
            className={cn(
              'block px-3 py-2 rounded-md text-base font-medium transition-all duration-200',
              isActive(item)
                ? 'text-primary bg-(--menu-mark)'
                : 'text-neutral-600 hover:text-primary hover:bg-neutral-50'
            )}
          >
            <MenuText item={item} />
          </ContentLink>
        ))}
      </div>
    </details>
  );
}

export default function Navigation({ items, siteTitle, titleOrigin, onePage }: NavigationProps) {
  const { path: pathname } = usePage();
  const [scrolled, setScrolled] = useState(false);
  const [activeHash, setActiveHash] = useState('');
  const messages = useMessages().navigation;
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);

    // The browser can have scrolled already
    handleScroll();
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const visibleSections = useRef(new Set<string>());

  useEffect(() => {
    if (onePage) {
      setActiveHash(window.location.hash);
      const handleHashChange = () => setActiveHash(window.location.hash);
      window.addEventListener('hashchange', handleHashChange);

      visibleSections.current.clear();

      const observerCallback = (entries: IntersectionObserverEntry[]) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            visibleSections.current.add(entry.target.id);
          } else {
            visibleSections.current.delete(entry.target.id);
          }
        });

        const firstVisible = items.find(({ page }) => page && visibleSections.current.has(page));
        if (firstVisible) setActiveHash(firstVisible.href.slice(1));
      };

      const observerOptions = {
        root: null,
        rootMargin: '-20% 0px -60% 0px',
        threshold: 0,
      };

      const observer = new IntersectionObserver(observerCallback, observerOptions);

      items.forEach(({ page }) => {
        const element = page && document.getElementById(page);
        if (element) observer.observe(element);
      });

      return () => {
        window.removeEventListener('hashchange', handleHashChange);
        observer.disconnect();
      };
    }
  }, [onePage, items, pathname]);

  const menu: MenuProps = {
    items,
    isActive: ({ href, page }) => (page && pathname === '/' ? `/${activeHash}` === href : leadsTo(href, pathname)),
    onChoose: ({ href, page }) => page && setActiveHash(href.slice(1)),
  };

  return (
    <nav ref={nav} aria-label={messages.mainMenu} className="group/nav fixed top-0 left-0 right-0 z-50">
      <div
        className={cn(
          'animate-slide-down transition-all duration-300 ease-out',
          scrolled
            ? 'bg-background/85 backdrop-blur-xl border-b border-neutral-200/60 shadow-bar'
            : 'bg-transparent'
        )}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 lg:gap-3 h-16 lg:h-20">
            {/* Where room is short, the title takes two lines before the menu does */}
            <div className="mr-auto min-w-0 lg:min-w-min group-data-folded/nav:min-w-0 shrink-99999">
              <Link
                {...shows(titleOrigin)}
                href="/"
                className={cn(
                  'line-clamp-2 text-xl leading-tight lg:text-2xl font-serif font-semibold text-primary hover:text-accent hover:scale-105 active:scale-95 transition duration-200',
                  siteTitle.length > LONG_TITLE && 'max-sm:line-clamp-3 max-sm:text-base',
                )}
              >
                {siteTitle}
              </Link>
            </div>
            <WideMenu {...menu} nav={nav} />
            <LanguageToggle />
            <ThemeToggle />
            {items.length > 0 && <FoldedMenu {...menu} />}
          </div>
        </div>
      </div>
    </nav>
  );
}
