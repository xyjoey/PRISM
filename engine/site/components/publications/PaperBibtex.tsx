import { useEffect, useRef, useState } from 'react';
import { CheckIcon, ClipboardDocumentIcon } from '@heroicons/react/24/outline';
import { copyFrom } from '@/lib/clipboard';
import { useMessages } from '@/lib/i18n/useMessages';

/** The BibTeX of a paper with a button that copies it. */
export default function PaperBibtex({ bibtex }: { bibtex: string }) {
    const messages = useMessages().common;
    const [isCopied, setIsCopied] = useState(false);
    const text = useRef<HTMLPreElement>(null);
    const label = isCopied ? messages.copied : messages.copyToClipboard;
    const CopyIcon = isCopied ? CheckIcon : ClipboardDocumentIcon;

    useEffect(() => {
        if (!isCopied) return;
        const timer = setTimeout(() => setIsCopied(false), 2000);
        return () => clearTimeout(timer);
    }, [isCopied]);

    return (
        <div className="relative bg-neutral-50 dark:bg-neutral-800 rounded-lg p-4 border border-neutral-200">
            <pre ref={text} className="pr-8 text-xs text-neutral-600 dark:text-neutral-500 overflow-x-auto whitespace-pre-wrap font-mono">
                {bibtex}
            </pre>
            <button
                type="button"
                onClick={() => copyFrom(text.current!).then(setIsCopied)}
                className="absolute top-2 right-2 p-1.5 rounded-md bg-surface text-neutral-500 hover:text-accent shadow-sm border border-neutral-200 dark:border-neutral-300 transition-colors"
                title={label}
                aria-label={label}
            >
                <CopyIcon className="h-4 w-4" />
            </button>
        </div>
    );
}
