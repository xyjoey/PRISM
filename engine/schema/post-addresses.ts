import { folderOf, isOn, listPosts, readPost, tagsOf, toSlug } from '../site/lib/postFiles.ts';
import type { Site } from './site.ts';

/** Posts of the languages that are switched on. */
export const postsIn = ({ files, translations }: Pick<Site, 'files' | 'translations'>, folder: string) =>
  listPosts(Object.keys(files).filter((file) => ['content', ...translations].includes(file.split('/')[0])), folder);

/** Addresses of posts, tags and the feed, so that links to them count as pages. The finished site has no drafts. */
export function postAddresses(site: Pick<Site, 'files' | 'translations' | 'pages' | 'read'>): { published: string[]; drafts: string[] } {
  const published: string[] = [];
  const drafts: string[] = [];

  for (const [address, { target }] of site.pages) {
    const file = `content/${target}.toml`;
    const page = Object.hasOwn(site.files, file) ? site.read(file)?.data : undefined;
    if (page?.type !== 'blog') continue;

    published.push('rss.xml');
    for (const { name, slug } of postsIn(site, folderOf(page.source, target))) {
      const texts = readPost(name, ['content', ...site.translations], (path) => site.files[path]).filter((text) => !text.ok || !isOn(text.settings.draft));
      (texts.length > 0 ? published : drafts).push(`${address}/${slug}`);
      for (const text of texts) if (text.ok) published.push(...tagsOf(text.settings.tags).map((tag) => `${address}/tags/${toSlug(tag)}`));
    }
  }
  return { published, drafts };
}
