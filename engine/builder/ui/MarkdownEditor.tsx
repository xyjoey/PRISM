import { useEffect, useRef, useState } from 'react';
import { Bold, Heading2, ImagePlus, Italic, Link, List } from 'lucide-react';
import { freePath, withFile, type ProjectFiles } from '../model/project.ts';
import { useDraft, useGrowing } from './controls.tsx';
import { FileButton, toSiteAddress, useUpload } from './files.tsx';
import { useStudio } from './studio.ts';

interface MarkdownEditorProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string, withPicture?: (files: ProjectFiles) => ProjectFiles) => void;
  onFocus?: () => void;
  placeholder?: string;
  rows?: number;
  /** The line that was asked for, if any */
  line?: number;
}

/** A text with a few buttons for people who do not know Markdown. */
export default function MarkdownEditor({ id, label, value, onChange, onFocus, placeholder, rows = 6, line }: MarkdownEditorProps) {
  const { files, t, wanted } = useStudio();
  const area = useRef<HTMLTextAreaElement>(null);
  const { draft, take, bind } = useDraft(value, onChange);
  const [selection, setSelection] = useState<[number, number] | null>(null);
  const prepare = useUpload();
  useGrowing(area, draft);

  useEffect(() => {
    if (!selection) return;
    area.current!.focus();
    area.current!.setSelectionRange(...selection);
    setSelection(null);
  }, [selection]);

  useEffect(() => {
    if (line === undefined || !area.current) return;
    const lines = area.current.value.split('\n');
    const end = lines.slice(0, line + 1).join('\n').length;
    area.current.scrollIntoView({ block: 'nearest' });
    area.current.focus({ preventScroll: true });
    area.current.setSelectionRange(end, end);
  }, [line, wanted]);

  /** Puts marks around the selected text, or takes them away. Without a selection, it writes an example to type over. */
  const wrap = (before: string, after: string, example: string) => {
    const { selectionStart: start, selectionEnd: end } = area.current!;
    const text = draft.slice(start, end);
    if (text && draft.slice(start - before.length, start) === before && draft.slice(end, end + after.length) === after) {
      take(draft.slice(0, start - before.length) + text + draft.slice(end + after.length));
      return setSelection([start - before.length, end - before.length]);
    }
    const inner = text || example;
    take(draft.slice(0, start) + before + inner + after + draft.slice(end));
    setSelection([start + before.length, start + before.length + inner.length]);
  };

  /** Starts every selected line with a mark, or takes it away. */
  const markLines = (mark: string) => {
    const { selectionStart, selectionEnd } = area.current!;
    const start = draft.lastIndexOf('\n', selectionStart - 1) + 1;
    const end = draft.indexOf('\n', selectionEnd) < 0 ? draft.length : draft.indexOf('\n', selectionEnd);
    const lines = draft.slice(start, end).split('\n');
    const isMarked = lines.every((text) => text.startsWith(mark));
    const next = lines.map((text) => (isMarked ? text.slice(mark.length) : mark + text)).join('\n');
    // A list or heading right below a paragraph would become part of it
    const gap = !isMarked && start > 0 && draft.slice(0, start - 1).split('\n').at(-1)?.trim() && !draft.slice(0, start - 1).split('\n').at(-1)!.startsWith(mark) ? '\n' : '';
    take(draft.slice(0, start) + gap + next + draft.slice(end));
    setSelection([start + gap.length + next.length, start + gap.length + next.length]);
  };

  const addLink = () => {
    const { selectionStart: start, selectionEnd: end } = area.current!;
    const text = draft.slice(start, end) || t('linkText');
    take(`${draft.slice(0, start)}[${text}](https://)${draft.slice(end)}`);
    const address = start + text.length + 3;
    setSelection([address, address + 'https://'.length]);
  };

  const addPicture = async (file: File) => {
    const at = area.current!.selectionStart;
    const ready = await prepare(file);
    if (!ready) return;
    const path = freePath(files, 'public/images', ready.name);
    const next = `${draft.slice(0, at)}![](${toSiteAddress(path)})${draft.slice(at)}`;
    onChange(next, (all) => withFile(all, path, ready.asset));
  };

  const tools = [
    { name: t('bold'), icon: Bold, run: () => wrap('**', '**', t('bold')) },
    { name: t('italic'), icon: Italic, run: () => wrap('*', '*', t('italic')) },
    { name: t('link'), icon: Link, run: addLink },
    { name: t('list'), icon: List, run: () => markLines('- ') },
    { name: t('heading'), icon: Heading2, run: () => markLines('## ') },
  ];

  return (
    <div className="markdown">
      <div className="toolbar" role="toolbar" aria-label={label}>
        {tools.map(({ name, icon: Icon, run }) => <button type="button" key={name} className="quiet square" title={name} aria-label={name} onClick={run}><Icon size={16} /></button>)}
        <FileButton className="quiet square" accept="image/*,.svg" onFile={addPicture}><ImagePlus size={16} aria-label={t('picture')} /></FileButton>
      </div>
      <textarea
        ref={area}
        id={id}
        aria-label={label}
        rows={rows}
        placeholder={placeholder}
        onFocus={onFocus}
        {...bind}
        onKeyDown={(event) => {
          if (!event.metaKey && !event.ctrlKey) return;
          const run = { b: tools[0].run, i: tools[1].run, k: tools[2].run }[event.key];
          if (!run) return;
          event.preventDefault();
          run();
        }}
      />
    </div>
  );
}
