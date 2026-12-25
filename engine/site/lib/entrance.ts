import type { CSSProperties } from 'react';

/** What comes later is not on the screen yet, so nobody should wait for it. */
const LAST = 8;

/** Style of something with the class `animate-fade-up` or `animate-fade-in`: how many others of its section come before it. */
export const comesAs = (place: number) => ({ '--place': Math.min(place, LAST) }) as CSSProperties;

/** Style of a section: how many others come before it. What is in it follows from there. */
export const sectionComesAs = (place: number) => ({ '--section': Math.min(place, LAST / 2) }) as CSSProperties;
