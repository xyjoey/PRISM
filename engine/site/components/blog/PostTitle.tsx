import { Fragment } from 'react';
import type { PostLink } from '@/types/post';

/** Two names with a hyphen, such as "Runge-Kutta", which stay on one line. */
const NAMES = /(\p{Lu}\p{L}{1,14}-\p{Lu}\p{L}{1,14})/u;

/** The title of a post, with its formulas. */
export default function PostTitle({ post: { title, titleHtml } }: { post: Pick<PostLink, 'title' | 'titleHtml'> }) {
    if (titleHtml) return <span className="blog-formatted-title" dangerouslySetInnerHTML={{ __html: titleHtml }} />;

    return title.split(NAMES).map((part, index) =>
        index % 2 ? <span key={index} className="whitespace-nowrap">{part}</span> : <Fragment key={index}>{part}</Fragment>);
}
