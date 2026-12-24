// Tells "poster.pdf", a file, from "uni.example.de", a website
const FILE_ENDINGS = new Set(
  `pdf ps eps djvu doc docx odt rtf txt md tex bib epub html htm ppt pptx pps ppsx odp key pages xls xlsx ods csv tsv
  json xml yaml yml sql mat npy npz parquet zip rar tar gz tgz xz png jpg jpeg gif webp avif svg tif tiff mov avi webm
  mkv wav ogg flac py ipynb rmd qmd js sh`.split(/\s+/),
);

// "github.com/me/repo", "www.example.de" and "example.com:8080", but not "paper.v2" or "me@example.com"
const WEBSITE = /^(?:[\p{L}\d-]+\.)+(\p{L}{2,})(?::\d+)?(?:[/?#]|$)/iu;

// "2025.acl/x.pdf" is a file in a folder that starts with a year or version, but "163.com/x.pdf" is on a website
const NUMBERED_FOLDER = /^v?\d+\.(?!(com|net|org|edu|gov|info|xyz|top|vip|site|online)\/)[a-z]{3,}\//i;

const HAS_EXTENSION = /\.(?=\w*[a-z])\w{1,8}$/i;

const EMAIL = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/;

/**
 * Turns what people write into the address of a link: a web address, a path from the site root,
 * or the name of a file in public/<folder>/. Anything else, such as "javascript:", has no address.
 */
export function toAddress(value: string, folder?: string): string | undefined {
  if (/^https?:\/\/./i.test(value)) return value;
  if (value.startsWith('//')) return `https:${value}`;

  const ending = value.match(WEBSITE)?.[1].toLowerCase();
  const isFile = folder && ending && FILE_ENDINGS.has(value.match(/\.(\w+)$/)?.[1].toLowerCase() ?? '') &&
    (value.includes('/') ? NUMBERED_FOLDER.test(value) : !/^www\./i.test(value));
  if (ending && !isFile) return `https://${value}`;

  // Files of the site cannot be outside of public/
  if (/\\|(^|\/)\.\.(\/|$)/.test(value)) return undefined;

  const path = value.replace(/^\/?public\//, '/');
  // Keeps what is encoded already
  if (path.startsWith('/')) return encodeURI(path).replace(/%25(?=[\da-f]{2})/gi, '%');
  if (!folder || /[:@]/.test(path) || !HAS_EXTENSION.test(path)) return undefined;

  const name = path.startsWith(`${folder}/`) ? path : `${folder}/${path}`;
  return `/${name.split('/').map(encodeURIComponent).join('/')}`;
}

/** An address on another site, or of a file in public/. "paper.pdf" is the file public/paper.pdf. */
export const toFileOrWebsite = (text: string) => toAddress(text, 'public')?.replace(/^\/public(?=\/)/, '');

/** The address behind a link in a content file. "me@example.com" opens the mail program. */
export function toLinkAddress(value: string): string | undefined {
  const text = value.trim();
  if (/^(mailto:|tel:|#)./i.test(text)) return text;

  return EMAIL.test(text) ? `mailto:${text}` : toFileOrWebsite(text);
}

/** "a%20b" is "a b". A sign such as the one in "50%" stays as it is. */
export function decode(address: string): string {
  try {
    return decodeURIComponent(address);
  } catch {
    return address;
  }
}
