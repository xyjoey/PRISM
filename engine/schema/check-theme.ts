import { CUSTOM_CSS } from '../site/lib/theme/css.ts';
import { closest } from './closest.ts';
import { lineCounter } from './lines.ts';
import { CONFIG, tableOf, textOf, type Site } from './site.ts';

/** Checks the name and the place of the owner's own CSS file, and the files that it asks for. */
export function checkCustomCss(site: Site) {
  const { config, files, publicFiles = {}, report, translations, used } = site;
  const own = textOf(tableOf(config.data.theme).css);
  const name = own || CUSTOM_CSS;
  used.add(name);

  for (const folder of translations) {
    if (Object.hasOwn(files, `${folder}/${name}`)) report('css-place', { file: `${folder}/${name}`, params: { name } });
  }
  if (Object.hasOwn(publicFiles, CUSTOM_CSS)) report('css-place', { file: `public/${CUSTOM_CSS}`, params: { name } });

  const file = `content/${name}`;
  if (Object.hasOwn(files, file)) {
    checkFilesIn(site, file);
  } else if (own) {
    const names = Object.keys(files).flatMap((file) => file.match(/^content\/(.+\.css)$/)?.[1] ?? []);
    const suggestion = closest(name, names);
    const path = ['theme', 'css'];
    report(suggestion ? 'source-similar' : 'source-missing', { file: CONFIG, path, line: config.lineOf(path), params: { value: name, ...(suggestion && { suggestion }) } });
  }
}

/** Pictures, fonts and other styles that the CSS asks for. The finished file is at the root of the site, next to those of public/. */
function checkFilesIn({ files, references }: Site, file: string) {
  const css = files[file].replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/\S/g, ' '));
  const lineAt = lineCounter(css);

  for (const { 1: url, index } of css.matchAll(/(?:url\(|@import(?!\s+url))\s*["']?([^"')\s]+)/gi)) {
    if (/^([a-z][a-z\d+.-]*:|\/\/|#)/i.test(url)) continue;
    references.checkAddress(`/${url.replace(/^(\.{0,2}\/)+/, '')}`, { file, line: lineAt(index) });
  }
}
