// What a page says about itself to link previews and search engines, besides its title and description.
import type { SiteConfig } from './config';
import { fileUrl } from './feeds';
import { toImageAddress } from './links';
import type { PageMeta } from './pageData';

export type MetaTag = ['name' | 'property', string, string | undefined];

interface Place {
  /** Full address of the website, if the settings have it. Pictures need it. */
  address?: string;
  /** Folder that the website is in, such as "/my-repo/" */
  base: string;
  /** Full address of the page */
  url?: string;
}

/** A page without a picture of its own shows the photo of the owner. */
function pictureOf({ article }: PageMeta, { author }: SiteConfig, { address, base }: Place): string | undefined {
  const photo = toImageAddress(author.avatar);
  const picture = article?.image ?? (photo?.startsWith(base) ? photo.slice(base.length - 1) : photo);
  return address && picture ? fileUrl(address, picture) : undefined;
}

export function articleTags(meta: PageMeta, config: SiteConfig, place: Place): MetaTag[] {
  const { article, modified } = meta;
  const picture = pictureOf(meta, config, place);

  return [
    ['property', 'og:type', article ? 'article' : 'website'],
    ['property', 'og:url', place.url],
    ['property', 'og:image', picture],
    ['name', 'twitter:card', article?.hasCover && picture ? 'summary_large_image' : 'summary'],
    ['name', 'twitter:image', picture],
    ['name', 'robots', meta.unlisted ? 'noindex, follow' : undefined],
    ['property', 'article:published_time', article?.published],
    ['property', 'article:modified_time', article && modified],
    ...(article?.authors ?? []).map((name): MetaTag => ['property', 'article:author', name]),
    ...(article?.tags ?? []).map((tag): MetaTag => ['property', 'article:tag', tag]),
  ];
}

/** The same for search engines, as JSON-LD. */
export function structuredData(meta: PageMeta, config: SiteConfig, language: string, place: Place): string {
  const { article, headline, description, modified } = meta;
  if (!article) return '';

  const data = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline,
    description,
    datePublished: article.published,
    dateModified: modified,
    author: article.authors.map((name) => ({ '@type': 'Person', name, ...(name === config.author.name && { url: place.address }) })),
    image: pictureOf(meta, config, place),
    inLanguage: language,
    keywords: article.tags.length > 0 ? article.tags : undefined,
    mainEntityOfPage: place.url,
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}
