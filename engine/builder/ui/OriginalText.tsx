import { useEffect, useMemo, useRef } from 'react';
import { readPostFile } from '../../site/lib/postFiles.ts';
import { useStudio } from './studio.ts';

/** Paragraphs are apart by an empty line, and a translation has as many of them. */
const paragraphsOf = (text: string) => text.trim().split(/\n[ \t]*\n+/);

/** The text that is being translated, next to its translation. It scrolls along. */
export default function OriginalText({ file, translation, line }: { file: string; translation: string; line?: number }) {
  const { files, languages } = useStudio();
  const box = useRef<HTMLDivElement>(null);
  const post = useMemo(() => readPostFile(files.texts[file] ?? ''), [files.texts, file]);
  const own = files.texts[translation] ?? '';
  const at = useMemo(() => {
    if (line === undefined) return -1;
    const read = readPostFile(own);
    if (!read.ok) return -1;
    const above = own.slice(0, own.length - read.body.length).split('\n').length - 1;
    return paragraphsOf(`${read.body.split('\n').slice(0, line + 1 - above).join('\n')}.`).length - 1;
  }, [own, line]);

  useEffect(() => {
    const paragraph = box.current!.querySelectorAll('.original-text > p')[at];
    paragraph?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [at]);

  if (!post.ok) return null;
  return (
    <div className="original" ref={box} lang={languages.find(({ folder }) => file.startsWith(`${folder}/`))?.code} tabIndex={0}>
      <h2>{String(post.settings.title ?? '')}</h2>
      <div className="original-text">{paragraphsOf(post.body).map((text, index) => <p key={index} data-current={index === at ? '' : undefined}>{text}</p>)}</div>
    </div>
  );
}
