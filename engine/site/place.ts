// Where visitors are on a page. Browsers restore this too early, before a list is filtered as its address says, and get lost
// while things move in. So each entry of the history has the place, and only this file goes there.

interface Place {
  scrolled: number;
  /** Headings above the middle of the window by their number, or ids for another language, with their distance from the top of the page. It changes when something above them is folded up. */
  reached: Array<{ name: number | string; top: number }>;
}

/** Runs before the other scripts have arrived, which can take a while. The style keeps browsers from scrolling when something changes above. */
export const RESTORE_PLACE = `{const top=history.state?.scrolled;if(top&&!scrollY&&history.scrollRestoration==='manual'){document.documentElement.style.overflowAnchor='none';scrollTo({top,behavior:'instant'})}}`;

/** Address of the page that is shown. On the way back, that of the window changes before the page does. */
export let shown = '';
/** A page can still grow after it is drawn, for example when a search has loaded. It goes to this place again each time, until visitors do something. */
let held: Place | undefined;
/** Where the page was put for it */
let heldAt = 0;

export const addressOf = ({ origin, pathname }: URL | Location) => origin + pathname;
const elements = (selector: string) => [...document.querySelectorAll<HTMLElement>(`main :is(${selector})`)];
const headings = () => elements('h1, h2, h3, h4');
const find = (name: number | string) => (typeof name === 'number' ? headings()[name] : document.getElementById(name));

/** Leaves out the movement in which an element appears */
const topOf = ({ offsetTop, offsetParent }: HTMLElement): number => offsetTop + (offsetParent ? topOf(offsetParent as HTMLElement) : 0);

/** Also if the page has become too short for it */
function isAt(top: number): boolean {
  const { scrollY, innerHeight } = window;
  return Math.abs(scrollY - top) < 2 || (scrollY < top && scrollY + innerHeight >= document.documentElement.scrollHeight - 2);
}

function placeAmong(marks: Array<{ name: number | string; element: HTMLElement }>): Place {
  const { scrollY: scrolled, innerHeight } = window;
  // What is hidden is at 0
  const reached = marks.map(({ name, element }) => ({ name, top: topOf(element) })).filter(({ top }) => top > 0 && top < scrolled + innerHeight / 2);
  return { scrolled, reached };
}

/** For the same page in another language, where texts are longer or shorter and some sections can be missing. */
export const placeForLanguage = () => placeAmong(elements('[id]').map((element) => ({ name: element.id, element })));

function readPlace(): Place {
  const { scrolled, reached } = placeAmong(headings().map((element, name) => ({ name, element })));
  return { scrolled, reached: reached.slice(-1) };
}

function hold(place?: Place) {
  held = place;
  document.documentElement.style.overflowAnchor = place ? 'none' : '';
  if (!place) return;

  const mark = place.reached.findLast(({ name }) => find(name));
  const moved = mark && place.scrolled > 0 ? topOf(find(mark.name)!) - mark.top : 0;
  // Rounding alone can make a few pixels
  window.scrollTo({ top: place.scrolled + (Math.abs(moved) > 4 ? moved : 0), behavior: 'instant' });
  heldAt = window.scrollY;
}

/** Writes the place into the history, and the address of what visitors have chosen on the page. */
export function keepPlace(address?: string) {
  if (shown && shown !== addressOf(window.location)) return;
  if (address) hold();
  window.history.scrollRestoration = 'manual';
  window.history.replaceState({ ...window.history.state, ...(held ?? readPlace()) }, '', address);
}

/** Goes to the place that the history has for the page. Whoever has scrolled before the scripts were there stays where they are. */
export function arrive(isFirst = false) {
  shown = addressOf(window.location);
  const place = window.history.state;
  hold(place?.reached && (!isFirst || isAt(place.scrolled)) ? place : undefined);
  keepPlace();
}

export function watchPlace(signal: AbortSignal) {
  arrive(true);

  let timer = 0;
  window.addEventListener('scroll', () => {
    if (held && !isAt(heldAt)) hold();
    clearTimeout(timer);
    timer = window.setTimeout(keepPlace, 100);
  }, { signal });
  window.addEventListener('pagehide', () => keepPlace(), { signal });
  for (const action of ['click', 'keydown', 'input']) window.addEventListener(action, () => hold(), { signal, capture: true });

  const growth = new ResizeObserver(() => {
    if (held) hold(isAt(heldAt) ? held : undefined);
  });
  growth.observe(document.body);
}
