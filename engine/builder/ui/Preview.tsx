import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Monitor, Moon, MousePointerClick, Smartphone, Sun } from 'lucide-react';
import { describeIssue } from '../../schema/index.ts';
import { CUSTOM_CSS } from '../../site/lib/theme/css.ts';
import { fromFrame, type ToFrame } from '../frame/messages.ts';
import { HINT_PHOTO } from '../model/hints.ts';
import type { ShownText } from '../model/blocks.ts';
import { nameIn, type ProjectFiles } from '../model/project.ts';
import { HOME, type Language } from '../model/site.ts';
import { hasFile } from '../model/toml.ts';
import { originOf, placeOf, type Place } from '../model/places.ts';
import { Segments } from './controls.tsx';
import OriginalText from './OriginalText.tsx';
import { useStudio } from './studio.ts';

/** Widths of the page inside, in pixels. A computer screen is drawn smaller where it does not fit. */
const WIDTHS = { desktop: 1240, phone: 390 };

const hintPhoto = new Blob(
  ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="#dbe2ea" d="M0 0h64v64H0z"/><path fill="#aebccb" d="M32 34a11 11 0 1 0 0-22 11 11 0 0 0 0 22Zm0 4c-12 0-21 7-21 17v9h42v-9c0-10-9-17-21-17Z"/></svg>'],
  { type: 'image/svg+xml' },
);

const filesFor = (assets: ProjectFiles['assets']): Record<string, string | Blob> => ({
  [HINT_PHOTO]: hintPhoto,
  ...Object.fromEntries(Object.entries(assets).map(([path, { blob, url }]) => [path.slice('public'.length), blob ?? new URL(url!, window.location.href).href])),
});

/** Where the user works, and whether something is being typed there */
export interface Revealed extends Place {
  isTyping?: boolean;
}

interface PreviewProps {
  pages?: Record<string, string>;
  /** The texts of the page, with the lines of their paragraphs. Missing until they are read. */
  texts?: ShownText[];
  failed: boolean;
  /** Page on display, such as "about" */
  page: string;
  /** A click has led to another page in one of the languages. */
  onPage: (page: string, language: Language) => void;
  onSearch: () => void;
  /** Where the user works in the editor */
  revealed?: Revealed;
  /** The text of the open post. The page has the width that is there, so that its letters are as large as on the website. */
  post?: string;
}

