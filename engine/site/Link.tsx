import { useEffect, useImperativeHandle, useRef, type AnchorHTMLAttributes, type MouseEvent, type Ref } from 'react';
import { isPageUrl, toHref, usePage } from './page-context';

interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  /** Load the page ahead of time, as soon as the link comes into view. */
  prefetch?: boolean;
  ref?: Ref<HTMLAnchorElement>;
}

/** Whether the browser should follow the link by itself, for example into a new tab. */
export function opensElsewhere(event: MouseEvent, anchor: HTMLAnchorElement): boolean {
  const { target } = anchor;

  return (
    (target !== '' && target !== '_self') ||
    anchor.hasAttribute('download') ||
    event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
    event.button !== 0
  );
}

export default function Link({ href, prefetch = true, onClick, onMouseEnter, onTouchStart, ref, ...rest }: LinkProps) {
  const context = usePage();
  const { root, navigate, prefetch: load } = context;
  const anchor = useRef<HTMLAnchorElement>(null);
  const page = useRef<URL>(null);
  const target = toHref(context, href);
  useImperativeHandle(ref, () => anchor.current!);

  const preload = () => {
    if (page.current) load?.(page.current);
  };

  useEffect(() => {
    // Resolve now: a relative link means something else once the address changes.
    page.current = isPageUrl(anchor.current!, root) ? new URL(anchor.current!.href) : null;
    if (!prefetch || !page.current) return;

    const observer = new IntersectionObserver(
      (entries) => entries.some((entry) => entry.isIntersecting) && preload(),
      { rootMargin: '200px' },
    );
    observer.observe(anchor.current!);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, prefetch]);

  return (
    <a
      {...rest}
      ref={anchor}
      href={target}
      onMouseEnter={(event) => {
        onMouseEnter?.(event);
        preload();
      }}
      onTouchStart={(event) => {
        onTouchStart?.(event);
        preload();
      }}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || !navigate || !page.current || opensElsewhere(event, event.currentTarget)) return;

        event.preventDefault();
        navigate(page.current);
      }}
    />
  );
}
