import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePaperChoice } from '@/components/publications/usePaperChoice';
import { hasWords, type PaperFilter } from '@/lib/paperList';
import { toRelative, usePage } from '@/page-context';
import type { FoundPost } from '@/types/post';

const FILTERS: PaperFilter[] = ['search'];
const loaded = new Map<string, Promise<FoundPost[]>>();

function load(address: string): Promise<FoundPost[]> {
  const url = new URL(address, window.location.href).href;
  if (!loaded.has(url)) loaded.set(url, fetch(url).then((response) => (response.ok ? response.json() : Promise.reject(new Error(url)))));
  const posts = loaded.get(url)!;
  posts.catch(() => loaded.delete(url));
  return posts;
}

/** Looks through all posts of a blog. The address keeps the search, so that readers find it again when they come back from a post. */
export function usePostSearch(file: string | undefined) {
  const { root } = usePage();
  const [{ query }, change] = usePaperChoice(FILTERS, file !== undefined);
  // No posts if the file could not be loaded
  const [answer, setAnswer] = useState<{ file: string; posts?: FoundPost[] }>();
  // Each language has a file of its own
  const posts = answer?.file === file ? answer?.posts : undefined;
  const words = query.trim();

  const prepare = useCallback(() => {
    if (file && !posts) load(toRelative(root, file)).then((posts) => setAnswer({ file, posts }), () => setAnswer({ file }));
  }, [file, posts, root]);

  // The address can have a search from the start
  useEffect(() => {
    if (words) prepare();
  }, [words, prepare]);

  const found = useMemo(() => {
    if (!words || !posts) return undefined;
    const inTitle = posts.filter(({ title }) => hasWords(title, words));
    const elsewhere = posts.filter((post) => !inTitle.includes(post) && hasWords(`${post.title} \n ${post.summary} \n ${post.words}`, words));
    return [...inTitle, ...elsewhere];
  }, [posts, words]);

  return { query, setQuery: (next: string) => change({ query: next }), found, prepare, hasFailed: words !== '' && answer?.file === file && !posts };
}
