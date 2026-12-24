// Runs inside every page of the comparison, before the page's own scripts.
(() => {
  const { base, emptyPages, scripts, hurry, glides } = window.parityVisit;
  const siteUrl = () => new URL(base, window.location.origin).href;
  const urlAttributes = new Set(['href', 'src', 'action', 'poster']);

  const relative = (url) => {
    const site = siteUrl();
    if (url.startsWith(site)) return `{site}/${url.slice(site.length)}`;
    return url.startsWith(window.location.origin) ? `{host}${url.slice(window.location.origin.length)}` : url;
  };

  const resolve = (value, pageUrl) => {
    try {
      return relative(new URL(value, pageUrl).href);
    } catch {
      return value;
    }
  };

  /** One line for each element and text of a page, without what may differ between the two builds. */
  function describe() {
    const pageUrl = window.location.href;
    const lines = [];
    const ids = new Map();
    // React numbers its ids in the order of rendering
    const plainId = (value) =>
      value.replace(/«[^»]+»|:r[^:\s]*:/g, (id) => {
        if (!ids.has(id)) ids.set(id, `id${ids.size + 1}`);
        return ids.get(id);
      });

    const attributes = (element) =>
      [...element.attributes]
        .filter(({ name, value }) => name !== 'data-nimg' && value !== '__next-route-announcer__')
        .map(({ name, value }) => {
          if (name === 'style') return [name, element.style.cssText];
          if (urlAttributes.has(name)) return [name, resolve(value, pageUrl)];
          // Firefox uses the address of a picture as its alt text
          return [name, relative(plainId(value))];
        })
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([name, value]) => ` ${name}=${JSON.stringify(value)}`)
        .join('');

    const skip = (element) =>
      element.localName === 'script' ||
      // The names of script and style files differ. The styles themselves are compared rule by rule.
      (element.localName === 'link' && (element.rel === 'stylesheet' || element.as === 'script')) ||
      // Hints to load a picture early mean nothing once the page has started
      (scripts && element.localName === 'link' && element.rel === 'preload');

    const walk = (node, indent) => {
      let text = '';
      const endText = () => {
        if (text) lines.push(`${indent}${JSON.stringify(text)}`);
        text = '';
      };

      for (const child of node.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          text += child.data;
        } else if (child.nodeType === Node.ELEMENT_NODE && !skip(child)) {
          endText();
          if (child.id === 'root' && child.parentElement === document.body) {
            walk(child, indent);
            continue;
          }
          const tag = child.localName.replace(/^(next|prism)-/, '');
          const state = [
            child === document.activeElement && child !== document.body ? ' (focus)' : '',
            child.localName === 'input' ? ` (value ${JSON.stringify(child.value)})` : '',
            child.localName === 'img' ? ` (${child.naturalWidth}x${child.naturalHeight})` : '',
          ].join('');
          lines.push(`${indent}<${tag}${attributes(child)}>${state}`);
          if (child.shadowRoot) walk(child.shadowRoot, `${indent}  # `);
          walk(child, `${indent}  `);
        }
      }
      endText();
    };

    const root = document.documentElement;
    lines.push(`<html${attributes(root)}>`);
    // The order of tags in <head> has no meaning, except that the first title wins
    const headTags = [...document.head.children].filter((element) => !skip(element) && element.localName !== 'title' && element.localName !== 'style');
    lines.push(`  title ${JSON.stringify(document.title)}`);
    lines.push(...headTags.map((element) => `  <${element.localName}${attributes(element)}>`).sort());
    lines.push(`  <body${attributes(document.body)}>`);
    walk(document.body, '    ');
    return lines;
  }

  // What depends on the speed of the machine, in 1.3.4 as well:
  // - After a reload in the middle of a page, the position moves along with the entrance animation.
  // - The placeholders in the menu pulse until the scripts have started.
  // - How smooth a picture looks depends on how large it was when the browser first drew it, so repeats show pictures
  //   without smoothing.
  const steady = new CSSStyleSheet();
  steady.replaceSync(`
    * { overflow-anchor: none; ${glides ? '' : 'scroll-behavior: auto !important;'} }
    .animate-pulse { animation: none !important; }
    img { ${hurry ? '' : 'image-rendering: pixelated;'} }
  `);
  // - An address with #hash leads to another position while the page still slides in, and WebKit sometimes gives up on
  //   smooth scrolling while a page loads. So nothing moves until it is loaded.
  const loading = new CSSStyleSheet();
  loading.replaceSync('* { animation: none !important; scroll-behavior: auto !important; }');
  document.adoptedStyleSheets = [steady, loading];
  window.addEventListener('load', () => (document.adoptedStyleSheets = [steady]));

  // Taking a picture of the full page changes the size of the window for a moment. The site must not notice.
  let takingPicture = false;
  window.addEventListener('resize', (event) => takingPicture && event.stopImmediatePropagation());

  const animations = [];
  document.addEventListener(
    'animationstart',
    ({ animationName, target }) => {
      animations.push(`${animationName} ${target.closest('nav, main').localName}`);
    },
    true,
  );

  // How many elements start to move before the scripts run is a matter of luck. Later on it is exact.
  let firstLook = true;
  const takeAnimations = () => {
    const all = animations.splice(0).sort();
    const taken = firstLook ? [...new Set(all)] : all;
    firstLook = false;
    return taken;
  };

  const copied = [];
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => void copied.push(text) } });

  const isFirefox = navigator.userAgent.includes('Firefox');

  // Firefox drops a smooth scroll that starts right after a tap, about every other time. 1.3.4 starts it at once, and the
  // engine a frame later, so it always arrives. Here both do.
  if (isFirefox) {
    const { scrollIntoView } = Element.prototype;
    Element.prototype.scrollIntoView = function (options) {
      const isSmooth = getComputedStyle(document.documentElement).scrollBehavior === 'smooth';
      if (isSmooth) requestAnimationFrame(() => setTimeout(() => scrollIntoView.call(this, options)));
      else scrollIntoView.call(this, options);
    };
  }

  /** Pages that were on display since the last reload */
  const seen = new Set();

  // On the way back, Firefox scrolls smoothly to the last position, and ends elsewhere if the page changes meanwhile.
  // Pages that were not on display since the last reload come at any time in 1.3.4, and at once in the engine. Here they
  // come when Firefox has arrived.
  let isOnTheWay = false;
  if (isFirefox) {
    window.addEventListener('popstate', (event) => {
      if (!event.isTrusted || seen.has(window.location.pathname)) return;
      event.stopImmediatePropagation();
      isOnTheWay = true;
      setTimeout(() => {
        isOnTheWay = false;
        window.dispatchEvent(new PopStateEvent('popstate', { state: event.state }));
      }, 800);
    });
  }

  // "Thanks!" goes away after 2 seconds, which is too fast to always catch it
  const { setTimeout } = window;
  window.setTimeout = (run, time, ...more) => setTimeout(run, time >= 1500 ? time * 10 : time, ...more);

  const sleep = (time) => new Promise((resolve) => setTimeout(resolve, time));
  // Animations of new elements start with the next frame, which can take a while on a busy machine
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

  /** Shows animations in fast motion if there is a hurry. Returns whether any is running. */
  function guideAnimations() {
    const running = document.getAnimations().filter(({ playState }) => playState === 'running');
    for (const animation of running) {
      if (hurry && animation.playbackRate === 1) animation.updatePlaybackRate(20);
    }
    return running.length > 0;
  }

  /** Lets the browser draw everything afresh. Edges of what has just moved can be a few shades off in either build. */
  async function redraw() {
    const veil = new CSSStyleSheet();
    veil.replaceSync('body { opacity: 0.99; }');
    document.adoptedStyleSheets = [steady, veil];
    await nextFrame();
    document.adoptedStyleSheets = [steady];
    await nextFrame();
  }

  /** Waits until the page has started, everything is loaded, and nothing moves. */
  async function settle() {
    takingPicture = false;
    // Until the scripts take over, the menu shows placeholders, or 1.3.4 shows an empty page
    const started = () =>
      document.readyState === 'complete' && !(scripts && document.querySelector('#__next_error__, nav .animate-pulse'));
    let before = '';

    // React can hold back a new page for 300 ms
    const enough = () => (hurry && seen.has(window.location.pathname) ? 4 : 10);

    for (let still = 0; still < enough(); ) {
      await sleep(40);
      await nextFrame();
      if (!started() || isOnTheWay) continue;
      // For a menu entry without a page, 1.3.4 sends an empty file, and finds the last position again only by luck
      if (firstLook && emptyPages.includes(relative(window.location.href).replace('{site}', ''))) window.scrollTo({ top: 0, behavior: 'instant' });
      // 1.3.4 shows the menu as on an unscrolled page if the browser restores the position before the scripts run,
      // which is a matter of luck. The next movement puts it right.
      if (firstLook) window.dispatchEvent(new Event('scroll'));

      const lazy = [...document.images].filter((image) => image.loading === 'lazy');
      lazy.forEach((image) => (image.loading = 'eager'));
      await Promise.all([...document.images].map((image) => image.decode().catch(() => {})));
      lazy.forEach((image) => (image.loading = 'lazy'));
      if ([...document.images].some((image) => !image.complete)) continue;
      await document.fonts.ready;
      // The menu measures its entries at the start, which can be before or after the fonts arrive. This repeats it.
      if (firstLook) window.dispatchEvent(new Event('resize'));

      const now = [window.location.href, window.scrollX, window.scrollY, document.documentElement.outerHTML].join('\n');
      still = !guideAnimations() && now === before ? still + 1 : 0;
      before = now;
    }
    seen.add(window.location.pathname);
    await redraw();
  }

  function capture() {
    takingPicture = true;
    return {
      address: relative(window.location.href),
      scroll: [window.scrollX, window.scrollY],
      size: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
      storage: [localStorage, sessionStorage].map((storage) =>
        Object.keys(storage)
          .sort()
          .map((key) => `${key}=${storage.getItem(key)}`),
      ),
      history: window.history.length,
      copied: copied.splice(0),
      animations: takeAnimations(),
      text: document.body.innerText.split('\n'),
      dom: describe(),
    };
  }

  /**
   * All styles in order, as single declarations for single selectors. The two builds put different
   * selectors and declarations together, which has no effect.
   */
  function captureStyles() {
    const lines = [];
    const plain = (text) => text.replace(/\s+/g, ' ').replace(/ ?([(),:*/]) ?/g, '$1').replace(/(\d)\.0+(?!\d)/g, '$1');

    const walk = (rules, place) => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule) {
          const declarations = [...rule.style].map((name) => {
            // Browsers keep "margin: var(--x)" as one value, and leave the four sides empty
            const value = rule.style.getPropertyValue(name) || rule.style.cssText.match(/[^;]*var\([^;]*/g).join(';');
            return [name, `${plain(value)}${rule.style.getPropertyPriority(name) && ' !important'}`];
          });
          for (const selector of rule.selectorText.split(/, (?![^(]*\))/)) {
            lines.push(...declarations.map(([name, value]) => ({ place, selector, name, value })));
          }
          walk(rule.cssRules, `${place}${plain(rule.selectorText)} > `);
        } else if (rule.cssRules && !(rule instanceof CSSKeyframesRule)) {
          // One of the builds writes more brackets
          const condition = plain(rule.cssText.slice(0, rule.cssText.indexOf('{'))).replace(/[()]+/g, ' ').trim();
          walk(rule.cssRules, `${place}${condition} > `);
        } else {
          const value = plain(rule.cssText).replace(/url\("[^"]*\/([^/"]+)[-.][\w-]{8}\.woff2"\)/g, 'url($1)');
          lines.push({ place, selector: '', name: rule.constructor.name, value });
        }
      }
    };
    for (const sheet of document.styleSheets) {
      if (sheet.href) walk(sheet.cssRules, '');
    }
    return lines;
  }

  window.parity = { settle, capture, captureStyles };
})();
