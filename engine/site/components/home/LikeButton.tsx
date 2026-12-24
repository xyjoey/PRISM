import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { HeartIcon } from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon } from '@heroicons/react/24/solid';
import { useMessages } from '@/lib/i18n/useMessages';

// Likes are only remembered in the visitor's own browser; nothing is counted or sent.
const LIKED_STORAGE_KEY = 'prism-user-liked';
const LEGACY_LIKED_STORAGE_KEY = 'jiale-website-user-liked'; // used before v1.3.4

export default function LikeButton() {
    const messages = useMessages();
    const [hasLiked, setHasLiked] = useState(false);
    const [showThanks, setShowThanks] = useState(false);

    useEffect(() => {
        if (localStorage.getItem(LEGACY_LIKED_STORAGE_KEY) === 'true') {
            localStorage.setItem(LIKED_STORAGE_KEY, 'true');
        }
        localStorage.removeItem(LEGACY_LIKED_STORAGE_KEY);

        if (localStorage.getItem(LIKED_STORAGE_KEY) === 'true') {
            setHasLiked(true);
        }
    }, []);

    const handleLike = () => {
        const newLikedState = !hasLiked;
        setHasLiked(newLikedState);

        if (newLikedState) {
            localStorage.setItem(LIKED_STORAGE_KEY, 'true');
            setShowThanks(true);
            setTimeout(() => setShowThanks(false), 2000);
        } else {
            localStorage.removeItem(LIKED_STORAGE_KEY);
            setShowThanks(false);
        }
    };

    return (
        <div className="flex justify-center">
            <div className="relative">
                <motion.button
                    onClick={handleLike}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className={`flex items-center space-x-2 px-4 py-2 rounded-control-lg font-medium text-sm transition-all duration-200 ${hasLiked
                        ? 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-400'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-500 hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-700 dark:hover:text-red-400 cursor-pointer'
                        }`}
                >
                    {hasLiked ? <HeartSolidIcon className="h-4 w-4" /> : <HeartIcon className="h-4 w-4" />}
                    <span>{hasLiked ? messages.profile.liked : messages.profile.like}</span>
                </motion.button>

                {/* Thanks bubble */}
                <AnimatePresence>
                    {showThanks && (
                        <motion.div
                            initial={{ opacity: 0, y: 10, scale: 0.8 }}
                            animate={{ opacity: 1, y: -10, scale: 1 }}
                            exit={{ opacity: 0, y: -20, scale: 0.8 }}
                            className="absolute top-0 left-1/2 transform -translate-x-1/2 -translate-y-full bg-accent text-on-accent px-4 py-2 rounded-lg text-sm font-medium shadow-lg whitespace-nowrap"
                        >
                            {messages.profile.thanks} 😊
                            <div className="absolute top-full left-1/2 transform -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-accent"></div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}
