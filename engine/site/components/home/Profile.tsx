import type { CSSProperties } from 'react';
import Image from '@/Image';
import ContentLink from '@/components/ui/ContentLink';
import Markdown from '@/components/ui/Markdown';
import { useMessages } from '@/lib/i18n/useMessages';
import { shows, type HasOrigin } from '@/lib/origin';
import { cn } from '@/lib/utils';
import type { ProfileData } from '@/types/blocks';
import type { MarkdownHtml } from '@/types/markdown';
import LikeButton from './LikeButton';
import ProfileLinks from './ProfileLinks';

const shapes = { rounded: 'rounded-2xl', circle: 'rounded-full', square: 'rounded-none' };

const Lines = ({ lines, origin, field, className }: { lines: MarkdownHtml[]; origin?: HasOrigin; field: string; className: string }) => (
    <div {...shows(origin, field)} className={className}>{lines.map((line, index) => <p key={index}><Markdown inline content={line} /></p>)}</div>
);

export default function Profile({ name, title, institution, avatar, avatarSize, avatarShape, avatarPosition, avatarLink, links, researchInterests, showLikes, author, interests }: ProfileData) {
    const messages = useMessages();
    const photo = avatar && (
        <Image
            src={avatar}
            alt={name}
            width={256}
            height={256}
            className="w-full h-full object-cover"
            style={{ objectPosition: avatarPosition }}
            priority
        />
    );
    const frame = cn('block w-[min(100%,calc(var(--photo-size)*var(--photo-share,1)))] aspect-square mx-auto mb-6 overflow-hidden shadow-lg hover:shadow-xl transition-all duration-200 hover:scale-105', avatarShape ? shapes[avatarShape] : 'rounded-(--photo)');
    const share = avatar ? avatarSize : 0;
    const size = share === undefined ? undefined : ({ '--photo-share': share } as CSSProperties);

    return (
        <div style={size} className="profile animate-fade-up">
            {photo && (avatarLink ? <ContentLink href={avatarLink} {...shows(author, 'avatar')} className={frame}>{photo}</ContentLink> : <div {...shows(author, 'avatar')} className={frame}>{photo}</div>)}

            {/* Name and Title */}
            <div className="text-center mb-6">
                <h1 {...shows(author, 'name')} className="text-3xl font-serif font-bold text-primary mb-2">
                    {name}
                </h1>
                {title.length > 0 && <Lines lines={title} origin={author} field="title" className="text-lg text-(--role) font-medium mb-1 [&_a]:underline [&_a]:underline-offset-4 [&_a]:decoration-accent/40" />}
                {institution.length > 0 && <Lines lines={institution} origin={author} field="institution" className="text-neutral-600 mb-2" />}
            </div>

            <ProfileLinks links={links} />

            {/* Research Interests */}
            {researchInterests.length > 0 && (
                <div {...shows(interests)} className="panel mb-6">
                    <h2 className="font-semibold text-primary mb-3">{messages.profile.researchInterests}</h2>
                    <div className="space-y-2 text-sm text-neutral-700 dark:text-neutral-500">
                        {researchInterests.map((interest, index) => (
                            <div key={index}><Markdown inline content={interest} /></div>
                        ))}
                    </div>
                </div>
            )}

            {showLikes && <LikeButton />}
        </div>
    );
}
