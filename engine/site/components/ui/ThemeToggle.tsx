import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { SunIcon, MoonIcon, ComputerDesktopIcon } from '@heroicons/react/24/outline';
import { useTheme } from '@/components/ui/ThemeProvider';
import { useMessages } from '@/lib/i18n/useMessages';
import type { ThemeMode } from '@/lib/theme/css';
import { cn } from '@/lib/utils';

const order: ThemeMode[] = ['system', 'light', 'dark'];
const icons = { system: ComputerDesktopIcon, light: SunIcon, dark: MoonIcon };

export function ThemeToggle() {
  const { theme, setTheme, switcher } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [isChanged, setChanged] = useState(false);
  const messages = useMessages().theme;

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!switcher) return null;

  const shape = 'flex shrink-0 items-center justify-center w-10 h-10 rounded-control-lg border border-line bg-background dark:bg-neutral-800';

  if (!mounted) {
    return (
      // Without scripts, there is no button
      <div className={cn(shape, 'noscript:hidden')}>
        <div className="w-4 h-4 rounded-full bg-neutral-300 animate-pulse" />
      </div>
    );
  }

  const Icon = icons[theme];
  const label = `${messages.currentTheme}: ${messages[theme]}. ${messages.cycleTheme}.`;

  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        setChanged(true);
        setTheme(order[(order.indexOf(theme) + 1) % order.length]);
      }}
      className={cn(
        shape,
        'transition duration-200 hover:bg-neutral-50 hover:scale-105 active:scale-95',
        'text-neutral-600 hover:text-primary',
      )}
      title={label}
      aria-label={label}
    >
      <motion.div
        key={theme}
        // Like the menu bar, it stays still when the browser loads another page of the website
        initial={isChanged || !document.documentElement.hasAttribute('data-inside') ? { rotate: -180, opacity: 0 } : false}
        animate={{ rotate: 0, opacity: 1 }}
        transition={{ duration: 0.3 }}
      >
        <Icon className="h-4 w-4" />
      </motion.div>
    </button>
  );
}
