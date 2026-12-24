import type { Publication } from '@/types/publication';
import FormattedBibTeXText from './FormattedBibTeXText';

/** The paragraphs of an abstract. */
export default function PaperAbstract({ paper, className }: { paper: Publication; className: string }) {
    const { abstract = '', abstractNodes } = paper;

    return (
        <div className={className}>
            {abstract.split('\n\n').map((text, index) => (
                <p key={index} className="not-first:mt-3"><FormattedBibTeXText nodes={abstractNodes?.[index]} fallback={text} /></p>
            ))}
        </div>
    );
}
