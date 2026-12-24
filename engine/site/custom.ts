// What components in custom/ can import from '@/custom'. These names stay when PRISM is upgraded. Other files of the
// engine can be imported as well, but they can change with every version.
import type { OwnSectionData } from '@/types/blocks';

export { default as Badges } from '@/components/ui/Badges';
export { default as Icon } from '@/components/ui/Icon';
export { default as Image } from '@/Image';
export { default as Link } from '@/components/ui/ContentLink';
export { default as LinkButton } from '@/components/ui/LinkButton';
export { default as Markdown } from '@/components/ui/Markdown';
/** Language that the visitor sees, such as "en" or "zh" */
export { useLocale } from '@/lib/i18n/useLocale';

export type { Badge } from '@/types/badge';
export type { ItemData as Item, LinkData } from '@/types/blocks';
export type { IconData } from '@/types/icon';
export type { MarkdownHtml } from '@/types/markdown';

/** What the component of a section gets. Name the values that you write into its "props": SectionProps<{ zoom: number }> */
export type SectionProps<Props = Record<string, unknown>> = Omit<OwnSectionData, 'props'> & { props: Props };
