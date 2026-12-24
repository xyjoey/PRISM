import { toLinkAddress } from './address.ts';

/** A video on another website. */
export interface Video {
  site: string;
  /** Address of the player. Nothing asks for it before a visitor starts the video. */
  player: string;
}

/** "90", "90s" and "1m30s" are the same time. */
function secondsOf(time: string | null): number {
  const [, hours = 0, minutes = 0, seconds = 0] = time?.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/) ?? [];
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

/** The websites whose videos play in a text, by the ends of their names. */
const SITES: Record<string, (url: URL) => Video | undefined> = {
  'youtube.com': ({ pathname, searchParams }) => youtube(searchParams.get('v') ?? pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1], searchParams),
  'youtube-nocookie.com': ({ pathname, searchParams }) => youtube(pathname.match(/^\/embed\/([^/]+)/)?.[1], searchParams),
  'youtu.be': ({ pathname, searchParams }) => youtube(pathname.slice(1), searchParams),
  'vimeo.com': ({ pathname, searchParams }) => {
    // Videos that are not listed have a second part, which is their key
    const [, id, key = searchParams.get('h')] = pathname.match(/^\/(?:video\/)?(\d+)(?:\/([\da-f]+))?\/?$/) ?? [];
    return id ? { site: 'Vimeo', player: `https://player.vimeo.com/video/${id}?${key ? `h=${key}&` : ''}autoplay=1&dnt=1` } : undefined;
  },
  'bilibili.com': ({ pathname, searchParams }) => {
    // Its player and its lists name the video behind the "?"
    const [, kind, id] = pathname.match(/^\/video\/(BV|av)(\w+)/i) ?? (searchParams.get('bvid') ?? `av${searchParams.get('aid') ?? ''}`).match(/^(BV|av)(\w+)/i) ?? [];
    if (!id) return undefined;
    const video = kind.toLowerCase() === 'av' ? `aid=${id}` : `bvid=BV${id}`;
    const time = secondsOf(searchParams.get('t'));
    return { site: 'Bilibili', player: `https://player.bilibili.com/player.html?isOutside=true&${video}&p=${Number(searchParams.get('p')) || 1}${time ? `&t=${time}` : ''}&autoplay=1` };
  },
};

function youtube(id: string | undefined, settings: URLSearchParams): Video | undefined {
  if (!id || !/^[\w-]{6,}$/.test(id)) return undefined;
  const start = secondsOf(settings.get('t') ?? settings.get('start'));
  return { site: 'YouTube', player: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1${start ? `&start=${start}` : ''}` };
}

/** The player for the address of a video, such as "https://youtu.be/dQw4w9WgXcQ". */
export function findVideo(address: string): Video | undefined {
  if (!/^https?:\/\//i.test(address) || !URL.canParse(address)) return undefined;
  const url = new URL(address);
  const site = Object.keys(SITES).find((name) => url.hostname === name || url.hostname.endsWith(`.${name}`));
  return site === undefined ? undefined : SITES[site](url);
}

export const isVideoFile = (address: string) => /\.(?:mp4|webm)(?:[?#]|$)/i.test(address);

/** The address of a video in what somebody has pasted: a web address, also without https://, a file in public/, or the code that embeds a video. */
export function videoAddress(pasted: string): string | undefined {
  const [, source] = /<iframe[^>]*?\ssrc\s*=\s*["']([^"']+)/i.exec(pasted) ?? [];
  const address = toLinkAddress((source ?? pasted).trim().replaceAll('&amp;', '&'));
  return address && (findVideo(address) || isVideoFile(address)) ? address : undefined;
}
