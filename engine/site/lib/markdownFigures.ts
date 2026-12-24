// Pictures and videos with their captions.
import type { Element, ElementContent, RootContent } from 'hast';
import type { LocaleMessages } from './i18n/messages';
import { sizeOf } from './pictures';
import { findVideo, isVideoFile, type Video } from './videos';

export interface FigureOptions {
  /** In a post, pictures stand by themselves and can be enlarged. */
  isPost: boolean;
  messages: LocaleMessages['markdown'];
  /** Draws a caption, which is Markdown too */
  drawLine: (text: string) => { type: 'raw'; value: string };
}

type Content = ElementContent | RootContent;

export const isElement = (node: Content | undefined, name: string): node is Element => node?.type === 'element' && node.tagName === name;
const isSpace = (node: Content) => node.type === 'text' && !node.value.trim();
const element = (tagName: string, properties: Element['properties'], children: ElementContent[] = []): Element => ({ type: 'element', tagName, properties, children });

export const wordsOf = (node: Content): string => (node.type === 'text' ? node.value : 'children' in node ? node.children.map(wordsOf).join('') : '');

/** "Figure 1:", "Abb. 2:" or "图 3：" at the start of a caption */
const LABEL = /^\s*(\p{L}[\p{L}.]*\s*\d+(?:\.\d+)*[a-z]?\s*[:：]|(?:Figure|Fig\.|Table)\s*\d+[a-z]?\.)/u;

function drawCaption(title: unknown, { drawLine }: FigureOptions): Element[] {
  if (!title) return [];
  const caption = drawLine(String(title));
  const [start, name] = caption.value.match(LABEL) ?? [];
  if (!start) return [element('figcaption', {}, [caption])];
  return [element('figcaption', {}, [element('strong', {}, [{ type: 'text', value: name }]), { ...caption, value: caption.value.slice(start.length) }])];
}

/** Pictures smaller than this show nothing more when they are enlarged. */
const SMALL = 400;

function drawPicture(image: Element, options: FigureOptions): Element {
  const { title, ...properties } = image.properties;
  const src = String(properties.src ?? '');
  const size = sizeOf(src);
  const picture = { ...image, properties };
  const isLarge = !size || Math.max(size.width, size.height) > SMALL || /\.svg$/i.test(src);

  return element('figure', size ? { style: `--ratio:${+(size.width / size.height).toFixed(3)}` } : {}, [
    options.isPost && isLarge ? element('a', { className: ['enlarge'], href: src, title: options.messages.enlarge }, [picture]) : picture,
    ...drawCaption(title, options),
  ]);
}

function drawVideo(address: string, video: Video | undefined, options: FigureOptions, image?: Element): Element {
  const { alt, title, src } = image?.properties ?? {};
  // A picture that leads to a video is its still
  const still = image && src !== address ? [element('img', { src, alt: alt || '' })] : [];
  const label = `${options.messages.playVideo}${alt ? `: ${alt}` : ''}`;
  const player = video
    ? element('a', { className: ['video-start'], href: address, dataPlayer: video.player, ariaLabel: `${label} (${video.site})` }, [
      ...still,
      element('span', { className: ['video-play'] }),
      element('span', { className: ['video-site'] }, [{ type: 'text', value: alt && still.length === 0 ? `${alt} · ${video.site}` : video.site }]),
    ])
    // A file of another website waits until it is asked for
    : element('video', { src: address, controls: true, playsInline: true, preload: address.startsWith('/') ? 'metadata' : 'none', ...(alt && { ariaLabel: alt }) });

  // Paper shows the address in place of the player
  return element('figure', { className: ['video'], ...(!video && { dataAddress: address }) }, [player, ...drawCaption(title, options)]);
}

/** A video whose address stands alone in a paragraph, or is that of its only picture. */
function findPlayer(paragraph: Element, options: FigureOptions): Element | undefined {
  const [node, ...others] = paragraph.children.filter((child) => !isSpace(child));
  if (others.length > 0 || node?.type !== 'element' || !['a', 'img'].includes(node.tagName)) return undefined;
  const address = String(node.properties.href ?? node.properties.src);
  const image = node.tagName === 'img' ? node : node.children.length === 1 ? node.children.find((child) => isElement(child, 'img')) : undefined;
  // A link with words of its own stays a link
  if (!image && !address.endsWith(wordsOf(node))) return undefined;

  const video = findVideo(address);
  return video || ((image || address.startsWith('/')) && isVideoFile(address)) ? drawVideo(address, video, options, image) : undefined;
}

/** How wide a row can be for its height, before the pictures in it become too small to see */
const WIDEST_ROW = 4.9;

/** Puts pictures side by side, in as many rows as they need, which are all about equally full. */
function arrangeRows(images: Element[]): Element[][] {
  const ratios = images.map(({ properties }) => {
    const size = sizeOf(String(properties.src));
    return size ? size.width / size.height : 1.5;
  });
  const total = ratios.reduce((sum, ratio) => sum + ratio, 0);
  const rows: Element[][] = Array.from({ length: Math.ceil(total / WIDEST_ROW) }, () => []);

  let start = 0;
  images.forEach((image, index) => {
    const middle = start + ratios[index] / 2;
    rows[Math.floor((middle / total) * rows.length)].push(image);
    start += ratios[index];
  });
  return rows.filter((row) => row.length > 0);
}

/** What a paragraph becomes that has nothing but pictures or a video in it. */
export function drawFigures(paragraph: Element, options: FigureOptions): Element | undefined {
  const player = findPlayer(paragraph, options);
  if (player) return player;

  const images = paragraph.children.filter((node) => !isSpace(node) && !isElement(node, 'br'));
  if (images.length === 0 || !images.every((node) => isElement(node, 'img'))) return undefined;
  if (!options.isPost && !images.some((image) => image.properties.title)) return undefined;

  if (images.length === 1) return drawPicture(images[0], options);
  const rows = arrangeRows(images).map((row) => element('div', { className: ['figure-row'] }, row.map((image) => drawPicture(image, options))));
  return element('div', { className: ['figures'] }, rows);
}
