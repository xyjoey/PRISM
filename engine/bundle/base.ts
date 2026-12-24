import { readToml } from '../schema/toml.ts';

/** Folder that the site is served from, taken from its address: "https://me.github.io/my-repo" gives "/my-repo/". */
export function baseOf(address: string): string {
  try {
    const { pathname } = new URL(/^https?:\/\//.test(address) ? address : `https://${address}`);
    return pathname.endsWith('/') ? pathname : `${pathname}/`;
  } catch {
    return '/';
  }
}

/** The address of the site that is written in the settings. */
export function siteAddress(files: Record<string, string>): string {
  const config = readToml(files['content/config.toml'] ?? '');
  const site = 'data' in config ? config.data.site : undefined;
  const address = typeof site === 'object' && site !== null && 'url' in site ? site.url : undefined;

  return typeof address === 'string' ? address : '';
}
