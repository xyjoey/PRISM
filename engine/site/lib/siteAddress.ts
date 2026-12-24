/** The full address of the site with a slash at the end, from [site] url. Nothing if it is missing or is no address. */
export function siteAddress(url: unknown): string | undefined {
  if (typeof url !== 'string' || !url.trim()) return undefined;

  const address = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
  if (!URL.canParse(address)) return undefined;
  const { origin, pathname } = new URL(address);
  return `${origin}${pathname.replace(/\/*$/, '/')}`;
}
