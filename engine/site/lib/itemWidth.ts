import type { ItemData } from '@/types/blocks';

export type ItemWidth = 'full' | 'half' | 'third';

/** How much of a row a card or picture takes: what the owner says, or as much as the columns leave. */
export const widthOf = ({ width }: Pick<ItemData, 'width'>, columns: number): ItemWidth => width ?? (['full', 'half', 'third'] as const)[columns - 1];
