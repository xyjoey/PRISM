import type { ComponentType } from 'react';
import type { OwnSectionData } from '@/types/blocks';

/**
 * The components in custom/sections/, by their names. engine/node/own-sections.ts fills this in when it compiles the
 * engine for one website. The engine that all websites share has none.
 */
export const ownSections: Record<string, ComponentType<OwnSectionData>> = {};
