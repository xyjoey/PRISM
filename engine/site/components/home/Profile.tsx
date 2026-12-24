import Image from '@/Image';
import { InlineMarkdown } from '@/components/blocks/MarkdownText';
import ContentLink from '@/components/ui/ContentLink';
import { useMessages } from '@/lib/i18n/useMessages';
import { cn } from '@/lib/utils';
import type { MarkdownSource, ProfileData } from '@/types/blocks';
import LikeButton from './LikeButton';
import ProfileLinks from './ProfileLinks';

const shapes = { rounded: 'rounded-2xl', circle: 'rounded-full', square: 'rounded-none' };

function Lines({ text, className }: { text: MarkdownSource; className: string }) {
    return (
        <div className={className}>
            {text.trim().split('\n').map((line, index) => <p key={index}><InlineMarkdown>{line}</InlineMarkdown></p>)}
        </div>
    );
}

export default function Profile({ name, title, institution, avatar, avatarShape, avatarPosition, avatarLink, links, researchInterests, showLikes }: ProfileData) {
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
    const frame = cn('block w-64 h-64 mx-auto mb-6 overflow-hidden shadow-lg hover:shadow-xl transition-all duration-200 hover:scale-105', shapes[avatarShape] ?? shapes.rounded);

    return (
        <div className="sticky top-8 animate-fade-up">
            {photo && (avatarLink ? <ContentLink href={avatarLink} className={frame}>{photo}</ContentLink> : <div className={frame}>{photo}</div>)}

            {/* Name and Title */}
            <div className="text-center mb-6">
                <h1 className="text-3xl font-serif font-bold text-primary mb-2">
                    {name}
                </h1>
                {title && <Lines text={title} className="text-lg text-accent font-medium mb-1 [&_a]:underline [&_a]:underline-offset-4 [&_a]:decoration-accent/40" />}
                {institution && <Lines text={institution} className="text-neutral-600 mb-2" />}
            </div>

            <ProfileLinks links={links} />

            {/* Research Interests */}
            {researchInterests.length > 0 && (
                <div className="bg-neutral-100 dark:bg-neutral-800 rounded-lg p-4 mb-6 hover:shadow-lg transition-all duration-200 hover:scale-(--lift)">
                    <h3 className="font-semibold text-primary mb-3">{messages.profile.researchInterests}</h3>
                    <div className="space-y-2 text-sm text-neutral-700 dark:text-neutral-500">
                        {researchInterests.map((interest, index) => (
                            <div key={index}><InlineMarkdown>{interest}</InlineMarkdown></div>
                        ))}
                    </div>
                </div>
            )}

            {showLikes && <LikeButton />}
        </div>
    );
}
