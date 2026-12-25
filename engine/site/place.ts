// Where visitors are on a page. Browsers restore this too early, before a list is filtered as its address says, and get lost
// while things move in. So each entry of the history has the place, and only this file goes there.

interface Mark {
  /** Of an element that the page has in other languages too */
  id?: string;
  /** Of a heading, which counts with its text: before a list is filtered, another one has its number */
  index?: number;
  text?: string | null;
  /** Distance from the top of the page. It changes when something above is folded up. */
  top: number;
}

interface Place {
  scrolled: number;
  /** What is above the middle of the window */
  reached: Mark[];
}

declare global {
  interface Window {
    prismPlaces?: ReturnType<typeof startPlaces>;
  }
}

/** Its text is a script in every page, which knows from the first moment what visitors do. That is why it uses nothing from outside. */
function startPlaces() {
  const root = document.documentElement;
  /** Address of the page that is shown. On the way back, that of the window changes before the page does. */
  let shown = '';
  /** A page can still grow after it is drawn, for example when a picture has loaded. It goes to this place again each time, until visitors do something. */
  let held: Place | undefined;
  /** Where the page was put for it */
  let heldAt = 0;
  /** Whether visitors have chosen a place of their own, and not that of the # in the address */
  let isElsewhere = false;
  let timer = 0;

  const addressOf = ({ origin, pathname }: URL | Location) => origin + pathname;
  const elements = (selector: string) => [...document.querySelectorAll<HTMLElement>(`main :is(${selector})`)];
  const headings = () => elements('h1, h2, h3, h4');
  const find = ({ id, index = 0, text }: Mark) => (id ? document.getElementById(id) : [headings()[index], ...headings()].find((heading) => heading?.textContent === text));

  /** Leaves out the movement in which an element appears */
  const topOf = ({ offsetTop, offsetParent }: HTMLElement): number => offsetTop + (offsetParent ? topOf(offsetParent as HTMLElement) : 0);

  const isAtEnd = () => scrollY + innerHeight >= root.scrollHeight - 2;
  /** Also if the page has become too short for it */
  const isAt = (top: number) => Math.abs(scrollY - top) < 2 || (scrollY < top && isAtEnd());

  function placeAmong(marks: Array<Omit<Mark, 'top'> & { element: HTMLElement }>): Place {
    // What is hidden is at 0
    const reached = marks.map(({ element, ...mark }) => ({ ...mark, top: topOf(element) })).filter(({ top }) => top > 0 && top < scrollY + innerHeight / 2);
    return { scrolled: scrollY, reached };
  }

  function readPlace(): Place {
    const place = placeAmong(headings().map((element, index) => ({ element, index, text: element.textContent })));
    return { ...place, reached: place.reached.slice(-1) };
  }

  function hold(place?: Place | null) {
    held = place?.reached && place;
    // Browsers do not scroll when something changes above, and their own jumps take no time
    root.style.overflowAnchor = held ? 'none' : '';
    root.style.scrollBehavior = held ? 'auto' : '';
    if (!held) return;

    const mark = held.reached.findLast(find);
    const moved = mark && held.scrolled > 0 ? topOf(find(mark)!) - mark.top : 0;
    // Rounding alone can make a few pixels
    const top = held.scrolled + (Math.abs(moved) > 4 ? moved : 0);
    // Even a step of 0 pixels would stop the scrolling of a visitor
    if (top !== scrollY) scrollTo({ top, behavior: 'instant' });
    heldAt = scrollY;
  }

  /** Writes the place into the history, and the address of what visitors have chosen on the page. */
  function keep(address?: string) {
    if (shown !== addressOf(location)) return;
    if (address) hold();
    history.scrollRestoration = 'manual';
    history.replaceState({ ...history.state, ...(held ?? readPlace()) }, '', address);
  }

  /** Goes to the place that the history has for the page. */
  function arrive() {
    shown = addressOf(location);
    hold(history.state);
    keep();
  }

  /** Where browsers go by themselves while they load a page with a # in its address */
  function isAtTarget() {
    const target = location.hash === '#top' ? document.body : document.querySelector(':target');
    const top = target?.getBoundingClientRect().top ?? -1;
    // It comes to rest a little below the menu bar, or where the page ends
    return top >= 0 && (top < 200 || isAtEnd());
  }

  const isLoading = () => document.readyState !== 'complete';

  /** Safari goes to the # once the page is complete, wherever visitors are by then */
  function stay() {
    if (isElsewhere && scrollY > 0 && location.hash && isLoading()) hold(readPlace());
  }

  function keepSoon() {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = 0;
      stay();
      keep();
    }, 100);
  }

  arrive();
  // A page starts at its place, and only moves there smoothly once it stands
  const moveSmoothly = () => setTimeout(() => root.classList.add('scroll-smooth'));
  if (isLoading()) addEventListener('load', moveSmoothly);
  else moveSmoothly();

  for (const action of ['wheel', 'touchmove', 'pointerdown', 'click', 'keydown', 'input']) {
    addEventListener(action, ({ target }) => {
      isElsewhere = action !== 'click' || !(target instanceof Element && target.closest('a'));
      hold();
      if (isLoading()) keepSoon();
    }, { capture: true, passive: true });
  }
  addEventListener('scroll', () => {
    if (held && !isAt(heldAt)) hold(isAtTarget() ? held : undefined);
    keepSoon();
  });
  addEventListener('DOMContentLoaded', stay);
  // Safari writes this into the entry of the next page, so only what is not kept yet
  addEventListener('pagehide', () => timer && keep());
  new ResizeObserver(() => held && hold(held)).observe(root);

  return {
    addressOf,
    arrive,
    keep,
    get shown() {
      return shown;
    },
    /** For the same page in another language, where texts are longer or shorter and some sections can be missing. */
    placeForLanguage: () => placeAmong(elements('[id]').map((element) => ({ element, id: element.id }))),
  };
}

export const PLACES_SCRIPT = `window.prismPlaces=(${startPlaces})()`;

/** Some hosts do not let scripts in pages run */
export const places = () => (window.prismPlaces ??= startPlaces());
