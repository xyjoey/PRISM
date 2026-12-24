import { useEffect, useState } from 'react';

/** A heading counts as reached when it is this far below the top of the window, a little below the menu bar. */
const READING_LINE = 128;

/** Which heading the reader has reached last, and whether the page has moved far enough for a way back to the top. */
export function useCurrentHeading(ids: string[]): { current?: string; isFarDown: boolean } {
    const [current, setCurrent] = useState<string>();
    const [isFarDown, setIsFarDown] = useState(false);
    const list = ids.join('\n');

    useEffect(() => {
        const headings = list.split('\n').flatMap((id) => document.getElementById(id) ?? []);
        const update = () => {
            const topOf = (element: Element) => element.getBoundingClientRect().top;
            const { scrollTop, clientHeight, scrollHeight } = document.documentElement;
            let reached = headings.findLast((heading) => topOf(heading) <= READING_LINE);
            // The last headings can be too close to the end of the page to get there
            if (scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 2) {
                const chosen = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
                reached = headings.find((heading) => heading === chosen && topOf(heading) >= 0) ?? reached;
            }
            setCurrent(reached?.id);
            setIsFarDown(scrollTop > 600);
        };

        update();
        window.addEventListener('scroll', update, { passive: true });
        window.addEventListener('resize', update);
        return () => {
            window.removeEventListener('scroll', update);
            window.removeEventListener('resize', update);
        };
    }, [list]);

    return { current, isFarDown };
}