export default function Preview({ pages, texts, failed, page, onPage, onSearch, revealed, post }: PreviewProps) {
  const { files, language, languages, setLanguage, issues, locale, t, goTo } = useStudio();
  const frame = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [isReady, setIsReady] = useState(false);
  const [chosen, setDevice] = useState<'desktop' | 'phone' | null>(window.innerWidth < 600 ? 'phone' : null);
  const [isOriginal, setOriginal] = useState(false);
  const [isLate, setIsLate] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [size, setSize] = useState({ width: 0, height: 0 });

  const send = useCallback((message: ToFrame) => frame.current?.contentWindow?.postMessage(message, '*'), []);
  // The first language is at "/cv/", every other one in a folder of its own, as in "/zh/cv/"
  const folder = language === languages[0] ? '' : `${language.code}/`;
  const drawn = (name: string) => pages?.[name === HOME ? `${folder}index.html` : `${folder}${name}/index.html`];
  // What is on display stays until a new page is drawn. For one that is gone, it is the page above it.
  const html = drawn(page) ?? (texts && (drawn(page.replace(/\/.*$/, '')) ?? drawn(HOME)));
  const css = pages?.[CUSTOM_CSS];
  const isDrawn = html !== undefined;
  const original = post && [`content/${nameIn(post)}`, ...languages.map((other) => `${other.folder}/${nameIn(post)}`)].find((file) => file !== post && hasFile(files, file));
  const canCompare = post !== undefined && original !== undefined && !post.startsWith('content/') && hasFile(files, post);

  useEffect(() => {
    const listen = ({ data: sent, source }: MessageEvent) => {
      if (source !== frame.current?.contentWindow) return;
      const { data } = fromFrame.safeParse(sent);
      if (!data) return;
      if (data.type === 'ready') setIsReady(true);
      if (data.type === 'pick') goTo(placeOf(latest.current, language, data.origin, data.at));
      if (data.type === 'go') {
        const address = data.path.replace(/^\/|\/$/g, '');
        const other = languages.slice(1).find(({ code }) => `${address}/`.startsWith(`${code}/`));
        setLanguage((other ?? languages[0]).code);
        onPage(decodeURIComponent(other ? address.slice(other.code.length + 1) : address) || HOME, other ?? languages[0]);
      }
      if (data.type === 'search') onSearch();
      if (data.type === 'theme') setTheme(data.theme);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, [goTo, onPage, onSearch, setLanguage, language, languages]);

  useEffect(() => {
    if (isReady) send({ type: 'files', files: filesFor(files.assets) });
  }, [isReady, files.assets, send]);
  useEffect(() => {
    const [, text = ''] = Object.entries(pages ?? {}).find(([file]) => file.endsWith('/search.json') && `${folder}${page}/`.startsWith(file.slice(0, -'search.json'.length))) ?? [];
    if (isReady) send({ type: 'posts', text });
  }, [isReady, pages, folder, page, send]);
  useEffect(() => {
    if (isReady) send({ type: 'look', theme });
  }, [isReady, theme, send]);
  // Read by the effects below, which must not run again with every letter that is typed
  const latest = useRef(files);
  useLayoutEffect(() => {
    latest.current = files;
  });

  useEffect(() => {
    if (isReady && html) send({ type: 'page', html, css });
  }, [isReady, html, css, send]);

  useEffect(() => {
    if (isReady) send({ type: 'texts', texts });
  }, [isReady, texts, send]);

  useEffect(() => {
    if (!isReady || !isDrawn || !revealed) return;
    if (revealed.line !== undefined) return send({ type: 'follow', name: nameIn(revealed.file), line: revealed.line, isTyping: revealed.isTyping ?? false });
    send({ type: 'reveal', origin: originOf(latest.current, revealed) });
  }, [isReady, isDrawn, revealed, page, send]);

  // Its files can be missing while a new version is published
  const hasLoaded = isReady && isDrawn;
  useEffect(() => {
    const timer = hasLoaded ? undefined : setTimeout(() => setIsLate(true), 15_000);
    return () => clearTimeout(timer);
  }, [hasLoaded]);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => setSize({ width: contentRect.width, height: contentRect.height }));
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);

  // Next to a post, the page has the letters of the website until somebody asks for the whole page
  const device = chosen ?? 'desktop';
  const width = device === 'phone' ? WIDTHS.phone : post && !chosen ? Math.max(WIDTHS.phone, size.width) : Math.max(WIDTHS.desktop, size.width);
  const scale = size.width > 0 ? Math.min(1, size.width / width) : 1;
  const errors = issues.filter(({ severity }) => severity === 'error');

  return (
    <section className="preview" aria-label={t('preview')}>
      <div className="preview-bar" data-original={canCompare && isOriginal ? '' : undefined}>
        <span className="hint" title={t('followHint')}><MousePointerClick size={15} />{t('clickHint')}</span>
        {canCompare && <Segments label={t('preview')} value={isOriginal ? 'original' : 'preview'} onChange={(value) => setOriginal(value === 'original')} choices={[{ value: 'preview', name: t('preview') }, { value: 'original', name: t('original') }]} />}
        {!post && languages.length > 1 && <Segments label={t('editingIn')} value={language.code} onChange={setLanguage} choices={languages.map(({ code, name }) => ({ value: code, name }))} />}
        <button type="button" className="quiet square" title={t(theme === 'light' ? 'dark' : 'light')} aria-label={t(theme === 'light' ? 'dark' : 'light')} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}</button>
        <button type="button" className="quiet square" title={t(device === 'desktop' ? 'phone' : 'desktop')} aria-label={t(device === 'desktop' ? 'phone' : 'desktop')} onClick={() => setDevice(device === 'desktop' ? 'phone' : 'desktop')}>{device === 'desktop' ? <Smartphone size={16} /> : <Monitor size={16} />}</button>
      </div>
      {failed && (
        <div className="notice">
          <p>{errors.length > 0 ? t('previewFailed') : t('previewStopped')}</p>
          {errors.slice(0, 3).map((issue, index) => <p key={index}><strong>{issue.file}</strong> {describeIssue(issue, locale)}</p>)}
        </div>
      )}
      {isLate && !hasLoaded && !failed && <div className="notice"><p>{t('previewMissing')}</p></div>}
      {canCompare && isOriginal && <OriginalText file={original} translation={post} line={revealed?.file === post ? revealed.line : undefined} />}
      <div className="stage" ref={stage} data-device={device} hidden={canCompare && isOriginal}>
        <iframe
          ref={frame}
          title={t('preview')}
          src="./frame.html"
          // Without "allow-same-origin", code in the content cannot reach the Builder
          sandbox="allow-scripts"
          style={{ width, height: size.height / scale, transform: scale < 1 ? `scale(${scale})` : undefined }}
        />
      </div>
    </section>
  );
}
