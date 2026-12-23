import { useEffect, useRef, type AnchorHTMLAttributes, type MouseEvent, type Ref } from 'react';
import { isPageUrl, toRelative, usePage } from './page-context';

interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  /** Load the page ahead of time, as soon as the browser is idle. */
  prefetch?: boolean;
  ref?: Ref<HTMLAnchorElement>;
}

function opensElsewhere(event: MouseEvent<HTMLAnchorElement>): boolean {
  const { target } = event.currentTarget;

  return (
    (target !== '' && target !== '_self') ||
    event.currentTarget.hasAttribute('download') ||
    event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
    event.button !== 0
  );
}

export default function Link({ href, prefetch, onClick, onMouseEnter, onTouchStart, ref, ...rest }: LinkProps) {
  const { root, navigate, prefetch: load } = usePage();
  const url = useRef('');
  const target = toRelative(root, href);

  const preload = () => {
    if (!load) return;
    const next = new URL(url.current, window.location.href);
    if (isPageUrl(next, root)) load(next);
  };

  useEffect(() => {
    // Resolve now: a relative link means something else once the address changes.
    url.current = new URL(target, window.location.href).href;
    if (!prefetch || !load) return;

    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 200));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const id = idle(preload);
    return () => cancel(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, prefetch, load]);

  return (
    <a
      {...rest}
      ref={ref}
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
        if (event.defaultPrevented || !navigate || opensElsewhere(event)) return;

        const next = new URL(event.currentTarget.href);
        if (!isPageUrl(next, root)) return;

        event.preventDefault();
        navigate(next);
      }}
    />
  );
}
