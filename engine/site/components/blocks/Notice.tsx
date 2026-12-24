/** A message for the owner of the website. Only previews have it. */
export default function Notice({ text }: { text: string }) {
    return <p role="note" className="rounded-lg border border-dashed border-neutral-400 bg-neutral-50 dark:bg-neutral-800 p-4 text-sm text-neutral-700 dark:text-neutral-600 whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</p>;
}
