import { useState, useEffect, useRef, useCallback } from 'react';
import Link from '@/Link';
import { isPagePath, usePage } from '@/page-context';
import { motion, AnimatePresence } from 'framer-motion';
import { Disclosure } from '@headlessui/react';
import { Bars3Icon, XMarkIcon } from '@heroicons/react/24/outline';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import LanguageToggle from '@/components/ui/LanguageToggle';
import ContentLink from '@/components/ui/ContentLink';
import Icon from '@/components/ui/Icon';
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

export default function Navigation({ items, siteTitle, titleOrigin, onePage }: NavigationProps) {
  const { path: pathname } = usePage();
  const [scrolled, setScrolled] = useState(false);
  const [activeHash, setActiveHash] = useState('');
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const messages = useMessages();
  const navContainerRef = useRef<HTMLDivElement>(null);
  const [indicatorStyle, setIndicatorStyle] = useState<{
    left: number;
    width: number;
    top: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    const handleScroll = () => {
      const isScrolled = window.scrollY > 20;
      setScrolled(isScrolled);
    };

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

  const isActive = ({ href, page }: MenuItem) => (page && pathname === '/' ? `/${activeHash}` === href : leadsTo(href, pathname));
  const activeHref = items.find(isActive)?.href ?? null;
  const indicatorHref = hoveredHref ?? activeHref;

  const measureIndicator = useCallback(() => {
    const container = navContainerRef.current;
    if (!container || !indicatorHref) {
      setIndicatorStyle(null);
      return;
    }
    const el = container.querySelector<HTMLElement>(
      `[data-nav-href="${CSS.escape(indicatorHref)}"]`
    );
    // Without a width, the menu is hidden, as on phones
    if (!el?.offsetWidth) {
      setIndicatorStyle(null);
      return;
    }
    setIndicatorStyle({
      left: el.offsetLeft,
      width: el.offsetWidth,
      top: el.offsetTop,
      height: el.offsetHeight,
    });
  }, [indicatorHref]);

  // The language, the font and the window change how wide the entries are
  useEffect(() => {
    let frame = 0;
    // In the next frame, because measuring here can change sizes again
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measureIndicator);
    });
    observer.observe(navContainerRef.current!);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [measureIndicator]);

  return (
    <Disclosure as="nav" className="fixed top-0 left-0 right-0 z-50">
      {({ open }) => (
        <>
          <div
            className={cn(
              'animate-slide-down transition-all duration-300 ease-out',
              scrolled
                ? 'bg-background/85 backdrop-blur-xl border-b border-neutral-200/60 shadow-bar'
                : 'bg-transparent'
            )}
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex justify-between items-center h-16 lg:h-20">
                <motion.div
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="min-w-0 lg:shrink-0"
                >
                  <Link
                    {...shows(titleOrigin)}
                    href="/"
                    className="line-clamp-2 text-xl leading-tight lg:text-2xl font-serif font-semibold text-primary hover:text-accent transition-colors duration-200"
                  >
                    {siteTitle}
                  </Link>
                </motion.div>

                <div className="hidden lg:block">
                  <div className="ml-10 flex items-center space-x-3">
                    <div
                      ref={navContainerRef}
                      className="relative flex items-baseline space-x-1"
                      onMouseLeave={() => setHoveredHref(null)}
                    >
                      {indicatorStyle && (
                        <motion.div
                          className={cn(
                            'absolute menu-mark pointer-events-none',
                            hoveredHref && hoveredHref !== activeHref && 'opacity-70'
                          )}
                          initial={false}
                          animate={{
                            left: indicatorStyle.left,
                            width: indicatorStyle.width,
                            top: indicatorStyle.top,
                            height: indicatorStyle.height,
                          }}
                          transition={{
                            type: 'spring',
                            stiffness: 400,
                            damping: 28,
                          }}
                        />
                      )}
                      {items.map((item, index) => {
                        const { href } = item;

                        return (
                          <ContentLink
                            key={index}
                            href={href}
                            data-nav-href={href}
                            prefetch
                            onClick={() => item.page && setActiveHash(href.slice(1))}
                            onMouseEnter={() => setHoveredHref(href)}
                            className={cn(
                              'relative px-3 py-2 text-sm font-medium rounded-control-lg transition-colors duration-150',
                              isActive(item) || hoveredHref === href ? 'text-primary' : 'text-neutral-600'
                            )}
                          >
                            <MenuText item={item} />
                          </ContentLink>
                        );
                      })}
                    </div>
                    <LanguageToggle />
                    <ThemeToggle />
                  </div>
                </div>

                <div className="lg:hidden shrink-0 flex items-center space-x-2 ml-3">
                  <LanguageToggle />
                  <ThemeToggle />
                  <Disclosure.Button className="inline-flex items-center justify-center p-2 rounded-md text-neutral-600 hover:text-primary hover:bg-neutral-100 dark:hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-accent transition-colors duration-200">
                    <span className="sr-only">{messages.navigation.openMainMenu}</span>
                    <motion.div
                      animate={{ rotate: open ? 180 : 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      {open ? (
                        <XMarkIcon className="block h-6 w-6" aria-hidden="true" />
                      ) : (
                        <Bars3Icon className="block h-6 w-6" aria-hidden="true" />
                      )}
                    </motion.div>
                  </Disclosure.Button>
                </div>
              </div>
            </div>
          </div>

          <AnimatePresence>
            {open && (
              <Disclosure.Panel static>
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.3 }}
                  className="lg:hidden bg-background/95 backdrop-blur-xl border-b border-neutral-200/50 shadow-lg"
                >
                  <div className="px-2 pt-2 pb-3 space-y-1 sm:px-3">
                    {items.map((item, index) => (
                      <motion.div
                        key={index}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.1 }}
                      >
                        <Disclosure.Button
                          as={ContentLink}
                          href={item.href}
                          prefetch
                          onClick={() => item.page && setActiveHash(item.href.slice(1))}
                          className={cn(
                            'block px-3 py-2 rounded-md text-base font-medium transition-all duration-200',
                            isActive(item)
                              ? 'text-primary bg-(--menu-mark)'
                              : 'text-neutral-600 hover:text-primary hover:bg-neutral-50'
                          )}
                        >
                          <MenuText item={item} />
                        </Disclosure.Button>
                      </motion.div>
                    ))}
                  </div>
                </motion.div>
              </Disclosure.Panel>
            )}
          </AnimatePresence>
        </>
      )}
    </Disclosure>
  );
}
