import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { toRelative, usePage } from '@/page-context';

const never = () => () => {};

/**
 * Browsers only run the scripts of a page that they load themselves. When visitors change the language and the embed
 * of that language is a different one, its scripts are put in again, one after the other, as each can need the one before.
 */
async function runScripts(element: HTMLElement) {
    for (const script of element.querySelectorAll('script')) {
        const copy = document.createElement('script');
        for (const { name, value } of script.attributes) copy.setAttribute(name, value);
        // The braces keep "const map" apart from the one of the first language
        copy.textContent = copy.type ? script.textContent : `{${script.textContent}\n}`;

        const loaded = copy.src && new Promise((resolve) => ['load', 'error'].forEach((event) => copy.addEventListener(event, resolve)));
        script.replaceWith(copy);
        await loaded;
    }
}

/** HTML of the site's owner, such as a map, a video or a counter. */
export default function Embed({ html }: { html: string }) {
    const { root } = usePage();
    const element = useRef<HTMLDivElement>(null);
    const isFromServer = useSyncExternalStore(never, () => false, () => true);
    const hasRun = useRef(isFromServer ? html : null);

    // One object for the same text, so that React leaves alone what the scripts have added
    const content = useMemo(
        () => ({ __html: html.replace(/\b(src|href|poster)=(["'])(\/[^"']*)\2/g, (_, name, quote, address) => `${name}=${quote}${toRelative(root, address)}${quote}`) }),
        [html, root],
    );

    useEffect(() => {
        if (hasRun.current === html) return;
        hasRun.current = html;
        void runScripts(element.current!);
    }, [html]);

    return <div ref={element} className="overflow-x-auto text-neutral-700 dark:text-neutral-600 [&_iframe]:max-w-full" dangerouslySetInnerHTML={content} suppressHydrationWarning />;
}
